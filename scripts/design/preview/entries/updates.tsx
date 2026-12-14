import { LedgerUpdatesTab } from '@/components/chat/LedgerUpdatesTab';
const A = (n: number) => `0x${String(n).padStart(40, '0')}`;
const now = Date.now();
const statuses = [
  { id: 's1', authorAddress: A(1), authorName: 'Lucía R.', type: 'text', content: 'Hoy en el Retiro', createdAt: new Date(now - 3600e3).toISOString(), expiresAt: new Date(now + 20 * 3600e3).toISOString() },
  { id: 's2', authorAddress: A(2), authorName: 'Marco P.', type: 'text', content: 'Nuevo piso', createdAt: new Date(now - 4 * 3600e3).toISOString(), expiresAt: new Date(now + 18 * 3600e3).toISOString() },
];
const realFetch = window.fetch.bind(window);
window.fetch = (async (u: any, o?: any) => String(u).startsWith('/api/') ? new Response(JSON.stringify({ statuses, stories: statuses, items: statuses }), { status: 200 }) : realFetch(u, o)) as any;
export default function Preview() {
  return <div className="flex flex-col h-full bg-white"><LedgerUpdatesTab myAddress={A(9)} myName="Ana G." contacts={[{ peerAddress: A(1), name: 'Lucía R.' }, { peerAddress: A(2), name: 'Marco P.' }]} onOpenChat={() => undefined} /></div>;
}
