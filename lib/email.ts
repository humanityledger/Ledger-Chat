import { Resend } from 'resend';
import { letterHtml, letterText, type Letter } from './email-letter';

// Provide a dummy key for build-time safety if env is missing
const resend = new Resend(process.env.RESEND_API_KEY || 're_123456789');

// When using Resend without a verified domain, you MUST use onboarding@resend.dev
// or emails will fail silently for external recipients.
const getSender = (name: string) => `${name} <${process.env.RESEND_FROM_EMAIL || 'noreply@ledgerchat.org'}>`;

export const pinResetLetter = (otp: string): Letter => ({
  label: 'Your PIN',
  title: 'Your code to change the PIN',
  body: ['Someone asked to change the PIN of your Ledger Chat account. Type this code on the screen that asks for it.'],
  code: otp,
  notes: [
    'It works once and for 10 minutes. After it, you choose a new PIN of six digits.',
    'If it was not you, do not share the code with anyone and do nothing else: your PIN stays as it is. We never ask for it.',
  ],
});

/**
 * Send the code that resets the PIN. It is the ONLY delivery channel: the code is never logged.
 */
export async function sendEnclaveResetEmail(email: string, otp: string): Promise<void> {
  const MAX_RETRIES = 3;
  let lastError: any = null;
  const letter = pinResetLetter(otp);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const { error } = await resend.emails.send({
        from: getSender('Ledger Chat'),
        to: email,
        subject: 'Your code to change the PIN of Ledger Chat',
        replyTo: 'help@ledgerchat.org',
        html: letterHtml(letter),
        text: letterText(letter),
      });

      if (error) throw error;
      console.log(`[Email] PIN reset code sent (attempt ${attempt})`);
      return;
    } catch (err: any) {
      lastError = err;
      console.error(`[Email] PIN reset attempt ${attempt}/${MAX_RETRIES} failed:`, err?.message);
      if (err?.statusCode === 422) throw err; // Fatal, no retry
      if (attempt < MAX_RETRIES) await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }

  throw lastError;
}

/** An alert for the operator (lib/ops/watch.ts): counts and names of parts, nothing about anybody. */
export async function sendOperatorAlert(to: string, msg: { title: string; body: string }): Promise<void> {
  const { error } = await resend.emails.send({ from: getSender('Ledger Chat'), to, subject: msg.title, text: `${msg.body}\n\nhttps://ledgerchat.org/status` });
  // The name of the failure only: the service writes the address in its message.
  if (error) throw new Error(`Resend answered ${String((error as { name?: string }).name ?? 'an error').replace(/[^\w -]/g, '').slice(0, 40)}`);
}
