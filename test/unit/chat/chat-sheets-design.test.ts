/**
 * Design pass over the conversation sheets (14 Dec 2026): 069 saved, 070 schedule, 071 disappearing,
 * 072 safety number, 074 search in the chat.
 */
import fs from 'node:fs';
import { quickTime } from '@/components/chat/ScheduleMessageSheet';
import { searchable } from '@/components/chat/InChatSearch';
import { savedText } from '@/components/chat/SavedMessagesModal';
import { TIMER_OPTIONS } from '@/components/chat/BurnTimerSheet';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('070 schedule', () => {
  it('next Monday at 9:00, a week later on a Monday', () => {
    const wed = new Date(2026, 11, 16, 15, 0).getTime();
    const mon = quickTime('monday', wed);
    expect(mon.getDay()).toBe(1);
    expect(mon.getDate()).toBe(21);
    expect(mon.getHours()).toBe(9);
    const monday = new Date(2026, 11, 21, 8, 0).getTime();
    expect(quickTime('monday', monday).getDate()).toBe(28);
  });
  it('tonight moves to tomorrow after 20:00', () => {
    const late = new Date(2026, 11, 16, 21, 0).getTime();
    expect(quickTime('tonight', late).getDate()).toBe(17);
    const early = new Date(2026, 11, 16, 10, 0).getTime();
    expect(quickTime('tonight', early).getDate()).toBe(16);
  });
  it('the button says when, in the reader language; the old English mix is gone', () => {
    const src = read('components/chat/ScheduleMessageSheet.tsx');
    expect(src).toContain('tr("Schedule for {when}", { when: whenLabel(at, tr) })');
    expect(src).not.toContain('describeSendTime(parsed).toLowerCase()');
  });
});

describe('071 disappearing messages', () => {
  it('keeps all eight durations and applies on Save', () => {
    expect(TIMER_OPTIONS.map(o => o.value)).toEqual([null, 5, 10, 30, 60, 300, 3600, 86400]);
    const src = read('components/chat/BurnTimerSheet.tsx');
    expect(src).toContain('footer={<PrimaryButton onClick={save} className="w-full">{t("Save")}</PrimaryButton>}');
    expect(src).not.toContain('@ts-nocheck');
  });
});

describe('069 saved messages', () => {
  it('shows the text without internal prefixes', () => {
    expect(savedText('__REPLY__m1__SNIPPET__x__::Hola')).toBe('Hola');
    expect(savedText('__URGENT__::Ya')).toBe('Ya');
  });
  it('actions are always visible and 44 px; the note says synced between your devices', () => {
    const src = read('components/chat/SavedMessagesModal.tsx');
    expect(src).not.toContain('opacity-0 group-hover:opacity-100');
    expect((src.match(/icon-btn w-11 h-11/g) || []).length).toBe(2);
    expect(src).not.toContain('locally on this device');
    expect(src).toContain('They travel between them end to end encrypted');
  });
});

describe('072 safety number', () => {
  it('in groups of five, the Messages and Calls rows translated', () => {
    const src = read('components/chat/EncryptionInfoSheet.tsx');
    expect(src).toContain("code.replace(/\\s+/g, '').match(/.{1,5}/g)");
    expect(src).toContain('grid grid-cols-4');
    expect(src).toContain('tr("Messages")');
    expect(src).not.toContain("'Only you and ' + peerName");
    expect(src.indexOf('data-testid="safety-number"')).toBeLessThan(src.indexOf('{rows.map('));
  });
});

