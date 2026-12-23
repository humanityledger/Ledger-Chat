import { escapeHtml } from '@/lib/security/escapeHtml';
import { Resend } from 'resend';
import { LEGAL_ENTITY } from '@/lib/constants/legalEntity';

// Provide a dummy key for build-time safety if env is missing
const resend = new Resend(process.env.RESEND_API_KEY || 're_123456789');

// Helper to get the sender address
// When using Resend without a verified domain, you MUST use onboarding@resend.dev
// or emails will fail silently for external recipients.
const getSender = (name: string) => {
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'noreply@ledgerchat.org';
  return `${name} <${fromEmail}>`;
};

/**
 * Send verification code email with retry logic
 */
export async function sendVerificationEmail(email: string, code: string): Promise<void> {
  const MAX_RETRIES = 3;
  let lastError: any = null;
  
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const { data, error } = await resend.emails.send({
        from: getSender('HumanityLedger'),
        to: email,
        subject: 'Your HumanityLedger Verification Code',
        replyTo: 'support@ledgerchat.org',
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
          </head>
          <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f5f5dc;">
            <table role="presentation" style="width: 100%; border-collapse: collapse;">
              <tr>
                <td align="center" style="padding: 40px 0;">
                  <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #fff9f2; border-radius: 16px; box-shadow: 0 4px 6px rgba(20,25,0,0.1);">
                    <!-- Header -->
                    <tr>
                      <td style="padding: 40px 40px 20px; text-align: center;">
                        <h1 style="margin: 0; font-size: 32px; font-weight: 700; color: #141900;">Human<span style="color: #141900;">ID</span></h1>
                        <p style="margin: 10px 0 0; font-size: 14px; color: #626554;">Decentralised Identity Protocol</p>
                      </td>
                    </tr>
                    
                    <!-- Content -->
                    <tr>
                      <td style="padding: 20px 40px;">
                        <h2 style="margin: 0 0 20px; font-size: 24px; font-weight: 600; color: #141900;">Verification Code</h2>
                        <p style="margin: 0 0 20px; font-size: 16px; color: #292e17; line-height: 1.5;">
                          Your verification code is:
                        </p>
                        <div style="background-color: #f2ede4; border-radius: 12px; padding: 24px; text-align: center; margin: 20px 0;">
                          <div style="font-size: 48px; font-weight: 700; letter-spacing: 8px; color: #141900; font-family: 'Courier New', monospace;">
                            ${code}
                          </div>
                        </div>
                        <p style="margin: 20px 0 0; font-size: 14px; color: #626554; line-height: 1.5;">
                          This code will expire in <strong>5 minutes</strong>. If you didn't request this code, please ignore this email.
                        </p>
                      </td>
                    </tr>
                    
                    <!-- Footer -->
                    <tr>
                      <td style="padding: 20px 40px 40px; text-align: center; border-top: 1px solid #e8e8e6;">
                        <p style="margin: 0; font-size: 12px; color: #93958a;">
                          © ${new Date().getFullYear()} Humanity Ledger. All rights reserved.
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </body>
          </html>
        `
      });
      
      if (error) {
        throw error;
      }
      
      console.log(`[Email]  Verification code sent to ${email} (attempt ${attempt})`, data ? { id: data.id } : {});
      return; // Success!
      
    } catch (error: any) {
      lastError = error;
      console.error(`[Email]  Attempt ${attempt}/${MAX_RETRIES} failed for ${email}:`, {
        message: error?.message || error,
        name: error?.name,
        code: error?.code
      });
      
      // Stop on specific fatal errors
      if (error?.message?.includes('Invalid') || error?.message?.includes('not found') || error?.statusCode === 422) {
        throw error;
      }
      
      if (attempt < MAX_RETRIES) {
        const backoffMs = 1000 * attempt;
        await new Promise(resolve => setTimeout(resolve, backoffMs));
      }
    }
  }
  
  throw lastError;
}

export async function sendSupportEmail(message: string, section: string, senderEmail?: string, senderName?: string): Promise<void> {
  const adminEmail = process.env.SUPPORT_INBOX;
  if (!adminEmail) {
    console.error('[support] SUPPORT_INBOX is not set; the support message was not sent.');
    throw new Error('Support inbox is not configured');
  }
  // Every field below comes from the support form: escape before it goes into HTML.
  const safeSection = escapeHtml(String(section).toUpperCase());
  const safeName = escapeHtml(senderName || 'Anonymous User');
  const safeFrom = escapeHtml(senderEmail || 'Anonymous User');
  const safeMessage = escapeHtml(message);
  const validReplyTo = senderEmail && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(senderEmail) ? senderEmail : undefined;
  
  try {
    const { data, error } = await resend.emails.send({
      // The 'from' address MUST be your verified domain or onboarding@resend.dev
      from: getSender('Humanity Ledger Support Form'),
      to: adminEmail,
      ...(validReplyTo ? { replyTo: validReplyTo } : {}),
      subject: `[Support - ${String(section).toUpperCase().replace(/[\r\n]/g, ' ').slice(0, 40)}] New Message from ${String(senderName || 'Anonymous').replace(/[\r\n]/g, ' ').slice(0, 80)}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: sans-serif; background-color: #f2ede4; padding: 20px; }
            .container { max-width: 600px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(20,25,0,0.1); }
            .header { border-bottom: 2px solid #292e17; padding-bottom: 10px; margin-bottom: 20px; }
            .meta { color: #626554; font-size: 0.9em; margin-bottom: 20px; }
            .message { background: #f9f3ea; padding: 20px; border-left: 4px solid #292e17; font-size: 1.1em; white-space: pre-wrap; }
            .footer { margin-top: 30px; font-size: 0.8em; color: #93958a; text-align: center; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>New Support Message</h2>
            </div>
            
            <div class="meta">
              <p><strong>Category:</strong> ${safeSection}</p>
              <p><strong>Name:</strong> ${safeName}</p>
              <p><strong>From:</strong> ${safeFrom}</p>
              <p><strong>Time:</strong> ${new Date().toLocaleString()}</p>
            </div>

            <div class="message">
              ${safeMessage}
            </div>

            <div class="footer">
              <p>Sent via HumanityLedger Support Interface</p>
            </div>
          </div>
        </body>
        </html>
      `
    });
     if (error) throw error;
    
    console.log(`[Email] Support message forwarded to ${adminEmail}`, data ? { id: data.id } : {});
    
  } catch (error: any) {
    console.error(`[Email] Failed to forward support message:`, error?.message || error);
    throw new Error('Support email failed');
  }
}

/**
 * Send Enclave PIN reset OTP email
 * Triggered when a user requests to reset their Turing Shield enclave PIN.
 * The OTP is valid for 10 minutes and is the ONLY delivery channel — never logged.
 */
export async function sendEnclaveResetEmail(email: string, otp: string): Promise<void> {
  const MAX_RETRIES = 3;
  let lastError: any = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const { data, error } = await resend.emails.send({
        from:    getSender('Humanity Ledger Security'),
        to:      email,
        subject: '🔐 Your Enclave PIN Reset Code',
        replyTo: 'humanityledger@icloud.com',
        html: `
          <!DOCTYPE html>
          <html lang="en">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
          </head>
          <body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background-color:#FFF9F2;">
            <table role="presentation" style="width:100%;border-collapse:collapse;">
              <tr>
                <td align="center" style="padding:48px 20px;">
                  <table role="presentation" style="width:100%;max-width:520px;border-collapse:collapse;background:#fff9f2;border:2px solid #141900;box-shadow:8px 8px 0 #141900;">

                    <!-- Header -->
                    <tr>
                      <td style="padding:36px 40px 20px;border-bottom:2px solid #141900;">
                        <div style="font-family:'Courier New',monospace;font-size:9px;text-transform:uppercase;letter-spacing:0.4em;color:#626554;margin-bottom:12px;">
                          TURING SHIELD // SECURE ENCLAVE
                        </div>
                        <h1 style="margin:0;font-size:28px;font-weight:900;color:#141900;letter-spacing:-1px;text-transform:uppercase;">
                          Enclave PIN Reset
                        </h1>
                      </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                      <td style="padding:32px 40px;">
                        <p style="margin:0 0 20px;font-size:14px;color:#292e17;line-height:1.7;">
                          A request was made to reset your <strong>Turing Shield Enclave PIN</strong>.
                          Enter the 6-digit code below in the reset screen.
                        </p>

                        <!-- OTP Box -->
                        <div style="background:#141900;border-radius:4px;padding:28px;text-align:center;margin:24px 0;">
                          <div style="font-family:'Courier New',monospace;font-size:11px;text-transform:uppercase;letter-spacing:0.4em;color:rgba(255,249,242,0.4);margin-bottom:14px;">
                            One-Time Reset Code
                          </div>
                          <div style="font-size:44px;font-weight:900;letter-spacing:16px;color:#FFF9F2;font-family:'Courier New',monospace;">
                            ${otp}
                          </div>
                          <div style="font-family:'Courier New',monospace;font-size:9px;text-transform:uppercase;letter-spacing:0.3em;color:rgba(255,249,242,0.3);margin-top:14px;">
                            Valid for 10 minutes only
                          </div>
                        </div>

                        <!-- Security Notice -->
                        <div style="background:#FFF8E1;border-left:4px solid #F59E0B;padding:16px 20px;margin-bottom:24px;">
                          <p style="margin:0;font-size:12px;color:#92400E;line-height:1.6;font-weight:600;">
                            ⚠ Security Notice: If you did not request this reset, your account may be under access. Do NOT share this code with anyone. Humanity Ledger staff will never ask for it.
                          </p>
                        </div>

                        <p style="margin:0;font-size:13px;color:#626554;line-height:1.6;">
                          After entering this code, you will be prompted to set a new 6-digit Enclave PIN.
                          This code expires automatically and can only be used once.
                        </p>
                      </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                      <td style="padding:20px 40px;background:#141900;border-top:2px solid #141900;">
                        <div style="font-family:'Courier New',monospace;font-size:9px;text-transform:uppercase;letter-spacing:0.2em;color:rgba(255,249,242,0.35);">
                          ${LEGAL_ENTITY.tradingName} · <a href="https://ledgerchat.org/docs/legal-notice" style="color:inherit">Legal notice</a> · ${new Date().getFullYear()}
                        </div>
                      </td>
                    </tr>

                  </table>
                </td>
              </tr>
            </table>
          </body>
          </html>
        `,
      });

      if (error) throw error;
      console.log(`[Email] Enclave reset OTP sent (attempt ${attempt})`);
      return;

    } catch (err: any) {
      lastError = err;
      console.error(`[Email] Enclave reset attempt ${attempt}/${MAX_RETRIES} failed:`, err?.message);
      if (err?.statusCode === 422) throw err; // Fatal — don't retry
      if (attempt < MAX_RETRIES) {
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
      }
    }
  }

  throw lastError;
}
