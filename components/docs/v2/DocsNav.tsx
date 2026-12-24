"use client";

import React from "react";
import Link from "next/link";
import { NAV } from "@/lib/docs/registry";
import { useT } from "@/lib/i18n/client";
import { outsidePlay } from "@/lib/platform/play-edition";
import { useInsidePlayApp } from "@/lib/platform/usePlayEdition";
import s from "./Docs.module.css";

/**
 * The sidebar navigation. Used in the desktop sidebar and in the drawer on
 * narrow screens, so it has no state of its own: the current page is passed in.
 */
export function DocsNav({ current, onNavigate }: { current: string; onNavigate?: () => void }) {
  const t = useT();
  const play = useInsidePlayApp();
  // Inside the Android app, only the pages it opens.
  const groups = play ? NAV.map((g) => ({ ...g, pages: g.pages.filter((p) => !outsidePlay(p.href)) })).filter((g) => g.pages.length > 0) : NAV;
  return (
    <nav className={s.nav} aria-label={t("Documentation")}>
      {groups.map((group) => (
        <div key={group.title} className={s.navGroup}>
          <p className={s.navTitle}>{t(group.title)}</p>
          <ul className={s.navList}>
            {group.pages.map((page) => {
              const active = page.href === current;
              return (
                <li key={page.href}>
                  <Link
                    href={page.href}
                    className={`${s.navLink} ${active ? s.navLinkActive : ""}`}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                  >
                    {t(page.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