describe('074 search in the chat', () => {
  it('searches what people see: file names, reply text; never encoded data or internal markers', () => {
    expect(searchable('[ATTACHMENT:application/pdf]data:application/pdf;base64,JVBERi0=|contrato-v3.pdf')).toEqual({ text: 'contrato-v3.pdf', kind: 'files' });
    expect(searchable('__REPLY__m1__SNIPPET__a__::Lo he leído')).toEqual({ text: 'Lo he leído', kind: 'messages' });
    expect(searchable('mira https://ledgerchat.org')).toEqual({ text: 'mira https://ledgerchat.org', kind: 'links' });
    expect(searchable('__AUDIO__data:audio/webm;base64,GkXfow==')).toBeNull();
    expect(searchable('__PAYMENT__::{}')).toBeNull();
  });
  it('the jump buttons are 44 px and the note is there', () => {
    const src = read('components/chat/InChatSearch.tsx');
    expect((src.match(/icon-btn w-11 h-11/g) || []).length).toBe(3);
    expect(src).toContain('t("The search runs on this device. Nothing you type here leaves it.")');
    expect(src).not.toMatch(/fetch\(|@xmtp/);
  });
});

describe('076 delete for everyone asks first', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  it('the menu item only opens the question; the revoke runs on confirm', () => {
    expect(v2).toContain('if (contextMenu?.id) { setConfirmRevokeId(contextMenu.id); setContextMenu(null); }');
    const at = v2.indexOf('open={!!confirmRevokeId}');
    expect(at).toBeGreaterThan(0);
    expect(v2.slice(at, at + 1200)).toContain('executeSend(`__REVOKE__${id}`);');
    expect(v2.match(/executeSend\(`__REVOKE__\$\{contextMenu\.id\}`\)/g)).toBeNull();
  });
  it('the dialog starts on Cancel and closes with Escape', () => {
    const d = read('components/chat/ui/ConfirmDialog.tsx');
    expect(d).toContain('cancelRef.current?.focus();');
    expect(d).toContain("if (e.key === 'Escape')");
    expect(d).toContain('role="alertdialog"');
  });
});

