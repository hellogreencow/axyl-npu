import { Resend } from 'resend';

let connectionSettings: any;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  console.log('Resend: Getting credentials, hostname:', hostname);
  
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  console.log('Resend: Token type:', xReplitToken ? (xReplitToken.startsWith('repl') ? 'repl' : 'depl') : 'none');

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  if (!hostname) {
    throw new Error('REPLIT_CONNECTORS_HOSTNAME not set');
  }

  const connectorUrl = 'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend';
  console.log('Resend: Fetching from connector URL');
  
  const response = await fetch(connectorUrl, {
    headers: {
      'Accept': 'application/json',
      'X_REPLIT_TOKEN': xReplitToken
    }
  });
  
  if (!response.ok) {
    const text = await response.text();
    console.error('Resend: Connector fetch failed:', response.status, text);
    throw new Error(`Resend connector fetch failed: ${response.status}`);
  }
  
  const data = await response.json();
  connectionSettings = data.items?.[0];

  if (!connectionSettings || !connectionSettings.settings?.api_key) {
    console.error('Resend: No connection settings or API key found');
    throw new Error('Resend not connected - check integration settings');
  }
  
  console.log('Resend: Credentials obtained, fromEmail:', connectionSettings.settings.from_email);
  return { 
    apiKey: connectionSettings.settings.api_key, 
    fromEmail: connectionSettings.settings.from_email 
  };
}

export async function getUncachableResendClient() {
  const { apiKey, fromEmail } = await getCredentials();
  return {
    client: new Resend(apiKey),
    fromEmail
  };
}

export async function sendPasswordResetEmail(toEmail: string, resetToken: string) {
  console.log('Sending password reset email to:', toEmail);
  
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    
    // Use a verified domain - the integration's from email may not be verified
    // onboarding@resend.dev is Resend's built-in test sender that always works
    const senderEmail = 'onboarding@resend.dev';
    console.log('Using sender email:', senderEmail);
    
    const result = await client.emails.send({
      from: `Axyl <${senderEmail}>`,
      to: toEmail,
      subject: 'Reset your Axyl password',
      text: `Reset your Axyl password

You requested a password reset for your Axyl account.

Your reset token is: ${resetToken}

To reset your password, open the Axyl app and go to:
Login > Forgot Password > Enter Token

Enter this token and your new password.

This token expires in 1 hour.

If you didn't request this, you can ignore this email.

- Axyl`,
    });
    
    console.log('Password reset email sent successfully:', result);
    return { success: true, result };
  } catch (error: any) {
    console.error('Failed to send password reset email:', error?.message || error);
    return { success: false, error: error?.message || 'Email send failed' };
  }
}
