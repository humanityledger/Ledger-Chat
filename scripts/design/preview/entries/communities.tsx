import { LedgerCommunitiesTab } from '@/components/chat/LedgerCommunitiesTab';
const list = [
  { id: 'c1a2', name: 'Aztec builders', description: 'Noir, contracts and the network', membersCount: 128, isPrivate: false, createdAt: 0, joinCode: 'abc', myRole: 'ADMIN' },
  { id: 'd4e5', name: 'Barrio Malasaña', description: 'Vecinos del barrio', membersCount: 42, isPrivate: true, createdAt: 0, joinCode: 'def' },
  { id: 'f6a7', name: 'Club de lectura', description: 'Un libro al mes', membersCount: 9, isPrivate: true, createdAt: 0, joinCode: 'ghi' },
];
const realFetch = window.fetch.bind(window);
window.fetch = (async (u: any, o?: any) => String(u).startsWith('/api/chat/communities') ? new Response(JSON.stringify({ communities: String(u).includes('discover') ? [] : list }), { status: 200 }) : realFetch(u, o)) as any;
export default function Preview() {
  return <div className="flex flex-col h-full bg-white"><LedgerCommunitiesTab myAddress="0x00000000000000000000000000000000000000e2" onOpenCommunity={() => undefined} /></div>;
}
