/**
 * The agent message grammar (lib/agents/protocol.ts) against the real package that writes it
 * (packages/ledgerchat-agent/src/bridge.js): the two sides cannot drift apart without this failing.
 */
import { describe, expect, it } from 'vitest';
import { agentReply, parseAgentMessage, parseOptionsLine, replyCode } from '@/lib/agents/protocol';
// @ts-expect-error plain ESM package without types
import { Bridge } from '../../../packages/ledgerchat-agent/src/bridge.js';
// @ts-expect-error plain ESM package without types
import { notice, withAction, ACTIONS } from '../../../packages/ledgerchat-agent/src/notices.js';
// @ts-expect-error plain ESM package without types
import { Daemon } from '../../../packages/ledgerchat-agent/src/daemon.js';
import { AGENT_ACTIONS, agentActionText } from '@/lib/agents/protocol';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

class Fake {
  sent: string[] = [];
  onMessage: ((m: unknown) => void) | null = null;
  async start(cb: (m: unknown) => void) { this.onMessage = cb; }
  async send(text: string) { this.sent.push(text); return `m${this.sent.length}`; }
  address() { return '0x' + 'cd'.repeat(20); }
  async stop() {}
}

function bridge(code = 'K7Q2') {
  const t = new Fake();
  const b = new Bridge({ transport: t, agentName: 'Claude Code', maxPerHour: 50, code: () => code });
  return { t, b };
}

