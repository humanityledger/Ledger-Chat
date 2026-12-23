'use client';
/**
 * Test-only: giving, opening, passing on, selling and buying gifts between two people, with the real screens and the
 * real contract. Reachable only in builds with NEXT_PUBLIC_E2E_HARNESS=1, at /chat?e2e=gifts. scripts/ui/gifts-e2e.ts
 * opens one page per person, runs the contract on a chain in memory, answers the relay with the server's own code and
 * carries the messages. Simulated: XMTP, and who signs (a key the script gives, worth nothing).
 */
import React, { useEffect, useState } from 'react';
import { privateKeyToAccount } from 'viem/accounts';
import type { Address, Hex } from 'viem';
import { AgreementCard } from '@/components/chat/AgreementCard';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';
import { HeaderMenu } from '@/components/chat/conversation/HeaderMenu';
import { GiftLook } from '@/components/gifts/GiftLook';
import { GiftOwed } from '@/components/gifts/GiftOwed';
import { GiftShelf } from '@/components/gifts/GiftShelf';
import { GiftShop } from '@/components/gifts/GiftShop';
import { GiftWallet } from '@/components/gifts/GiftWallet';
import { giftsChanged } from '@/components/gifts/useGift';
import { localChainForTests } from '@/lib/gifts/config';
import { saveLocalContact } from '@/lib/wallet/localAddressBook';
import { signerForTests } from '@/lib/gifts/signer';

interface Setup { me: string; key: Hex; peer: { name: string; address: Address }; contract: string; usdc: string }
declare global { interface Window { __gifts?: Setup; __giftsApi?: { take: () => string[]; deliver: (text: string) => void; refuse: (on: boolean) => void } } }

/** /chat?e2e=gifts&look: the gifts before there is a contract, and the More menu over a conversation. */
function Look() {
  const [show, setShow] = useState(false), [menu, setMenu] = useState(false), no = (): void => {};
  return (
    <div data-testid="gifts-look" className="min-h-screen bg-white">
      <ConversationHeader avatar={<span className="block h-9 w-9 rounded-xl bg-[#d3d4ce]" />} displayName="0xc64a…090c" verified={false} online={false} typing={false} idle="Tap for contact info" disappearing={false} secret={false} verifiedE2E={false} pay={null} onBack={no} onOpenContactInfo={no} onVerify={no} onVoiceCall={no} onVideoCall={no} onToggleMenu={() => setMenu((v) => !v)} menuOpen={menu}
        menu={menu && <HeaderMenu label="More options" onClose={() => setMenu(false)}>{['Contact info', 'Search in chat', 'Saved messages', 'Save contact', 'Verify encryption', 'Wallpaper', 'Private wallet'].map((x) => <button key={x} type="button" role="menuitem" className="block h-11 w-full px-3 text-left text-[14.5px] text-[#141900]">{x}</button>)}</HeaderMenu>} />
      <p className="p-4 text-[15px] leading-7 text-[#141900]">{'Messages in this chat are end-to-end encrypted between your devices. '.repeat(14)}</p>
      <button type="button" data-testid="give" className="fixed bottom-6 left-4 h-11 rounded-full bg-[#141900] px-4 text-[14px] font-semibold text-white" onClick={() => setShow(true)}>Gift</button>
      {show && <GiftLook onClose={() => setShow(false)} />}
    </div>
  );
}

export default function GiftsHarness() {
  const [ready, setReady] = useState(false), [messages, setMessages] = useState<{ id: string; text: string; mine: boolean }[]>([]), [shop, setShop] = useState(false), it = typeof window === 'undefined' ? undefined : window.__gifts;
  const [out] = useState<{ box: string[]; no: boolean }>(() => ({ box: [], no: false }));
  useEffect(() => {
    if (!it) return; const account = privateKeyToAccount(it.key); if (it.contract) localChainForTests(it.contract, it.usdc); signerForTests({ address: account.address, sign: (td) => account.signTypedData(td as never) });
    window.__giftsApi = { take: () => out.box.splice(0), deliver: (text) => { setMessages((m) => [...m, { id: crypto.randomUUID(), text, mine: false }]); giftsChanged(); }, refuse: (on) => { out.no = on; } }; saveLocalContact(account.address, { peerAddress: it.peer.address, name: it.peer.name } as never); setReady(true);
  }, [it, out]);
  if (!it && window.location.search.includes('look')) return <Look />;
  if (!it || !ready) return <p data-testid="gifts-harness-empty">No setup</p>;
  const send = (text: string): boolean => { if (out.no) return false; out.box.push(text); setMessages((m) => [...m, { id: crypto.randomUUID(), text, mine: true }]); return true; };
  return (
    <div data-testid="gifts-harness" className="min-h-screen bg-[#F9F3EA] p-4 space-y-3">
      <div className="flex items-center justify-between"><h1 className="text-[17px] font-semibold text-[#141900]">{it.me}</h1><button type="button" data-testid="give" className="h-11 px-4 rounded-full bg-[#141900] text-white text-[14px] font-semibold" onClick={() => setShop(true)}>Gift</button></div>
      {messages.map((m) => <div key={m.id} data-testid="message" className={m.mine ? 'flex justify-end' : 'flex justify-start'}><AgreementCard raw={m.text} isMe={m.mine} /></div>)}
      <div className="rounded-2xl bg-white"><GiftShelf address={privateKeyToAccount(it.key).address} own /></div>
      <div className="rounded-2xl bg-white" data-testid="peer-shelf"><GiftShelf address={it.peer.address} onGive={it.contract ? undefined : () => setShop(true)} /></div>
      <div className="max-w-[420px] overflow-hidden rounded-2xl bg-white"><GiftWallet address={privateKeyToAccount(it.key).address} /></div>
      {!shop && <GiftOwed peer={{ ...it.peer, send }} />}
      {shop && <GiftShop peer={{ ...it.peer, send }} onClose={() => setShop(false)} />}
    </div>
  );
}
