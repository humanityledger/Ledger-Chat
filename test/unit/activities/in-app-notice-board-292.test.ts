/**
 * Wave 68, design 292: the in-app notice. A message in a chat that is not open shows in the island
 * as who wrote it (initials, name, «New message»), opens that chat when tapped, and never carries
 * the text. Ficha: docs/plan/fichas/292-aviso-dentro-de-la-app.md.
 */
import fs from 'node:fs';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showsInAppNotice, type InAppNoticeInput } from '@/lib/activities/in-app-notice';
import { notifyMessage } from '@/lib/activities/hooks';
import { resetActivities, useActivities } from '@/lib/activities/store';
import { runAction } from '@/lib/activities/actions';
import { present, initials, type PresentContext } from '@/components/activities/presentations';
import { setActiveLanguage } from '@/lib/i18n/runtime';
import type { AnyActivity } from '@/lib/activities/types';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const ctx: PresentContext = { now: Date.now(), controls: null, toWindow: () => {}, dismiss: () => {} };
const base: InAppNoticeInput = { fromSomeoneElse: true, control: false, heldByShield: false, doNotDisturb: false, chatMuted: false, notificationsOn: true };

describe('when the in-app notice appears (292)', () => {
  it('a message from someone else, with nothing that silences it', () => {
    expect(showsInAppNotice(base)).toBe(true);
  });

  it('each condition on its own keeps it away', () => {
    const off: Partial<InAppNoticeInput>[] = [
      { fromSomeoneElse: false },
      { control: true },
      { heldByShield: true },
      { doNotDisturb: true },
      { chatMuted: true },
      { notificationsOn: false },
    ];
    for (const o of off) expect(showsInAppNotice({ ...base, ...o }), JSON.stringify(o)).toBe(false);
  });

  it('the same answer every time (no state)', () => {
    expect(showsInAppNotice(base)).toBe(showsInAppNotice({ ...base }));
    expect(showsInAppNotice({ ...base, chatMuted: true })).toBe(false);
    expect(showsInAppNotice({ ...base, chatMuted: true })).toBe(false);
  });
});

describe('the notice in the island', () => {
  beforeEach(() => { vi.useFakeTimers(); resetActivities(); });
  afterEach(() => { resetActivities(); vi.useRealTimers(); });

  it('two messages from the same person are one notice that counts 2, and it leaves after 4 s', () => {
    notifyMessage('Sara Ruiz');
    vi.advanceTimersByTime(1000);
    notifyMessage('Sara Ruiz');
    const all = useActivities.getState().activities;
    expect(all).toHaveLength(1);
    expect(all[0].kind === 'message' && all[0].state.count).toBe(2);
    vi.advanceTimersByTime(3999);
    expect(useActivities.getState().activities).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(useActivities.getState().activities).toHaveLength(0);
  });

  it('two people give two notices', () => {
    notifyMessage('Sara Ruiz');
    notifyMessage('Pablo');
    expect(useActivities.getState().activities).toHaveLength(2);
  });

  it('tapping it opens that chat, once', () => {
    const open = vi.fn();
    notifyMessage('Sara Ruiz', open);
    const id = useActivities.getState().activities[0].id;
    expect(runAction(id, 'open')).toBe(true);
    expect(open).toHaveBeenCalledOnce();
  });

  it('a message body passed as a name is cut to one short line', () => {
    notifyMessage('Te paso el borrador esta noche.\nY la contraseña del wifi es 4471-casa');
    const a = useActivities.getState().activities[0];
    expect(a.kind).toBe('message');
    if (a.kind === 'message') {
      expect(a.attributes.from).not.toContain('\n');
      expect(Array.from(a.attributes.from).length).toBeLessThanOrEqual(32);
    }
  });
});