describe('agent message grammar, version 1', () => {
  it('parses what the package sends: notice, urgent notice, question, approval, withdrawal', async () => {
    const { t, b } = bridge();
    await b.start();
    await b.notify({ text: 'Tests are green.' });
    await b.notify({ text: 'Production is down.', urgent: true });
    await b.ask({ question: 'Deploy v2?\nIt changes the login page.', options: ['Yes', 'No, wait'], waitSeconds: 0 });
    expect(parseAgentMessage(t.sent[0])).toEqual({ kind: 'notice', agent: 'Claude Code', body: 'Tests are green.', urgent: false });
    expect(parseAgentMessage(t.sent[1])).toEqual({ kind: 'notice', agent: 'Claude Code', body: 'Production is down.', urgent: true });
    expect(parseAgentMessage(t.sent[2])).toEqual({ kind: 'question', agent: 'Claude Code', code: 'K7Q2', question: 'Deploy v2?\nIt changes the login page.', options: ['Yes', 'No, wait'] });
    await b.withdraw({ questionId: 'K7Q2' });
    expect(parseAgentMessage(t.sent[3])).toEqual({ kind: 'withdrawn', agent: 'Claude Code', code: 'K7Q2' });

    const x = bridge('M3XP');
    await x.b.start();
    await x.b.requestApproval({ action: 'Drop users.legacy_email', details: '12,400 rows', risk: 'high', waitSeconds: 0 });
    expect(parseAgentMessage(x.t.sent[0])).toEqual({ kind: 'approval', agent: 'Claude Code', code: 'M3XP', question: 'Drop users.legacy_email\n12,400 rows', risk: 'high', options: ['Approve', 'Decline'] });
  });

  it('a question without options, and one with six', async () => {
    const { t, b } = bridge();
    await b.start();
    await b.ask({ question: 'Anything else?', waitSeconds: 0 });
    expect(parseAgentMessage(t.sent[0])).toMatchObject({ kind: 'question', options: [] });
    const y = bridge('ZZ99');
    await y.b.start();
    await y.b.ask({ question: 'Pick', options: ['a', 'b', 'c', 'd', 'e', 'f'], waitSeconds: 0 });
    expect(parseAgentMessage(y.t.sent[0])).toMatchObject({ options: ['a', 'b', 'c', 'd', 'e', 'f'] });
  });

  it('the buttons send replies the package reads as the right choice', async () => {
    const { t, b } = bridge();
    await b.start();
    await b.ask({ question: 'Region?', options: ['eu', 'us'], waitSeconds: 0 });
    t.onMessage!({ id: 'r', fromOwner: true, text: agentReply('K7Q2', 2), sentAt: Date.now() });
    expect(b.check({ questionId: 'K7Q2' })).toMatchObject({ status: 'answered', choice: 2, choiceText: 'us' });

    const x = bridge('M3XP');
    await x.b.start();
    await x.b.requestApproval({ action: 'Publish', risk: 'low', waitSeconds: 0 });
    x.t.onMessage!({ id: 'r', fromOwner: true, text: agentReply('M3XP', 1), sentAt: Date.now() });
    expect(x.b.check({ questionId: 'M3XP' })).toMatchObject({ status: 'approved', approved: true });
  });

  it('ordinary text and look-alikes are not agent messages', () => {
    for (const s of [
      'hello', '[Claude Code]', '[Claude Code] ', '[] hi', '[Name]hi', '[<script>] hi', `[${'x'.repeat(41)}] hi`,
      '[A] Question K7Q2', '[A] Question K7Q2\n', '[A] Question KIQ2\nq', '[A] Question K7Q2\nq\n\n1) a   3) b',
      '[A] Question K7Q2\nq\n\nsomething else', '[A] Approval K7Q2\nq\n\n1) Yes   2) No', '[A] Question K7Q2\nq\n\nRisk: high',
      '[A] Approval K7Q2\nq\n\nRisk: extreme\n\n1) Approve   2) Decline', '[A] Question K7Q2 withdrawn.\nmore', 42, null, 'x'.repeat(5000),
    ]) {
      expect(parseAgentMessage(s), String(s).slice(0, 60)).toBeNull();
    }
  });

  it('3.2: a notice that offers "→ /stop" or "→ /more" carries that action; the body is shown without it', async () => {
    expect([...AGENT_ACTIONS]).toEqual(ACTIONS);
    const { t, b } = bridge();
    await b.start();
    for (const lang of ['en', 'es', 'ro']) {
      await b.notify({ text: withAction(notice(lang, 'working'), '/stop') });
      expect(parseAgentMessage(t.sent.at(-1))).toEqual({ kind: 'notice', agent: 'Claude Code', body: notice(lang, 'working'), urgent: false, action: '/stop' });
      const still = notice(lang, 'still', 12, notice(lang, 'step', 'edit', 'src/app.ts'), 14);
      await b.notify({ text: withAction(still, '/stop') });
      expect(parseAgentMessage(t.sent.at(-1))).toMatchObject({ kind: 'notice', body: still, action: '/stop' });
      const part = `Part one of the answer.\n\n${notice(lang, 'more', 3)}`;
      await b.notify({ text: withAction(part, '/more') });
      expect(parseAgentMessage(t.sent.at(-1))).toEqual({ kind: 'notice', agent: 'Claude Code', body: part, urgent: false, action: '/more' });
    }
    await b.notify({ text: withAction('Down again.', '/stop'), urgent: true });
    expect(parseAgentMessage(t.sent.at(-1))).toMatchObject({ urgent: true, body: 'Down again.', action: '/stop' });
  });

  it('3.2: the daemon\'s real long answer ends with "→ /more", and the button\'s "/more" brings the next part', async () => {
    const { t, b } = bridge();
    await b.start();
    const long = Array.from({ length: 6 }, (_, i) => `Part ${i + 1}. ${'word '.repeat(250)}`).join('\n\n');
    const cfg = { projects: [{ name: 'web', path: '/p/web', profile: 'read' }], language: 'en', agentName: 'Claude Code', home: fs.mkdtempSync(path.join(os.tmpdir(), 'lca-')), claudeBin: 'claude', taskTimeoutMs: 60_000 };
    const d = new Daemon({ bridge: b, local: { mcpConfig: () => ({}) }, cfg, runTask: async () => ({ ok: true, text: long, sessionId: 's' }) });
    const loop = d.loop();
    const until = async (fn: () => boolean) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > 3000) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 5)); } };
    await until(() => t.sent.length === 1);
    t.onMessage!({ id: 'task', fromOwner: true, text: 'explain everything', sentAt: Date.now() });
    await until(() => t.sent.some((x) => /→ \/more [A-HJ-NP-Z2-9]{4}$/.test(x)));
    const cards = t.sent.map((x) => parseAgentMessage(x));
    expect(cards[1]).toMatchObject({ kind: 'notice', action: '/stop' });
    const withMore = cards.filter((c) => c?.kind === 'notice' && c.action === '/more');
    expect(withMore).toHaveLength(1);
    // The id on "→ /stop" is the task's; the answer it produced carries the same id on "→ /more".
    const stopId = cards[1]?.kind === 'notice' ? cards[1].actionId : undefined;
    const more = withMore[0]!;
    expect(more.kind === 'notice' && more.actionId).toBe(stopId);
    const before = t.sent.length;
    // Exactly what the card's button sends.
    t.onMessage!({ id: 'more', fromOwner: true, text: agentActionText(more as { action?: '/more' | '/stop'; actionId?: string })!, sentAt: Date.now() });
    await until(() => t.sent.length > before);
    expect(parseAgentMessage(t.sent.at(-1))).toMatchObject({ kind: 'notice' });
    expect(t.sent.at(-1)).toMatch(/^\[Claude Code\] Part /);
    await d.stop();
    t.onMessage!({ id: 'x', fromOwner: true, text: 'x', sentAt: Date.now() });
    await loop;
  });

  it('3.2: the action\'s id is kept, and the button sends exactly "/stop T7Q2"', () => {
    expect(parseAgentMessage('[A] On it.\n\n→ /stop T7Q2')).toEqual({ kind: 'notice', agent: 'A', body: 'On it.', urgent: false, action: '/stop', actionId: 'T7Q2' });
    expect(agentActionText({ action: '/stop', actionId: 'T7Q2' })).toBe('/stop T7Q2');
    expect(agentActionText({ action: '/more' })).toBe('/more');
    expect(agentActionText({})).toBeNull();
    expect(agentActionText({ action: '/stop', actionId: 'T0O1' })).toBeNull();
    // Not an id of the alphabet, or anything more after it: plain text, no button.
    for (const s of ['[A] On it.\n\n→ /stop T0O1', '[A] On it.\n\n→ /stop T7Q2 now', '[A] On it.\n\n→ /stop t7q2']) {
      expect(parseAgentMessage(s)).toMatchObject({ kind: 'notice' });
      expect(parseAgentMessage(s)).not.toHaveProperty('action');
    }
  });

  it('3.2: only the two known actions, only as the last block, become buttons', () => {
    expect(parseAgentMessage('[A] Done.\n\n→ /rm -rf')).toEqual({ kind: 'notice', agent: 'A', body: 'Done.\n\n→ /rm -rf', urgent: false });
    expect(parseAgentMessage('[A] → /stop\n\nthen more text')).toEqual({ kind: 'notice', agent: 'A', body: '→ /stop\n\nthen more text', urgent: false });
    expect(parseAgentMessage('[A] Done. → /more')).toEqual({ kind: 'notice', agent: 'A', body: 'Done. → /more', urgent: false });
    expect(parseAgentMessage('[A] \n\n→ /stop')).toEqual({ kind: 'notice', agent: 'A', body: '→ /stop', urgent: false }); // nothing but the line: plain text, no button
  });

  it('options line: numbering must be 1..n, at most 6, each at most 80 characters', () => {
    expect(parseOptionsLine('1) a   2) b')).toEqual(['a', 'b']);
    expect(parseOptionsLine('1) a   3) b')).toBeNull();
    expect(parseOptionsLine('1) a   2) b   3) c   4) d   5) e   6) f   7) g')).toBeNull();
    expect(parseOptionsLine(`1) ${'x'.repeat(81)}`)).toBeNull();
  });

  it('replies: codes are validated, and a reply code is read case-insensitively', () => {
    expect(agentReply('K7Q2', 1)).toBe('K7Q2 1');
    expect(agentReply('K7Q2', ' not now ')).toBe('K7Q2 not now');
    expect(() => agentReply('K7Q0', 1)).toThrow();
    expect(() => agentReply('K7Q2', 7)).toThrow();
    expect(() => agentReply('K7Q2', '  ')).toThrow();
    expect(replyCode('#k7q2: yes')).toBe('K7Q2');
    expect(replyCode('yes')).toBeNull();
  });
});
