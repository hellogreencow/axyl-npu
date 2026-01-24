import { Resend } from 'resend';

let connectionSettings: any;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.api_key)) {
    throw new Error('Resend not connected');
  }
  return { apiKey: connectionSettings.settings.api_key, fromEmail: connectionSettings.settings.from_email };
}

export async function getUncachableResendClient() {
  const { apiKey } = await getCredentials();
  return {
    client: new Resend(apiKey),
    fromEmail: connectionSettings.settings.from_email
  };
}

export async function sendPasswordResetEmail(toEmail: string, resetToken: string) {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    
    const resetUrl = `${process.env.APP_URL || 'https://axyl.app'}/reset-password?token=${resetToken}`;
    
    const result = await client.emails.send({
      from: fromEmail || 'Axyl <noreply@axyl.app>',
      to: toEmail,
      subject: 'Reset your Axyl password',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="font-size: 28px; font-weight: 200; letter-spacing: 4px; text-align: center; margin-bottom: 32px; color: #0D0D0D;">axyl</h1>
          
          <p style="color: #666; font-size: 16px; line-height: 1.6; margin-bottom: 24px;">
            You requested a password reset. Click the button below to set a new password.
          </p>
          
          <a href="${resetUrl}" style="display: block; text-align: center; background: #0D0D0D; color: #FFFFFF; text-decoration: none; padding: 16px 24px; border-radius: 8px; font-size: 16px; font-weight: 500; margin-bottom: 24px;">
            Reset Password
          </a>
          
          <p style="color: #999; font-size: 14px; line-height: 1.6;">
            This link expires in 1 hour. If you didn't request this, you can safely ignore this email.
          </p>
          
          <p style="color: #999; font-size: 12px; margin-top: 32px; text-align: center;">
            Axyl - AI Chat Assistant
          </p>
        </div>
      `,
    });
    
    console.log('Password reset email sent:', result);
    return { success: true };
  } catch (error) {
    console.error('Failed to send password reset email:', error);
    return { success: false, error };
  }
}
