/**
 * lib/docs/registry.ts
 *
 * The table of contents for the documentation site: every page, the group it
 * belongs to, and the order in which the sidebar and the previous and next
 * links show them.
 *
 * Adding a page: write it in lib/docs/pages, add it to a group below, and
 * if it lives under /docs it is routed automatically by app/docs/[slug].
 */

import type { Block, DocPage, NavGroup } from "./types";
import { overview, quickstart, identity, pin } from "./pages/getting-started";
import { messaging, routing, communities, calls, payments, devices } from "./pages/ledger-chat";
import { architecture, cryptography, ecosystem, zeroKnowledge, whitepaper } from "./pages/protocol";
import { zkHistory } from "./pages/zk-history";
import { zkpassportPage } from "./pages/zkpassport";
import { diagramsSystem, diagramsMessaging, diagramsPayments, diagramsSecurity } from "./pages/diagrams";
import { securityModel, dataInventory, audits, bugBounty } from "./pages/security";
import { postQuantum } from "./pages/post-quantum";
import { bn254 } from "./pages/bn254";
import { developers } from "./pages/developers";
import { about, blog, contact, status, BLOG_POSTS } from "./pages/company";
import { brand } from "./pages/brand";
import { guide } from "./pages/guide";
import { changelog } from "./pages/changelog";
import { legalNotice, terms, privacy, cookies, contentPolicy, disclaimer } from "./pages/legal";
import { communityGuidelines } from "./pages/community-guidelines";

export const NAV: NavGroup[] = [
  { title: "Getting started", pages: [overview, quickstart, identity, pin] },
  { title: "Ledger Chat", pages: [guide, messaging, routing, communities, calls, payments, devices] },
  { title: "Protocol", pages: [architecture, ecosystem, cryptography, zeroKnowledge, zkpassportPage, zkHistory, whitepaper] },
  { title: "Diagrams", pages: [diagramsSystem, diagramsMessaging, diagramsPayments, diagramsSecurity] },
  { title: "Security", pages: [securityModel, dataInventory, postQuantum, bn254, audits, bugBounty] },
  { title: "Developers", pages: [developers] },
  { title: "Company", pages: [about, brand, blog, changelog, status, contact] },
  { title: "Legal", pages: [legalNotice, terms, privacy, communityGuidelines, cookies, contentPolicy, disclaimer] },
];

const ALL: { page: DocPage; group: string }[] = [
  ...NAV.flatMap((g) => g.pages.map((page) => ({ page, group: g.title }))),
  // Blog posts: routed under /docs, listed from the blog page rather than the sidebar.
  ...BLOG_POSTS.map((p) => ({ page: p.page, group: "Blog" })),
];

/** Pages served by app/docs/[slug]. */
export const DOCS_SLUGS = ALL.filter((e) => e.page.href === `/docs/${e.page.slug}`).map((e) => e.page.slug);

/**
 * Slugs that used to exist. Old links keep working: each one redirects to
 * the page that now covers the same ground.
 */
export const LEGACY_SLUGS: Record<string, string> = {
  "app-hub": "/docs/overview",
  transparency: "/docs/security-model",
  "aml-kyc": "/docs/terms",
  // Quantum Dots (QD) was a token design that never launched and is no
  // longer part of Humanity Ledger. Old links land on the overview.
  "quantum-dots": "/docs/overview",
  "qd-token": "/docs/overview",
  "legal": "/docs/legal-notice",
  "aviso-legal": "/docs/legal-notice",
  dmca: "/docs/content-policy",
  copyright: "/docs/content-policy",
};

export function findByHref(href: string) {
  return ALL.find((e) => e.page.href === href) ?? null;
}

export function findDocBySlug(slug: string) {
  return ALL.find((e) => e.page.slug === slug && e.page.href === `/docs/${slug}`) ?? null;
}

export function neighbours(href: string) {
  const i = ALL.findIndex((e) => e.page.href === href);
  if (i < 0) return { prev: null, next: null };
  return {
    prev: i > 0 ? ALL[i - 1].page : null,
    next: i < ALL.length - 1 ? ALL[i + 1].page : null,
  };
}

/** Same rule the renderer uses, so the table of contents and the anchors agree. */
export function headingId(text: string, explicit?: string) {
  if (explicit) return explicit;
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 64);
}

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export function tocFor(blocks: Block[]): TocItem[] {
  return blocks.flatMap((b): TocItem[] => {
    if (b.t === "h2") return [{ id: headingId(b.text, b.id), text: b.text, level: 2 }];
    if (b.t === "h3") return [{ id: headingId(b.text, b.id), text: b.text, level: 3 }];
    return [];
  });
}

/** Removes the inline markup so search matches what the reader sees. */
export function plain(text: string) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

export function blockText(b: Block): string {
  switch (b.t) {
    case "p":
    case "hint":
      return plain(("title" in b && b.title ? b.title + ". " : "") + b.text);
    case "ul":
    case "ol":
      return b.items.map(plain).join(" ");
    case "steps":
      return b.items.map((i) => `${i.title}. ${plain(i.text)}`).join(" ");
    case "table":
      return [b.head.join(" "), ...b.rows.map((r) => r.map(plain).join(" "))].join(" ");
    case "defs":
      return b.items.map((i) => `${i.term}. ${plain(i.text)}`).join(" ");
    case "cards":
      return b.items.map((i) => `${i.title}. ${i.text}`).join(" ");
    case "status":
      return b.items.map((i) => `${i.label}. ${plain(i.text)}`).join(" ");
    case "code":
      return b.code;
    case "figure":
      return b.caption;
    case "diagram":
      return [b.title, b.caption].filter(Boolean).join(". ");
    case "person":
      return `${b.name}. ${b.role}`;
    case "gallery":
      return b.items.map((i) => `${i.caption}.`).join(" ");
    default:
      return "";
  }
}

export interface SearchEntry {
  href: string;
  page: string;
  group: string;
  section?: string;
  summary: string;
  keywords: string;
  text: string;
}

/**
 * One entry per page and one per section, so a result can take the reader
 * straight to the heading that answers the question.
 */
/** `view` shows each page as a reader in another language sees it (lib/docs/i18n.ts translatePage). */
export function buildSearchIndex(extra: { page: DocPage; group: string }[] = [], view: (p: DocPage) => DocPage = (p) => p, label: (s: string) => string = (s) => s): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const { page: source, group: sourceGroup } of [...ALL, ...extra]) {
    const page = view(source);
    const group = label(sourceGroup);
    const title = page.title ?? page.label;
    let section: { id: string; text: string } | null = null;
    let buffer: string[] = [];
    const lead: string[] = [];
    const sections: SearchEntry[] = [];

    const flush = () => {
      if (!section) return;
      sections.push({
        href: `${page.href}#${section.id}`,
        page: title,
        group,
        section: section.text,
        summary: "",
        keywords: "",
        text: buffer.join(" "),
      });
    };

    for (const b of page.blocks) {
      if (b.t === "h2" || b.t === "h3") {
        flush();
        section = { id: headingId(b.text, b.id), text: b.text };
        buffer = [];
        continue;
      }
      (section ? buffer : lead).push(blockText(b));
    }
    flush();

    out.push(
      {
        href: page.href,
        page: title,
        group,
        summary: page.summary,
        keywords: (page.keywords ?? []).join(" "),
        text: lead.join(" "),
      },
      ...sections,
    );
  }
  return out;
}
