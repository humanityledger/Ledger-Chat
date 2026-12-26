'use client';
/**
 * What is on the screen while the chat arrives (block A2, 26 Dec 2026).
 *
 * Until now /chat came empty from the server, and a person who was already in looked at a blank page and then at a logo, on a slow link for
 * half a minute. Now the server draws the list of chats in still blocks (docs/design/NORMA.md §5: no shimmer), in the places the real one
 * takes: the classes are those of components/terminal/LedgerChatV2.tsx and components/chat/list, so nothing jumps when it comes.
 *
 * It knows nothing of the person: no name, no address, not how many chats. So it can be there before the PIN is written
 * (components/auth/TuringShieldGate.tsx), and must stay so: test/unit/chat/chat-opening.dom.test.ts.
 *
 * Somebody who is not signed in is on the way to /connect and sees the mark, as before. Only the server knows which of the two it is
 * before any script runs, so it writes it on <html> (`data-signed-in`, app/layout.tsx) and the style sheet picks (app/globals.css).
 */
import { BootMark } from '@/components/layout/BootMark';
import { useT } from '@/lib/i18n/client';

const Bar = ({ w, h, r = 6, className = '' }: { w: number | string; h: number; r?: number; className?: string }) => (
  <span className={`block shrink-0 ${className}`} style={{ width: w, height: h, borderRadius: r, background: 'var(--ld-subtle)' }} />
);
/** Widths of the name and of the last message, so that it reads as a list and not as a table. */
const ROWS: [number, string][] = [[96, '62%'], [72, '38%'], [118, '54%'], [84, '70%'], [104, '46%'], [66, '58%'], [92, '34%'], [110, '64%']];

export function ChatListStill() {
  const t = useT();
  return (
    <div aria-hidden="true" data-testid="chat-still" className="lg-canvas relative flex flex-row flex-1 min-h-0 w-full h-full overflow-hidden text-left">
      <div className="lg-bar hidden md:flex w-[76px] shrink-0 flex-col items-center gap-1.5 py-5">
        <Bar w={40} h={40} r={12} className="mb-4" />
        {[0, 1, 2, 3].map((k) => <span key={k} className="w-12 h-12 grid place-items-center"><Bar w={24} h={24} r={8} /></span>)}
      </div>
      <div className="flex w-full md:w-auto md:flex-1 md:min-w-0 min-[900px]:flex-none min-[900px]:w-[calc(50vw-76px)] lg:w-96 flex-col border-r border-black/[0.06] bg-transparent shrink-0 h-full overflow-hidden">
        <div className="lg-bar relative px-4 py-3 md:px-5 md:pt-5 md:pb-3 flex flex-col gap-3 md:gap-4" style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 12px))' }}>
          <div className="hidden md:flex items-center justify-between gap-3 pt-2">
            <span className="text-[26px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">{t('Chats')}</span>
            <span className="flex items-center gap-1.5"><Bar w={40} h={40} r={12} /><Bar w={40} h={40} r={12} /></span>
          </div>
          <div className="flex md:hidden items-center gap-2.5 py-1">
            <Bar w={36} h={36} r={10} />
            <span className="flex flex-col gap-1.5"><Bar w={88} h={12} /><Bar w={64} h={10} /></span>
          </div>
          <span className="w-full h-10 md:h-11 lg-recessed rounded-full" />
          <span className="flex gap-1.5 py-1">{[48, 86, 74].map((w) => <Bar key={w} w={w} h={36} r={18} />)}</span>
        </div>
        <div className="px-4 md:px-3 pt-3 flex-1 min-h-0 overflow-hidden">
          <span className="block px-1 pb-2"><Bar w={52} h={16} /></span>
          <div className="ld-card">
            {ROWS.map(([name, text], k) => (
              <div key={k} className={`px-4 min-h-[72px] py-3 flex items-center gap-3 w-full ${k ? 'border-t border-[#e8e8e6]' : ''}`}>
                <Bar w={48} h={48} r={14} />
                <span className="flex-1 min-w-0 flex flex-col gap-2.5"><Bar w={name} h={13} /><Bar w={text} h={11} /></span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="hidden min-[900px]:block flex-1" />
    </div>
  );
}

export function ChatOpening({ label = 'Opening Ledger Chat' }: { label?: string }) {
  const t = useT();
  return (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col bg-white" data-testid="chat-opening">
      <div role="status" className="sr-only">{t(label)}</div>
      <div className="hl-opening-in flex-1 min-h-0 w-full"><ChatListStill /></div>
      <div className="hl-opening-out flex-1 min-h-0 w-full place-items-center" aria-hidden="true"><BootMark label="" /></div>
    </div>
  );
}
