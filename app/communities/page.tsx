"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Users, Hash, Search, ChevronRight } from 'lucide-react';
import { SystemFooter } from '@/components/landing/SystemFooter';
import { HLLogo } from '@/components/shared/HLLogo';
import { formatCount } from '@/lib/communities/analytics';
import { useT } from '@/lib/i18n/client';

interface PublicCommunity {
  id: string;
  name: string;
  description?: string | null;
  joinCode?: string | null;
  slug?: string | null;
  _count?: { members?: number; channels?: number };
}

type LoadState = 'loading' | 'ready' | 'error';

export default function CommunitiesPage() {
  const t = useT();
  const [communities, setCommunities] = useState<PublicCommunity[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/communities', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (cancelled) return;
        setCommunities(Array.isArray(d?.communities) ? d.communities : []);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return communities;
    return communities.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q),
    );
  }, [communities, search]);

  return (
    <div className="min-h-screen bg-[#F9F3EA] text-[#141900] flex flex-col">
      <nav className="w-full bg-white border-b border-[#E8E8E6] sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <HLLogo size={24} theme="dark" />
            <span className="hidden sm:inline font-semibold text-[15px] tracking-tight whitespace-nowrap">{t("Ledger Chat")}</span>
            <span className="hidden sm:inline text-[15px] text-[#626554]">/</span>
            <span className="hidden sm:inline text-[15px] text-[#4b4f3b]">{t("Communities")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/protocol"
              className="hidden sm:inline-flex h-9 px-3 items-center text-[13px] font-medium text-[#4b4f3b] hover:text-[#141900] transition-colors duration-150 ease-out"
            >
              {t("Protocol")}
            </Link>
            <Link
              href="/chat"
              className="h-11 px-4 shrink-0 whitespace-nowrap inline-flex items-center bg-[#141900] hover:bg-[#292E17] text-white rounded-xl text-[13px] font-medium transition-colors duration-150 ease-out"
            >
              {t("Open Ledger Chat")}
            </Link>
          </div>
        </div>
      </nav>

      <header className="bg-white border-b border-[#E8E8E6]">
        <div className="max-w-6xl mx-auto px-6 py-10">
          <h1 className="text-[28px] font-display font-normal leading-[1.06] tracking-[-0.045em]">{t("Public communities")}</h1>
          <p className="mt-1 text-[14px] text-[#626554] max-w-xl">
            {t("Communities that chose to be listed. Joining opens Ledger Chat and requires signing in with your wallet.")}
          </p>
          <div className="mt-6 relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#626554]" size={16} strokeWidth={1.5} />
            <input
              type="text"
              placeholder={t("Search by name or description")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-9 pr-3 bg-white border border-[#E8E8E6] rounded-xl text-[14px] outline-none focus:border-[#141900] transition-colors duration-150 ease-out placeholder:text-[#626554]"
            />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        {state === 'loading' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-44 bg-[#F2EDE4] rounded-2xl" aria-hidden />
            ))}
          </div>
        ) : state === 'error' ? (
          <div className="bg-white rounded-2xl border border-[#E8E8E6] p-6 max-w-md">
            <h2 className="text-[14px] font-semibold">{t("The list could not be read")}</h2>
            <p className="mt-1 text-[13px] text-[#4b4f3b]">{t("The server did not answer. Try again in a moment.")}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E8E8E6] p-6 max-w-md">
            <h2 className="text-[14px] font-semibold">{t("No public communities")}</h2>
            <p className="mt-1 text-[13px] text-[#4b4f3b]">
              {search ? t("Nothing matches this search.") : t("No community is listed yet. You can create one in Ledger Chat.")}
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/chat?join=${encodeURIComponent(c.joinCode || c.slug || c.id)}`}
                  className="group h-full flex flex-col bg-white rounded-2xl border border-[#E8E8E6] hover:border-[#D3D4CE] p-5 transition-colors duration-150 ease-out"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#141900] text-white text-[13px] font-semibold flex items-center justify-center shrink-0">
                      {c.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold truncate">{c.name}</h3>
                      <div className="mt-0.5 flex items-center gap-3 text-[12px] text-[#626554] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Users size={12} strokeWidth={1.5} /> {formatCount(c._count?.members)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Hash size={12} strokeWidth={1.5} /> {formatCount(c._count?.channels)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 text-[13px] text-[#4b4f3b] leading-relaxed flex-1 line-clamp-3">
                    {c.description || t("No description.")}
                  </p>
                  <div className="mt-4 pt-3 border-t border-[#E8E8E6] flex items-center justify-between text-[13px]">
                    <span className="text-[#626554]">{t("Public")}</span>
                    <span className="inline-flex items-center gap-0.5 font-medium text-[#141900]">
                      {t("Open")}{" "}<ChevronRight size={14} strokeWidth={1.5} />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>

      <SystemFooter />
    </div>
  );
}
