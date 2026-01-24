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
  const { apiKey, fromEmail } = await getCredentials();
  return {
    client: new Resend(apiKey),
    fromEmail
  };
}

export async function sendPasswordResetEmail(toEmail: string, resetToken: string) {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    
    const appUrl = process.env.APP_URL || 'https://axyl.app';
    const resetUrl = `${appUrl}/reset-password?token=${resetToken}`;
    const logoUrl = `${appUrl}/assets/images/logo-dark.png`;
    
    const result = await client.emails.send({
      from: fromEmail || 'Axyl <noreply@watchfuleye.us>',
      to: toEmail,
      subject: 'Reset your Axyl password',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${logoUrl}" alt="Axyl" style="width: 80px; height: 80px; border-radius: 16px;" />
          </div>
          <h1 style="font-size: 28px; font-weight: 200; letter-spacing: 4px; text-align: center; margin-bottom: 8px; color: #0D0D0D;">axyl</h1>
          <p style="font-size: 14px; color: #666; text-align: center; margin-bottom: 32px;">AI Chat Assistant</p>
          
          <p style="color: #666; font-size: 16px; line-height: 1.6; margin-bottom: 24px;">
            You requested to reset your <strong>Axyl account</strong> password. Click the button below to set a new password for your Axyl account.
          </p>
          
          <a href="${resetUrl}" style="display: block; text-align: center; background: #0D0D0D; color: #FFFFFF; text-decoration: none; padding: 16px 24px; border-radius: 8px; font-size: 16px; font-weight: 500; margin-bottom: 24px;">
            Reset Axyl Password
          </a>
          
          <p style="color: #999; font-size: 14px; line-height: 1.6;">
            This link expires in 1 hour. If you didn't request a password reset for your Axyl account, you can safely ignore this email.
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 32px 0;" />
          
          <p style="color: #999; font-size: 12px; text-align: center;">
            This email was sent by Axyl (axyl.app)<br/>
            Your AI Chat Assistant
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
