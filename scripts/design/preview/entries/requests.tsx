import { ContactRequestsPanel } from '@/components/chat/ContactRequestsPanel';
export default function Preview() { return <div style={{ height: '100vh', background: '#fff' }}><ContactRequestsPanel {...({ isOpen: true, open: true, onClose: () => undefined, myAddress: '0x00000000000000000000000000000000000000e2' } as any)} /></div>; }
