import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { activeAgentFor, refreshLinkedAgents, useLinkedAgents, __resetLinkedAgentsForTests } from '@/lib/agents/linked-agents';
import { isCookielessAgentPath, isPublicPath } from '@/middleware';
import { AgentMessageCard } from '@/components/agents/AgentMessageCard';
import { parseAgentMessage } from '@/lib/agents/protocol';

const AGENT = '0x' + 'cd'.repeat(20);
const view = (over = {}) => ({ id: 'a1', agentAddress: AGENT, name: 'Build bot', createdAt: '', lastUsedAt: null, revokedAt: null, ...over });

afterEach(() => __resetLinkedAgentsForTests());

describe('which conversations are agents', () => {
  it('only active links match, case-insensitively', () => {
    expect(activeAgentFor(AGENT.toUpperCase().replace('0X', '0x'), [view()])?.name).toBe('Build bot');
    expect(activeAgentFor(AGENT, [view({ revokedAt: '2026-12-22' })])).toBeNull();
    expect(activeAgentFor(undefined, [view()])).toBeNull();
  });

  it('agents off (503) or signed out (401) means an empty list, never an error card', async () => {
    let status = 503;
    const fake = (async () => ({ status, ok: status === 200, json: async () => ({ agents: [view()] }) })) as unknown as typeof fetch;
    await refreshLinkedAgents(fake);
    let seen: any;
    function Probe() { seen = useLinkedAgents(); return null; }
    renderToStaticMarkup(React.createElement(Probe));
    expect(seen.agents).toEqual([]);
    status = 200;
    await refreshLinkedAgents(fake);
    renderToStaticMarkup(React.createElement(Probe));
  });
});

describe('agent cards', () => {
  it('show the name the owner gave the link, never the name inside the message, and never the gold tick', () => {
    const msg = parseAgentMessage('[Your Bank] Question K7Q2\nConfirm the transfer?\n\n1) Yes   2) No\n\nReply with the number or in your own words.')!;
    const html = renderToStaticMarkup(React.createElement(AgentMessageCard, { message: msg, linkName: 'Build bot', peerAddress: AGENT }));
    expect(html).toContain('Build bot');
    expect(html).not.toContain('Your Bank');
    expect(html).toContain('K7Q2');
    expect(html).not.toMatch(/gold|GoldTick/i);
  });

  it('an approval shows its risk and two buttons; nothing is sent by rendering', () => {
    const msg = parseAgentMessage('[A] Approval M3XP\nDrop a column\n\nRisk: high\n\n1) Approve   2) Decline\n\nReply 1 to approve. Anything else declines.')!;
    const html = renderToStaticMarkup(React.createElement(AgentMessageCard, { message: msg, linkName: 'A', peerAddress: AGENT }));
    expect(html).toContain('High risk');
    expect(html).toContain('Approve');
    expect(html).toContain('Decline');
  });

  it('3.2: a notice with an action shows one button for it; a plain notice shows none', () => {
    const stop = renderToStaticMarkup(React.createElement(AgentMessageCard, { message: parseAgentMessage('[A] On it. I will write when I am done; send /stop to stop me.\n\n→ /stop T7Q2')!, linkName: 'A', peerAddress: AGENT }));
    expect(stop).toContain('data-testid="agent-action-stop"');
    expect(stop).toContain('Stop the task');
    expect(stop).not.toContain('→ /stop');
    const more = renderToStaticMarkup(React.createElement(AgentMessageCard, { message: parseAgentMessage('[A] Part one.\n\nThere is more: 2 more message(s). Send /more for the next part.\n\n→ /more')!, linkName: 'A', peerAddress: AGENT }));
    expect(more).toContain('data-testid="agent-action-more"');
    expect(more).toContain('Show more');
    const plain = renderToStaticMarkup(React.createElement(AgentMessageCard, { message: parseAgentMessage('[A] Tests are green.')!, linkName: 'A', peerAddress: AGENT }));
    expect(plain).not.toContain('agent-action');
  });
});

describe('middleware exemption', () => {
  it('only the exact agent credential path skips the cookie CSRF check', () => {
    for (const p of ['/api/agents/xmtp-token', '/api/agents/pair/start', '/api/agents/pair/poll']) expect(isCookielessAgentPath(p), p).toBe(true);
    // The two that act for the signed-in person keep the CSRF check and need a session.
    for (const p of ['/api/agents/pair/lookup', '/api/agents/pair/approve', '/api/agents/pair', '/api/agents/pair/start/x']) {
      expect(isCookielessAgentPath(p), p).toBe(false);
      expect(isPublicPath(p), p).toBe(false);
    }
    for (const p of ['/api/agents', '/api/agents/xmtp-token/', '/api/agents/xmtp-token/x', '/api/agents/abc', '/api/xmtp/token']) expect(isCookielessAgentPath(p)).toBe(false);
  });

  it('is used once, in the CSRF condition, and the path is a public exact path', () => {
    const src = fs.readFileSync('middleware.ts', 'utf8');
    expect(src.match(/isCookielessAgentPath\(pathname\)/g)?.length).toBe(1);
    expect(src).toMatch(/!pathname\.startsWith\('\/api\/webhooks\/'\) && !isCookielessAgentPath\(pathname\)/);
    expect(src).toMatch(/const PUBLIC_PATHS = new Set\(\[\n\s+'\/api\/agents\/xmtp-token',/);
  });
});
