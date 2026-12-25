"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Github, Menu, Search, X } from "lucide-react";
import { HLMark } from "@/components/shared/HLLogo";
import { EXTERNAL_LINKS } from "@/lib/constants/links";
import { WebOnly } from "@/components/edition/WebOnly";
import { DocsNav } from "./DocsNav";
import { SearchDialog } from "./SearchDialog";
import { useT } from "@/lib/i18n/client";
import s from "./Docs.module.css";

export function DocsHeader({ current }: { current: string }) {
  const t = useT();
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shortcut, setShortcut] = useState("Ctrl K");

  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (mac) setShortcut("⌘ K");
  }, []);

  // Close the drawer whenever the page changes.
  useEffect(() => setDrawerOpen(false), [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const closeSearch = useCallback(() => setSearchOpen(false), []);

  return (
    <>
      <header className={s.header}>
        <div className={s.headerInner}>
          <div className={s.brandRow}>
            <button
              type="button"
              className={`${s.iconButton} ${s.menuButton}`}
              onClick={() => setDrawerOpen(true)}
              aria-label={t("Open navigation")}
              aria-expanded={drawerOpen}
            >
              <Menu size={19} strokeWidth={1.9} aria-hidden="true" />
            </button>
            <Link href="/" className={s.brand} aria-label={t("Ledger Chat home")}>
              <HLMark size={26} label="Ledger Chat" />
              <span className={s.brandName}>Ledger Chat</span>
            </Link>
            <span className={s.brandDivider} aria-hidden="true" />
            <WebOnly>
              <Link href="/docs/overview" className={s.brandSection}>
                {t("Docs")}
              </Link>
            </WebOnly>
          </div>

          <div className={s.searchSlot}>
            <button type="button" className={s.searchTrigger} onClick={() => setSearchOpen(true)} aria-label={t("Search documentation")}>
              <Search size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>{t("Search")}</span>
              <span className={s.kbd} aria-hidden="true">
                {shortcut}
              </span>
            </button>
          </div>

          <div className={s.actions}>
            <button
              type="button"
              className={`${s.iconButton} ${s.searchIconButton}`}
              onClick={() => setSearchOpen(true)}
              aria-label={t("Search documentation")}
            >
              <Search size={18} strokeWidth={1.9} aria-hidden="true" />
            </button>
            <WebOnly>
              <Link href="/docs/developers" className={`${s.headerLink} ${s.hideMedium}`}>
                {t("Developers")}
              </Link>
            </WebOnly>
            <a
              href={EXTERNAL_LINKS.github.repo}
              target="_blank"
              rel="noopener noreferrer"
              className={`${s.iconButton} ${s.hideTiny}`}
              aria-label={t("Humanity Ledger on GitHub")}
            >
              <Github size={18} strokeWidth={1.75} aria-hidden="true" />
            </a>
            <Link href="/chat" className={s.primaryButton}>
              <span className={s.hideNarrow}>{t("Open Ledger Chat")}</span>
              <span className={s.showNarrow}>{t("Open app")}</span>
            </Link>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <>
          <div className={s.overlay} onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className={s.drawer} role="dialog" aria-modal="true" aria-label={t("Documentation navigation")}>
            <div className={s.drawerHead}>
              <Link href="/" className={s.brand} aria-label={t("Ledger Chat home")}>
                <HLMark size={24} label="Ledger Chat" />
                <span className={s.brandName}>Ledger Chat</span>
              </Link>
              <button type="button" className={s.iconButton} onClick={() => setDrawerOpen(false)} aria-label={t("Close navigation")}>
                <X size={19} strokeWidth={1.9} aria-hidden="true" />
              </button>
            </div>
            <div className={s.drawerBody}>
              <DocsNav current={current} onNavigate={() => setDrawerOpen(false)} />
            </div>
            <div className={s.drawerFoot}>
              <WebOnly><Link href="/docs/developers">{t("Developers")}</Link></WebOnly>
              <a href={EXTERNAL_LINKS.github.repo} target="_blank" rel="noopener noreferrer">
                <Github size={16} strokeWidth={1.75} aria-hidden="true" />
                GitHub
              </a>
            </div>
          </div>
        </>
      )}

      <SearchDialog open={searchOpen} onClose={closeSearch} />
    </>
  );
}