describe('090 report a message', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  it('the menu offers Report on messages from others, and the sheet sends the reason', () => {
    expect(v2).toMatch(/\{!mine && \(\s*<button role="menuitem" type="button" onClick=\{\(\) => \{ setReporting\(/);
    expect(v2).toContain('void reportMessage(r.id, r.content, reason, reported, includeText);');
    // The text travels only when the person chose to attach it (16 Dec 2026, PROMPT_MODERACION_Y_SOPORTE.md).
    expect(v2).toContain("body: JSON.stringify({ messageHash: msgHash, timestamp: Date.now(), reason, reportedAddress, ...(includeText ? { evidence: content.slice(0, 2000) } : {}) }),");
  });
  it('says the truth about what is sent: a fingerprint, not the text', () => {
    const sheet = read('components/chat/ReportMessageSheet.tsx');
    expect(sheet).toContain('a fingerprint of this message and the reason, not its text');
    expect(v2).toContain("crypto.subtle.digest('SHA-256'");
  });
  it('a failed report says so instead of thanking', () => {
    expect(v2).toContain('if (!r.ok) throw new Error(String(r.status));');
    expect(v2).toContain('tr("The report did not go through. Try again in a moment.")');
  });
});

describe('068 forward', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  it('sends to one or several chats with { to }, without switching the open chat', () => {
    expect(v2).toContain("if (await executeSendRef.current?.(`[Forwarded] ${content}`, { to })) sent++;");
    expect(v2).not.toContain('setTimeout(() => { executeSendRef.current?.(`[Forwarded] ${content}`); setActivePeer(currentPeer); }, 300);');
  });
  it('the note is true: the copy carries no source chat', () => {
    expect(v2).toContain('`[Forwarded] ${content}`');
    expect(read('components/chat/ForwardSheet.tsx')).toContain('It does not say which chat it came from.');
  });
});

describe('079 pinned banner and 082 unreadable message', () => {
  it('the pinned banner is a button with a 44 px Unpin', () => {
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    expect(v2).toContain('<button type="button" onClick={() => revealMessage(pinnedMessageId)}');
    expect(v2).not.toContain('cursor-pointer transition-colors z-20 shrink-0 relative" onClick={() => {');
  });
  it('a message this device cannot read is a notice, not a bubble', () => {
    const b = read('components/chat/MessageBubble.tsx');
    expect(b).toContain("const unreadable = typeof msg.content !== 'string' && !msg.fallback;");
    expect(b).toContain('const isPlainText = !unreadable && !moneyElsewhere && !(isAgreement');
    expect(b).toContain('data-testid="unreadable-message"');
  });
});

describe('098 message details', () => {
  it('shows sent time and the current state, never invented delivery or read times', () => {
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    expect(v2).toContain("status: (m as any)?.status,");
    expect(v2).toContain("msgDetails.status === 'delivered' || msgDetails.status === 'read'");
    expect(v2).toContain('tr("Read shows only while read receipts are on.")');
    expect(v2).not.toMatch(/deliveredAt|readAt/);
  });
});

describe('063 attach', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  const drawer = v2.slice(v2.indexOf('const allItems: Item[] = ['), v2.indexOf('const items = allItems.filter('));
  it('every line of the drawer is translated', () => {
    expect(drawer).not.toMatch(/sublabel: '|sublabel: `/);
    expect(drawer).not.toContain('`Disappearing after');
  });
  it('a grid of tiles, four to a row, and a true note about photos', () => {
    expect(v2).toContain('<div className="grid grid-cols-4 gap-y-1">');
    expect(v2).toContain('Photos up to 20 MB are sent without their location or camera data.');
    expect(read('lib/chat/send-attachment.ts')).toMatch(/Photos up to 20 MB are re-encoded first/);
  });
});

describe('194 block asks first', () => {
  it('contact info opens the question; blockPeer runs on confirm', () => {
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    expect((v2.match(/onBlock=\{\(\) => setConfirmBlockPeer\(activePeer\)\}/g) || []).length).toBe(2);
    expect(v2).toContain('onConfirm={() => { const p = confirmBlockPeer; setConfirmBlockPeer(null); if (p) blockPeer(p); }}');
  });
  it('the words match what blocking does: local, synced, consent denied, nobody told', () => {
    const lib = read('lib/chat/blockActions.ts');
    expect(lib).toContain("setPeerConsent(");
    expect(lib).toContain("setSynced(");
  });
});

describe('111 leave group and delete chat ask first', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  it('the list menu opens the question; leaving and deleting run on confirm', () => {
    expect(v2).toContain("setListConfirm({ kind: 'delete', peer: p });");
    expect(v2).toContain("setListConfirm({ kind: 'leave', peer: p });");
    expect(v2).not.toContain('onClick={() => deleteConversation(sidebarMenu.peer)}');
    const dlg = v2.slice(v2.indexOf('open={!!listConfirm}'), v2.indexOf('open={!!listConfirm}') + 2000);
    expect(dlg).toContain('if (g?.leave) await (g as any).leave();');
  });
});

describe('089 scheduled messages', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  it('the composer links to every scheduled message; the time is translated', () => {
    expect(v2).toContain('{tr("See all {count}", { count: mine.length })}');
    expect(v2).not.toContain('{tr(describeSendTime(m.sendAt))}');
    expect(v2).toContain('items={scheduledForPeer(scheduledList, activePeer)}');
  });
  it('the note matches lib/chat/scheduled: sent from this device', () => {
    expect(read('components/chat/ScheduledMessagesSheet.tsx')).toContain('They are sent from this device at that time, not from a server.');
  });
});

describe('078 several messages at once', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  it('Select in the message menu starts it; a tap marks a message, nothing inside it opens', () => {
    expect(v2).toContain('setSelection(new Set([String(contextMenu.id)]));');
    expect(v2).toContain('onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); toggleSelected(id); }}');
    expect(v2).toContain('role="checkbox" aria-checked={on}');
  });
  it('rows draw again when the selection changes (they are memoised on the message)', () => {
    const list = read('components/chat/VirtualizedMessageList.tsx');
    expect(list).toContain('prev.renderVersion === next.renderVersion &&');
    // Wave 62 (081): the thread counts under the messages ride on the same version.
    expect(v2).toContain("renderVersion={`${selection ? `sel:${[...selection].sort().join(',')}` : ''}|${threads.signature}`}");
  });
  it('forwarding several sends one forwarded message per selected message, with { to }', () => {
    expect(v2).toContain('for (const text of list) ok = (await executeSendRef.current?.(`[Forwarded] ${text}`, { to })) !== false && ok;');
  });
});

describe('033 unlink a device asks first', () => {
  it('Unlink opens the question; the revoke runs on confirm; 44 px', () => {
    const p = read('components/link/LinkedDevicesPanel.tsx');
    expect(p).toContain('onClick={() => setAskUnlink(d)}');
    expect(p).toContain('onConfirm={() => { const d = askUnlink; setAskUnlink(null); if (d) void unlink(d); }}');
    expect(p).not.toContain('onClick={() => void unlink(d)}');
  });
});
