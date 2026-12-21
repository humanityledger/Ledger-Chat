import React, { useState } from 'react';
import { CrystalNavBar, type NavTab } from '@/components/chat/CrystalNavBar';
export default function Preview() {
  const [tab, setTab] = useState<NavTab>('chats');
  return <div style={{ height: '100vh', background: '#fff' }}><CrystalNavBar activeTab={tab} onTabChange={setTab} unreadCounts={{ chats: 3 }} /></div>;
}
