/**
 * lib/assistant/config.ts: Claude on the phone, with the person's own Anthropic key and no computer
 * (docs/design/AGENT_ON_PHONE.md). Off unless the build says NEXT_PUBLIC_AGENT_CHAT=1.
 *
 * No imports: middleware.ts reads this file on the Edge runtime.
 */
export const agentChatOn = (v: string | undefined = process.env.NEXT_PUBLIC_AGENT_CHAT): boolean => v === '1';

export const AGENT_CHAT_PATH = '/agent/chat';
export const API_ORIGIN = 'https://api.anthropic.com';

/**
 * The policy of this one page, narrower than the app's. The point is connect-src: the browser itself refuses to
 * let the page's code talk to any server but Anthropic's, ours included. So the promise "your key and your
 * words do not pass through Ledger Chat" does not rest on this code being right.
 */
export function agentChatCsp(nonce: string, isDev = process.env.NODE_ENV === 'development'): string {
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    `connect-src ${API_ORIGIN}${isDev ? " 'self' ws:" : ''}`,
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
  ].join('; ') + ';';
}
