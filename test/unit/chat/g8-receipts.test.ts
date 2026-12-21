/**
 * D31 (prompt "100 errores nuevos", 18 Dec 2026): no delivery or read receipt to a request still held by
 * the G8 shield. A receipt told a stranger that this device is online and got the message.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

describe('receipts and the G8 shield', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('the delivery receipt checks the shield', () => {
    expect(chat).toMatch(/!willSendRead && !g8Hold\(String\(msgConvPeer\)\.toLowerCase\(\)\)\n\s+\) \{\n\s+sendMessage\(client, msgConvPeer, `__DELIVERED__\$\{realId\}`/);
  });
  it('both read receipts check the shield', () => {
    expect(chat).toMatch(/\/\^0x\[a-fA-F0-9\]\{40\}\(\[a-fA-F0-9\]\{24\}\)\?\$\/\.test\(msgConvPeer\) && !g8Hold\(String\(msgConvPeer\)\.toLowerCase\(\)\)\) \{\n\s+sendMessage\(client, msgConvPeer, `__READ__\$\{realId\}`/);
    expect(chat).toMatch(/if \(lastPeerMsgId && !isGroupPeer && !g8Hold\(activePeerStr\.toLowerCase\(\)\)\) \{/);
  });
  it('every receipt send site is one of the three checked ones', () => {
    const sends = chat.match(/sendMessage\(client, [A-Za-z]+, `__(?:DELIVERED|READ)__/g) || [];
    expect(sends).toHaveLength(3);
  });
});
