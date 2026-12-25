/**
 * lib/agents/install.ts: the line that installs Ledger Chat Agent on a computer (docs/design/AGENT_BRIDGE.md §6). The files are
 * written in the build by scripts/agent-installer.mjs, with this same origin inside.
 */
export const AGENT_COMPUTER_PATH = '/agent/computer';
export const AGENT_INSTALL_ORIGIN = 'https://ledgerchat.org';

export type ComputerOs = 'windows' | 'mac' | 'linux';
export const COMPUTERS: { os: ComputerOs; name: string }[] = [{ os: 'windows', name: 'Windows' }, { os: 'mac', name: 'macOS' }, { os: 'linux', name: 'Linux' }];

export const installLine = (os: ComputerOs): string =>
  os === 'windows' ? `irm ${AGENT_INSTALL_ORIGIN}/agent/install.ps1 | iex` : `curl -fsSL ${AGENT_INSTALL_ORIGIN}/agent/install.sh | sh`;

/** The computer this page is open on, or null on a phone or a tablet. An iPad says it is a Mac, but a Mac has no touch screen. */
export function computerOf(nav: { userAgent: string; maxTouchPoints?: number }): ComputerOs | null {
  const ua = nav.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return null;
  if (/Macintosh|Mac OS X/.test(ua)) return (nav.maxTouchPoints ?? 0) > 1 ? null : 'mac';
  if (/Windows/.test(ua)) return 'windows';
  return /Linux|X11|CrOS/.test(ua) ? 'linux' : null;
}