describe('how it is drawn', () => {
  const msg = (from: string, count = 1): AnyActivity => {
    resetActivities();
    notifyMessage(from);
    for (let i = 1; i < count; i++) notifyMessage(from);
    return useActivities.getState().activities[0];
  };
  afterEach(() => { resetActivities(); setActiveLanguage('en', {}); });

  it('the initials of who wrote, as on the board, and «New message»', () => {
    const v = present(msg('Sara Ruiz'), ctx);
    const lead = renderToStaticMarkup(v.leading as ReactElement);
    expect(lead).toContain('>SR<');
    expect(lead).toContain('aria-hidden="true"');
    expect(lead).not.toContain('<svg');
    expect(v.label).toBe('Sara Ruiz');
    expect(renderToStaticMarkup(v.trailing as ReactElement)).toContain('New message');
    expect(v.tone).toBe('neutral');
    expect(v.live).toBeFalsy();
    expect(v.expanded).toBeNull();
  });

  it('an address gives the two characters after 0x', () => {
    expect(initials('0xab12cd')).toBe('AB');
  });

  it('what a screen reader hears is translated', () => {
    const es = JSON.parse(read('lib/i18n/messages/es.json'));
    setActiveLanguage('es', es);
    expect(present(msg('Sara Ruiz'), ctx).spoken).toBe('Nuevo mensaje de Sara Ruiz');
    expect(present(msg('Sara Ruiz', 3), ctx).spoken).toBe('3 mensajes nuevos de Sara Ruiz');
    expect(present(msg('Sara Ruiz'), ctx).announce).toBe('Nuevo mensaje de Sara Ruiz');
  });

  it('a missed call no longer speaks English in every language (fixed on the way)', () => {
    const de = JSON.parse(read('lib/i18n/messages/de.json'));
    setActiveLanguage('de', de);
    const missed: AnyActivity = { id: 'missed:Leo', kind: 'missedCall', startedAt: 1, attributes: { peer: 'Leo' as never, media: 'audio' }, state: { count: 2, at: Date.UTC(2026, 11, 23, 9) } };
    const v = present(missed, ctx);
    expect(renderToStaticMarkup(v.trailing as ReactElement)).toContain('2 verpasst');
    expect(v.announce).toBe('2 verpasste Anrufe von Leo');
    const open = renderToStaticMarkup(v.expanded as ReactElement);
    expect(open).toContain('Zurückrufen');
    expect(open).toContain('Nachricht');
    expect(open).not.toMatch(/Call back|missed call/);
  });
});

describe('source and texts', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  const pres = read('components/activities/presentations.tsx');

  it('the chat asks showsInAppNotice before the island, only for chats that are not open', () => {
    const bg = v2.indexOf('// Belongs to a different (background) conversation');
    const gate = v2.indexOf('if (showsInAppNotice({', bg);
    const call = v2.indexOf('notifyMessage(', gate);
    expect(bg).toBeGreaterThan(0);
    expect(gate).toBeGreaterThan(bg);
    expect(call).toBeGreaterThan(gate);
    expect(v2.match(/notifyMessage\(/g)?.length).toBe(1);
    expect(v2).not.toContain('if (!dnd && !mutedPeer && notifEnabled) {');
  });

  it('the message presentation reads only who and how many', () => {
    const start = pres.indexOf("case 'message': {");
    const end = pres.indexOf("case 'session':", start);
    const block = pres.slice(start, end);
    expect(block).toContain('initials(from)');
    expect(block).toContain('tr("New message from {from}", { from })');
    expect(block).not.toMatch(/content|body|preview|text\b/);
    expect(block).not.toMatch(/`[^`]*from \$\{/);
  });

  it('every new text is in the four dictionaries', () => {
    const keys = [
      'New message from {from}', '{n} new messages from {from}', '{count} missed calls', '{count} missed video calls',
      '{count} missed', '{what} from {peer}', '{what} from {peer}. Show options',
    ];
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`));
      for (const k of keys) {
        expect(typeof d[k], `${l}: ${k}`).toBe('string');
        for (const ph of k.match(/\{\w+\}/g) ?? []) expect(d[k], `${l}: ${k}`).toContain(ph);
      }
    }
  });

  it('the board no longer shows the text of the message', () => {
    const gen = read('docs/design/canvas/gen/s4.py');
    const at = gen.indexOf("page('D292.dc.html'");
    const block = gen.slice(at, gen.indexOf('BUILT.append(292)', at));
    expect(block).not.toContain('Te paso el borrador esta noche.');
    expect(block).toContain('Nuevo mensaje');
  });
});
