"use client";

import React from "react";
import Link from "next/link";
import { NAV } from "@/lib/docs/registry";
import { useT } from "@/lib/i18n/client";
import { useMoneyInApp } from "@/components/edition/useMoneyInApp";
import { pageInMessaging } from "@/lib/edition/play";
import s from "./Docs.module.css";

/**
 * The sidebar navigation. Used in the desktop sidebar and in the drawer on
 * narrow screens, so it has no state of its own: the current page is passed in.
 */
export function DocsNav({ current, onNavigate }: { current: string; onNavigate?: () => void }) {
  const t = useT();
  const money = useMoneyInApp();
  // The Android app 1.0 opens the legal pages and the contact, not the rest of the documentation.
  const nav = money ? NAV : NAV.map((g) => ({ ...g, pages: g.pages.filter((p) => pageInMessaging(p.href)) })).filter((g) => g.pages.length > 0);
  return (
    <nav className={s.nav} aria-label={t("Documentation")}>
      {nav.map((group) => (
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
