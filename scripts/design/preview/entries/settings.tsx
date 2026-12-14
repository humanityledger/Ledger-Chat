import React from 'react';
import { LedgerSettingsFull } from '@/components/chat/LedgerSettingsFull';
export default function Preview() {
  return (
    <div data-chat-page="true" className="relative flex flex-col w-full h-full overflow-hidden bg-white">
      <LedgerSettingsFull myAddress="0x00000000000000000000000000000000000000e2" myName="Lucía Romero" onClose={() => undefined} />
    </div>
  );
}
