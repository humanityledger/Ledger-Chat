import React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, SquarePen } from "lucide-react";
import type { DocPage } from "@/lib/docs/types";
import { findByHref, neighbours, tocFor, type TocItem } from "@/lib/docs/registry";
import { EXTERNAL_LINKS } from "@/lib/constants/links";
import { LEGAL_ENTITY } from "@/lib/constants/legalEntity";
import { DocsHeader } from "./DocsHeader";
import { CampaignBeacon } from "./CampaignBeacon";
import { DocsNav } from "./DocsNav";
import { Toc } from "./Toc";
import { Blocks } from "./Blocks";
import { AmbientField } from "@/components/landing/site/AmbientField";
import { SiteFooter } from "@/components/landing/site/Chrome";
import { GoldSeal } from "@/components/personhood/IdentityCard";
import site from "@/components/landing/site/site.module.css";
import { getServerLocale, getT } from "@/lib/i18n/server";
import { translatePage } from "@/lib/docs/i18n";
import { docsTranslator } from "@/lib/docs/i18n-server";
import { HTML_LANG, type Locale } from "@/lib/i18n/locales";
import s from "./Docs.module.css";

/**
 * DocsLayout — the frame every documentation, company and legal page uses.
 *
 * 29 Nov 2026: the same field as the landing (AmbientField: guilloché hairlines, a holographic foil and
 * a gold light that follow the pointer and the scroll), the landing's footer, and the material of the
 * verified identity card (ZKPassport) on the title of every page.
 *
 * Header with search, navigation on the left, the page in the middle, and
 * "On this page" on the right. Below 1280px the right column folds away,
 * below 1024px the navigation moves into a drawer.
 */

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatDate(iso: string, locale: Locale = "en") {
  const [y, m, d] = iso.split("-").map(Number);
  if (locale === "en") return `${d} ${MONTHS[m - 1]} ${y}`;
  try {
    return new Intl.DateTimeFormat(HTML_LANG[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(y, m - 1, d)),
    );
  } catch {
    return `${d} ${MONTHS[m - 1]} ${y}`;
  }
}

/** Pages about the verified person (ZKPassport): their title carries the gold seal of the identity card. */
const IDENTITY_SLUGS = new Set(["zkpassport", "identity", "quickstart", "overview", "devices", "security-model", "data-inventory"]);

/** Which source file holds a page, for the "Suggest an edit" link. */
const SOURCE: Record<string, string> = {
  "Getting started": "lib/docs/pages/getting-started.ts",
  "Ledger Chat": "lib/docs/pages/ledger-chat.ts",
  Protocol: "lib/docs/pages/protocol.ts",
  Security: "lib/docs/pages/security.ts",
  Developers: "lib/docs/pages/developers.ts",
  Company: "lib/docs/pages/company.ts",
  Legal: "lib/docs/pages/legal.ts",
  Blog: "lib/docs/pages/company.ts",
};

/** Pages kept in a file of their own, whatever their group (3 Dec 2026: /docs/post-quantum linked to security.ts). */
const SOURCE_BY_SLUG: Record<string, string> = {
  "post-quantum": "lib/docs/pages/post-quantum.ts",
  zkpassport: "lib/docs/pages/zkpassport.ts",
  guide: "lib/docs/pages/guide.ts",
  "zero-knowledge-history": "lib/docs/pages/zk-history.ts",
  changelog: "lib/docs/pages/changelog.ts",
  brand: "lib/docs/pages/brand.ts",
  "community-guidelines": "lib/docs/pages/community-guidelines.ts",
  developers: "lib/docs/pages/developers.ts",
  "diagrams-system": "lib/docs/pages/diagrams.ts",
  "diagrams-messaging": "lib/docs/pages/diagrams.ts",
  "diagrams-payments": "lib/docs/pages/diagrams.ts",
  "diagrams-security": "lib/docs/pages/diagrams.ts",
};

export interface DocsLayoutProps {
  /** The sidebar entry to highlight. */
  current: string;
  page: DocPage;
  /** Overrides the group shown above the title. */
  group?: string;
  /** Extra content rendered before the page blocks, for interactive pages. */
  before?: React.ReactNode;
  /** Extra content rendered after the page blocks. */
  after?: React.ReactNode;
  /** Extra headings to include in "On this page". */
  extraToc?: TocItem[];
  /** Line under the summary, such as a byline. */
  meta?: React.ReactNode;
}

