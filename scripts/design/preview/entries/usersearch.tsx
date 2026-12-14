import { LedgerChatUserSearch } from '@/components/chat/LedgerChatUserSearch';
export default function Preview() { return <div className="h-full bg-white"><LedgerChatUserSearch myAddress="0x00000000000000000000000000000000000000e2" onClose={() => undefined} onAddContact={() => undefined as any} /></div>; }
