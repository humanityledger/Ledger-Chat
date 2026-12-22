'use client';
/**
 * The ZKPassport request code (29 Nov 2026). The request link is long, so the code is dense: square
 * modules (round dots blur at this density), error correction Q, and ZKPassport's own mark
 * (public/brand/zkpassport-logo.png) small in the centre, well inside what level Q can lose. Sized by
 * its container; /connect gives it room (ConnectView.module.css, .form:has([data-zk-qr])).
 */
import React from 'react';
import QRCode from 'react-qr-code';

export function ZkPassportQr({ value, title }: { value: string; title: string }) {
  return (
    <div data-zk-qr="" role="img" aria-label={title} style={{ position: 'relative', width: '100%', aspectRatio: '1 / 1' }}>
      <QRCode value={value} level="Q" size={1024} fgColor="#0b0d12" bgColor="#ffffff" style={{ display: 'block', width: '100%', height: '100%' }} viewBox="0 0 1024 1024" />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute', left: '50%', top: '50%', width: '19%', aspectRatio: '1 / 1', transform: 'translate(-50%, -50%)',
          borderRadius: '50%', background: '#ffffff', padding: '2.2%', boxSizing: 'border-box', boxShadow: '0 0 0 1px rgba(16,24,40,0.06)',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/zkpassport-logo.png" srcSet="/brand/zkpassport-logo-192.webp 192w, /brand/zkpassport-logo.png 868w" sizes="96px" alt="" width={96} height={96} style={{ display: 'block', width: '100%', height: '100%', borderRadius: '50%' }} />
      </span>
    </div>
  );
}