export async function DocsLayout({ current, page: original, group, before, after, extraToc, meta }: DocsLayoutProps) {
  const t = await getT();
  const locale = await getServerLocale();
  // The page in the reader's language (lib/docs/i18n.ts); interface texts fall back to t().
  const tr = await docsTranslator();
  const page = translatePage(original, tr, locale);
  const label = (text: string) => (tr && tr(text) !== text ? tr(text) : t(text));
  const entry = findByHref(current);
  const groupName = group ?? entry?.group ?? "Documentation";
  const { prev, next } = neighbours(current);
  const toc = [...(extraToc ?? []), ...tocFor(page.blocks)];
  const source = SOURCE_BY_SLUG[page.slug] ?? SOURCE[groupName];

  return (
    <div className={s.root} data-docs-root>
      <AmbientField />
      <CampaignBeacon />
      <DocsHeader current={current} />

      <div className={s.body}>
        <aside className={s.sidebar}>
          <DocsNav current={current} />
        </aside>

        <main className={s.main} id="docs-content">
          <article className={s.content}>
            <header className={s.hero}>
              <svg className={s.heroGuil} viewBox="0 0 400 220" aria-hidden="true" preserveAspectRatio="xMaxYMin slice">
                <g fill="none" stroke="currentColor" strokeWidth="0.6">
                  {[0, 18, 36, 54, 72, 90, 108, 126, 144, 162].map((r) => (
                    <ellipse key={r} cx="330" cy="40" rx="150" ry="62" transform={`rotate(${r} 330 40)`} />
                  ))}
                  <circle cx="330" cy="40" r="160" strokeDasharray="1.5 3.5" />
                </g>
              </svg>
              <div className={s.heroText}>
                <p className={s.crumbs}>{label(groupName)}</p>
                <h1 className={s.title}>{label(original.title ?? original.label)}</h1>
                <p className={s.summary}>{label(original.summary)}</p>
                {meta}
              </div>
              {IDENTITY_SLUGS.has(original.slug) ? <GoldSeal size={64} className={s.heroSeal} /> : null}
            </header>

            <div className={s.prose}>
              {before}
              <Blocks blocks={page.blocks} tr={tr} />
              {after}
            </div>

            <footer className={s.pageFoot}>
              <div className={s.footMeta}>
                <span>{t("Last updated {date}", { date: formatDate(page.updated, locale) })}</span>
                {source && (
                  <a href={`${EXTERNAL_LINKS.github.repo}/blob/main/${source}`} target="_blank" rel="noopener noreferrer">
                    <SquarePen size={14} strokeWidth={1.9} aria-hidden="true" />
                    {t("Suggest an edit")}
                  </a>
                )}
              </div>

              {(prev || next) && (
                <nav className={s.pager} aria-label={t("Previous and next pages")}>
                  {prev && (
                    <Link href={prev.href} className={s.pagerLink}>
                      <ChevronLeft size={18} strokeWidth={1.9} aria-hidden="true" />
                      <span className={s.pagerText}>
                        <span className={s.pagerLabel}>{t("Previous")}</span>
                        <span className={s.pagerTitle}>{label(prev.label)}</span>
                      </span>
                    </Link>
                  )}
                  {next && (
                    <Link href={next.href} className={`${s.pagerLink} ${s.pagerNext}`}>
                      <span className={s.pagerText}>
                        <span className={s.pagerLabel}>{t("Next")}</span>
                        <span className={s.pagerTitle}>{label(next.label)}</span>
                      </span>
                      <ChevronRight size={18} strokeWidth={1.9} aria-hidden="true" />
                    </Link>
                  )}
                </nav>
              )}

              <div className={s.siteFoot}>
                {t("© 2026 {name}, trading as {tradingName}. Ledger Chat is in early access. {notice}, {terms} and {privacy}.", {
                  name: LEGAL_ENTITY.name,
                  tradingName: LEGAL_ENTITY.tradingName,
                  notice: (
                    <Link key="n" href="/docs/legal-notice" className={s.link}>
                      {t("Legal notice")}
                    </Link>
                  ),
                  terms: (
                    <Link key="t" href="/docs/terms" className={s.link}>
                      {t("Terms")}
                    </Link>
                  ),
                  privacy: (
                    <Link key="p" href="/docs/privacy" className={s.link}>
                      {t("Privacy")}
                    </Link>
                  ),
                })}
              </div>
            </footer>
          </article>
        </main>

        <Toc items={toc} />
      </div>
      <div className={`${site.site} ${s.siteFooter}`}>
        <SiteFooter />
      </div>
    </div>
  );
}
