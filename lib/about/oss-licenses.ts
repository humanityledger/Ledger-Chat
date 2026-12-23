/**
 * Open source licences (design 224, 23 Dec 2026; ficha docs/plan/fichas/224-licencias.md).
 *
 * The list is written in the build by scripts/oss-licenses.mjs from package-lock.json and served as
 * a static file of the same site. Here: its shape checked before anything is drawn, and the search.
 */

export const OSS_LICENSES_PATH = '/oss-licenses.json';
/** More than the app has ever installed (2.292 on 23 Dec 2026): a file past this is not ours. */
export const OSS_LICENSES_MAX = 10_000;
/** npm's limit for a package name; versions and licence fields are shorter. */
export const OSS_FIELD_MAX = 214;
/** Rows drawn at first, and added by each «Show more». */
export const OSS_FIRST_PAGE = 100;
export const OSS_MORE_PAGE = 200;

export interface OssPackage {
  name: string;
  version: string;
  /** The licence the package declares in package-lock.json; null when it declares none. */
  license: string | null;
}

const okText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= OSS_FIELD_MAX;

/** The packages of the file, or null when it is not the shape the build writes. */
export function parseLicenses(json: unknown): OssPackage[] | null {
  if (!json || typeof json !== 'object') return null;
  const list = (json as { packages?: unknown }).packages;
  if (!Array.isArray(list) || list.length > OSS_LICENSES_MAX) return null;
  const out: OssPackage[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length !== 3) return null;
    const [name, version, license] = row;
    if (!okText(name) || !okText(version)) return null;
    if (license !== null && !okText(license)) return null;
    out.push({ name, version, license });
  }
  return out;
}

/** Packages whose name or licence contains the query, any case; an empty query keeps them all. */
export function filterLicenses(list: OssPackage[], query: string): OssPackage[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((p) => p.name.toLowerCase().includes(q) || (p.license ?? '').toLowerCase().includes(q));
}

/** Fetches and checks the list; null when it cannot be loaded or is not the right shape. */
export async function loadLicenses(fetcher: typeof fetch = fetch): Promise<OssPackage[] | null> {
  try {
    const r = await fetcher(OSS_LICENSES_PATH, { credentials: 'omit' });
    return r.ok ? parseLicenses(await r.json()) : null;
  } catch {
    return null;
  }
}
