/**
 * lib/docs/whats-new.ts — design 048, What's new inside the app (22 Dec 2026, ficha
 * docs/plan/fichas/048-novedades.md).
 *
 * The newest releases of the public changelog (RELEASES in lib/docs/pages/changelog.ts, the same
 * list /docs/changelog publishes), shaped for Settings › About › What's new. Pure: the panel
 * (components/chat/settings/WhatsNewPanel.tsx) loads it on demand, and the route
 * (app/api/docs/whats-new) runs it with the documentation dictionary of a language.
 *
 * English is RELEASES as written, with no request. Another language uses the dictionaries in
 * lib/i18n/docs/<locale>.json, which already hold each release title and each "**Kind.** text"
 * line of /docs/changelog (test/unit/i18n/docs-coverage.test.ts requires them). Those
 * dictionaries are read on the server only, hence the route.
 */
import { KIND_LABEL, RELEASES, type ChangeKind, type Release } from './pages/changelog';

/** How many releases the screen shows; the rest is one tap away on /docs/changelog. */
export const WHATS_NEW_RELEASES = 3;
export const WHATS_NEW_CHANGELOG_HREF = '/docs/changelog';

export interface WhatsNewChange { kind: ChangeKind; label: string; text: string }
export interface WhatsNewRelease { id: string; title: string; note?: string; changes: WhatsNewChange[] }

type Tr = (text: string) => string;
const same: Tr = (s) => s;

/** The line /docs/changelog shows for one change, as releaseBlocks writes it: the dictionary key. */
export function changeLine(kind: ChangeKind, text: string): string {
  return `**${KIND_LABEL[kind]}.** ${text}`;
}

// "**Nuevo.** texto", "**新增。** 文本": the bold kind word, its full stop (either form), the text.
const LINE = /^\*\*([^*]+?)[.。]?\*\*\s*([\s\S]*)$/;

/** A (translated) changelog line back into its kind word and its text. */
export function splitChangeLine(line: string, kind: ChangeKind): { label: string; text: string } {
  const m = LINE.exec(line.trim());
  if (!m || !m[1].trim()) return { label: KIND_LABEL[kind], text: line.trim() };
  return { label: m[1].trim(), text: m[2].trim() };
}

/** The newest releases, translated with `tr` (none: English). Releases with no change are left out. */
export function whatsNew(tr: Tr = same, releases: readonly Release[] = RELEASES, count = WHATS_NEW_RELEASES): WhatsNewRelease[] {
  return releases
    .filter((r) => r.changes.length > 0)
    .slice(0, Math.max(0, count))
    .map((r) => ({
      id: r.id,
      title: tr(r.title),
      ...(r.note ? { note: tr(r.note) } : {}),
      changes: r.changes.map((c) => ({ kind: c.kind, ...splitChangeLine(tr(changeLine(c.kind, c.text)), c.kind) })),
    }));
}

export { safeHref, segments, type Segment } from './inline-links';

const KINDS = new Set<string>(Object.keys(KIND_LABEL));
const MAX_TEXT = 2000;
const str = (v: unknown, max = MAX_TEXT): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

/** What the route sent, checked field by field; null when anything is off (the panel then shows English). */
export function parseWhatsNew(json: unknown): WhatsNewRelease[] | null {
  const list = (json as { releases?: unknown } | null)?.releases;
  if (!Array.isArray(list) || list.length > 20) return null;
  const out: WhatsNewRelease[] = [];
  for (const r of list) {
    const o = r as Record<string, unknown>;
    if (!str(o?.id, 64) || !str(o.title, 200) || !Array.isArray(o.changes) || o.changes.length > 50) return null;
    if (o.note !== undefined && !str(o.note)) return null;
    const changes: WhatsNewChange[] = [];
    for (const c of o.changes as unknown[]) {
      const x = c as Record<string, unknown>;
      if (!x || typeof x.kind !== 'string' || !KINDS.has(x.kind) || !str(x.label, 40) || !str(x.text)) return null;
      changes.push({ kind: x.kind as ChangeKind, label: x.label, text: x.text });
    }
    out.push({ id: o.id, title: o.title, ...(typeof o.note === 'string' ? { note: o.note } : {}), changes });
  }
  return out;
}
