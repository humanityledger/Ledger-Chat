/**
 * /status — live status of Ledger Chat and of the Aztec network it uses (5 Dec 2026), drawn on the
 * landing's field. Every bar comes from a measurement (lib/status/summary.ts); the raw data is public
 * at /api/status/summary.
 */
import type { Metadata } from 'next';
import { AmbientField } from '@/components/landing/site/AmbientField';
import { SiteFooter, SiteHeader } from '@/components/landing/site/Chrome';
import { StatusBoard } from '@/components/status/StatusBoard';
import site from '@/components/landing/site/site.module.css';

export const metadata: Metadata = {
  title: 'Status · Ledger Chat',
  description: 'Live status of Ledger Chat and of the Aztec network it uses, measured every few seconds.',
};

export default function StatusPage() {
  return (
    <div className={site.site} data-site="public">
      <AmbientField />
      <SiteHeader home={false} />
      <main id="main-content" style={{ position: 'relative', zIndex: 1 }}>
        <StatusBoard />
      </main>
      <SiteFooter />
    </div>
  );
}
