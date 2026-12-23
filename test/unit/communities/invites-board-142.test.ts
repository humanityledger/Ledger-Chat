/**
 * Design 142 «Invitaciones a comunidades recibidas» (23 Dec 2026), ficha
 * docs/plan/fichas/142-invitaciones-recibidas.md. The list is made on this device from the community
 * links (/join/<code>) that someone else sent you in a private chat. Nothing is fetched to draw it;
 * «View» opens the invitation page that already exists, and joining takes the row off.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DISMISSED_INVITES_MAX, RECEIVED_INVITES_MAX, dismissInvite, forgetReceivedInvite, inviteCodesIn, invitesInMessages,
  loadReceivedInvites, mergeInvites, messageMs, ownInviteHosts, pendingInvites, receivedInvitesKey, rememberInvitesFrom,
  type ReceivedInvite,
} from '@/lib/communities/received-invites';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const ME = '0x' + '11'.repeat(20);
const ANA = '0x' + 'aa'.repeat(20);
const BEA = '0x' + 'bb'.repeat(20);
const HOSTS = ownInviteHosts(['https://staging.ledgerchat.org', 'localhost:3000']);

class MemStore {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
}
const mem = () => new MemStore() as unknown as Storage;

describe('inviteCodesIn (142): only links to our own domains', () => {
  it('reads the code of ledgerchat.org, www., the configured and the open host, upper case, once', () => {
    expect(inviteCodesIn('Join us: https://ledgerchat.org/join/lvk7q2', HOSTS)).toEqual(['LVK7Q2']);
    expect(inviteCodesIn('https://www.ledgerchat.org/join/ABC123.', HOSTS)).toEqual(['ABC123']);
    expect(inviteCodesIn('(https://staging.ledgerchat.org/join/X_Y-9) and https://ledgerchat.org/join/x_y-9', HOSTS)).toEqual(['X_Y-9']);
    expect(inviteCodesIn('http://localhost:3000/join/DEV001?ref=1', HOSTS)).toEqual(['DEV001']);
    expect(inviteCodesIn('two https://ledgerchat.org/join/AAA111 https://ledgerchat.org/join/BBB222', HOSTS)).toEqual(['AAA111', 'BBB222']);
  });

  it('ignores other sites, look-alike hosts, other ports, bad codes and plain text', () => {
    for (const text of [
      'https://evil.example/join/ABC123',
      'https://ledgerchat.org.evil.example/join/ABC123',
      'https://ledgerchat.org@evil.example/join/ABC123',
      'http://localhost:4000/join/ABC123',
      'https://ledgerchat.org/join/',
      'https://ledgerchat.org/join/AB',
      'https://ledgerchat.org/join/ABC$123',
      'ledgerchat.org/join/ABC123',
      'see /join/ABC123',
      'nothing here',
    ]) expect(inviteCodesIn(text, HOSTS), text).toEqual([]);
    expect(inviteCodesIn(undefined, HOSTS)).toEqual([]);
    expect(inviteCodesIn(42, HOSTS)).toEqual([]);
  });
});

describe('invitesInMessages (142): what someone else sent you in a private chat', () => {
  const link = 'https://ledgerchat.org/join/LVK7Q2';
  it('takes the sender of a dm, with the message time in ms', () => {
    expect(invitesInMessages([{ conversationId: `dm-${ANA}`, senderAddress: ANA, content: `Ven: ${link}`, sentAtNs: 1_766_400_000_000 }], ME, HOSTS))
      .toEqual([{ code: 'LVK7Q2', from: ANA, at: 1_766_400_000_000 }]);
    expect(messageMs(1_766_400_000_000_000_000)).toBe(1_766_400_000_000);
    expect(messageMs('1766400000000')).toBe(1_766_400_000_000);
    expect(messageMs(undefined, 5)).toBe(5);
  });

  it('skips your own messages, groups, communities, special payloads and malformed rows', () => {
    const msgs = [
      { conversationId: `dm-${ANA}`, senderAddress: ME, content: link },
      { conversationId: `dm-${ANA}`, senderAddress: BEA, content: link },
      { conversationId: 'a'.repeat(32), senderAddress: ANA, content: link },
      { conversationId: `dm-${ANA}`, senderAddress: ANA, content: `__ARTICLE__::{"body":"${link}"}` },
      { conversationId: `dm-${ME}`, senderAddress: ME, content: link },
      { conversationId: 'dm-nope', senderAddress: 'nope', content: link },
      { conversationId: `dm-${ANA}`, senderAddress: ANA, content: { text: link } },
      null as unknown as { content: string },
    ];
    expect(invitesInMessages(msgs, ME, HOSTS)).toEqual([]);
  });
});

describe('the list (142): merge, remove, cap and what is still to show', () => {
  const inv = (code: string, from = ANA, at = 1): ReceivedInvite => ({ code, from, at });

  it('one row per code with the newest sender and time, newest first', () => {
    const a = mergeInvites({ invites: [], dismissed: [] }, [inv('AAA111', ANA, 10), inv('BBB222', ANA, 20)]);
    expect(a.changed).toBe(true);
    expect(a.state.invites.map(i => i.code)).toEqual(['BBB222', 'AAA111']);
    const b = mergeInvites(a.state, [inv('AAA111', BEA, 30)]);
    expect(b.state.invites[0]).toEqual(inv('AAA111', BEA, 30));
    // Seeing the same message again changes nothing (idempotent).
    expect(mergeInvites(b.state, [inv('AAA111', BEA, 30), inv('BBB222', ANA, 5)]).changed).toBe(false);
  });

  it('a removed code never comes back, and the list and the removed codes are capped', () => {
    const s1 = dismissInvite(mergeInvites({ invites: [], dismissed: [] }, [inv('AAA111')]).state, 'aaa111');
    expect(s1.invites).toEqual([]);
    expect(s1.dismissed).toEqual(['AAA111']);
    expect(mergeInvites(s1, [inv('AAA111', ANA, 99)]).changed).toBe(false);
    expect(dismissInvite(s1, 'bad code')).toBe(s1);
    const many = Array.from({ length: 80 }, (_, i) => inv(`C${String(i).padStart(4, '0')}`, ANA, i));
    expect(mergeInvites({ invites: [], dismissed: [] }, many).state.invites).toHaveLength(RECEIVED_INVITES_MAX);
    let s = { invites: [] as ReceivedInvite[], dismissed: [] as string[] };
    for (let i = 0; i < 130; i++) s = dismissInvite(s, `D${String(i).padStart(4, '0')}`);
    expect(s.dismissed).toHaveLength(DISMISSED_INVITES_MAX);
    expect(s.dismissed[0]).toBe('D0129');
  });

  it('an invitation to a community you are in (code known) is not shown', () => {
    const s = { invites: [inv('AAA111'), inv('BBB222')], dismissed: [] };
    expect(pendingInvites(s, ['aaa111', null, undefined]).map(i => i.code)).toEqual(['BBB222']);
  });

  it('the store: per account, malformed rows dropped, a broken store is an empty list', () => {
    const store = mem();
    expect(rememberInvitesFrom(ME, [{ conversationId: `dm-${ANA}`, senderAddress: ANA, content: 'https://ledgerchat.org/join/LVK7Q2', sentAtNs: 7 }], HOSTS, store)).toBe(true);
    expect(rememberInvitesFrom(ME, [{ conversationId: `dm-${ANA}`, senderAddress: ANA, content: 'https://ledgerchat.org/join/LVK7Q2', sentAtNs: 7 }], HOSTS, store)).toBe(false);
    expect(loadReceivedInvites(ME, store).invites).toEqual([{ code: 'LVK7Q2', from: ANA, at: 7 }]);
    expect(loadReceivedInvites(BEA, store).invites).toEqual([]);
    expect(forgetReceivedInvite(ME, 'lvk7q2', store)).toBe(true);
    expect(loadReceivedInvites(ME, store)).toEqual({ invites: [], dismissed: ['LVK7Q2'] });
    store.setItem(receivedInvitesKey(ME), JSON.stringify({ invites: [{ code: 'OK1234', from: ANA, at: 1 }, { code: 'x', from: ANA, at: 1 }, { code: 'OK5678', from: 'bob', at: 1 }, null], dismissed: [3, 'GOOD99'] }));
    expect(loadReceivedInvites(ME, store)).toEqual({ invites: [{ code: 'OK1234', from: ANA, at: 1 }], dismissed: ['GOOD99'] });
    store.setItem(receivedInvitesKey(ME), '{not json');
    expect(loadReceivedInvites(ME, store)).toEqual({ invites: [], dismissed: [] });
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } as unknown as Storage;
    expect(loadReceivedInvites(ME, broken)).toEqual({ invites: [], dismissed: [] });
    expect(forgetReceivedInvite(ME, 'LVK7Q2', broken)).toBe(false);
    expect(loadReceivedInvites(ME, null)).toEqual({ invites: [], dismissed: [] });
  });
});

describe('ReceivedInvitesSheet (142): the board with the ld pieces', () => {
  it('renders the title, the section, who invites you, the code, View and Remove, and the note', async () => {
    const { ReceivedInvitesSheet } = await import('@/components/communities/ReceivedInvitesSheet');
    const html = renderToStaticMarkup(React.createElement(ReceivedInvitesSheet, {
      open: true, myAddress: ME, invites: [{ code: 'LVK7Q2', from: ANA, at: 1 }], onRemove: () => undefined, onClose: () => undefined,
    }));
    expect(html).toContain('>Invitations</h2>');
    expect(html).toContain('To communities');
    expect(html).toContain('Invites you · code LVK7Q2');
    expect(html).toContain('href="/join/LVK7Q2"');
    expect(html).toContain('>View</a>');
    expect(html).toContain('aria-label="Remove from the list"');
    expect(html).toContain('stays on this device');
    expect(html).toContain('the community knows nothing until you join');
    const empty = renderToStaticMarkup(React.createElement(ReceivedInvitesSheet, { open: true, myAddress: ME, invites: [], onRemove: () => undefined, onClose: () => undefined }));
    expect(empty).toContain('No invitations.');
    expect(empty).not.toContain('href="/join/');
  }, 60_000);

  it('every text goes through t(), nothing loops or waits for hover, no loose colours', () => {
    const sheet = read('components/communities/ReceivedInvitesSheet.tsx');
    expect(sheet).not.toMatch(/repeat: Infinity|animate-(spin|pulse|ping|bounce)|infinite|hover:|#[0-9a-f]{6}\b/i);
    expect(sheet).not.toMatch(/fetch\(/);
    for (const k of ['Invitations', 'To communities', 'View', 'Remove from the list', 'Invites you · code {code}']) expect(sheet).toContain(`t("${k}"`);
  });

  it('the tab shows the row only with invitations, and joining forgets the code', () => {
    const tab = read('components/chat/LedgerCommunitiesTab.tsx');
    expect(tab).toContain("{view === 'mine' && !loading && invites.length > 0 && (");
    expect(tab).toContain('const invites = pendingInvites(received, communities.map(c => c.joinCode));');
    expect(tab).toContain('window.addEventListener(RECEIVED_INVITES_EVENT, read);');
    expect(tab).toContain('forgetReceivedInvite(myAddress, code);');
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toContain('rememberInvitesFrom(address, messages, ownInviteHosts([process.env.NEXT_PUBLIC_APP_URL,');
    expect(chat).toContain('if (res.ok) forgetReceivedInvite(address, joinCode);');
  });

  it('the harness shows it, and the new texts are in the four dictionaries', () => {
    expect(read('components/chat/e2e/CommunitiesHarness.tsx')).toContain("{view === 'invites' && <InvitesView />}");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-community-invites', '/chat?e2e=communities&view=invites']");
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of ['Invitations', 'To communities', 'Remove from the list', 'Invites you · code {code}', '1 from your chats', '{count} from your chats']) expect(d[k], `${lang} ${k}`).toBeTruthy();
    }
  });

  it('the board says only what the code does', () => {
    const gen = read('docs/design/canvas/gen/s3.py');
    const board = gen.slice(gen.indexOf('M(142,'), gen.indexOf('M(143,'));
    expect(board).toContain('Te invita · código LVK7Q2');
    expect(board).toContain('se queda en este dispositivo');
    expect(board).not.toMatch(/86 miembros|sin verificar/);
  });
});
