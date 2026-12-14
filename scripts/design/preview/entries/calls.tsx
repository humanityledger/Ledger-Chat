import { LedgerCallsTab } from '@/components/chat/LedgerCallsTab';
const now = Date.now();
const A = (n: number) => `0x${String(n).padStart(40, '0')}`;
const callHistory = [
  { id: '1', peerAddress: A(1), peerName: 'Lucía R.', type: 'voice' as const, direction: 'incoming' as const, duration: 252, timestamp: now - 3600e3 },
  { id: '2', peerAddress: A(2), peerName: 'Marco P.', type: 'video' as const, direction: 'outgoing' as const, duration: 1220, timestamp: now - 5 * 3600e3 },
  { id: '3', peerAddress: A(3), peerName: 'Aiko T.', type: 'voice' as const, direction: 'incoming' as const, missed: true, timestamp: now - 26 * 3600e3 },
  { id: '4', peerAddress: A(4), peerName: 'Diego M.', type: 'voice' as const, direction: 'outgoing' as const, duration: 64, timestamp: now - 50 * 3600e3 },
];
export default function Preview() {
  return <div className="flex flex-col h-full bg-white"><LedgerCallsTab {...({ callHistory, myAddress: A(9), contacts: callHistory.map(c => ({ peerAddress: c.peerAddress, name: c.peerName })), onStartCall() {}, onOpenChat() {}, onNew() {}, onSchedule() {}, onKeypad() {} } as any)} /></div>;
}
