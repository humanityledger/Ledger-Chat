/**
 * lib/account/settings-write.ts — what PATCH/PUT /api/user/settings may change on the User row.
 *
 * A closed list. The rest of the row belongs to other routes with their own checks: the visible name
 * (/api/user/profile, unique), the email address, the tier, the verification marks. A request that
 * names one of those columns does not change it and does not leave a copy of it in extendedSettings.
 */
import { Prisma } from '@prisma/client';

/** One request, and the whole extendedSettings value once merged. */
export const MAX_SETTINGS_BYTES = 128 * 1024;

type Rule = (v: unknown) => boolean;
const text = (max: number): Rule => (v) => typeof v === 'string' && v.length <= max;
const flag: Rule = (v) => typeof v === 'boolean';
const number = (min: number, max: number): Rule => (v) => typeof v === 'number' && v >= min && v <= max;

/** Key sent by the client → its column and what it accepts. */
const WRITABLE: ReadonlyMap<string, { column: string; ok: Rule }> = new Map(Object.entries({
  theme: { column: 'theme', ok: text(32) },
  language: { column: 'language', ok: text(16) },
  currency: { column: 'currency', ok: text(8) },
  timeFormat: { column: 'timeFormat', ok: text(16) },
  dateFormat: { column: 'dateFormat', ok: text(16) },
  addressFormat: { column: 'addressFormat', ok: text(16) },
  density: { column: 'layoutDensity', ok: text(16) },
  defaultTimeframe: { column: 'defaultTimeframe', ok: text(8) },
  displayUnit: { column: 'displayUnit', ok: text(8) },
  showBalances: { column: 'showBalances', ok: flag },
  soundEffects: { column: 'soundEffects', ok: flag },
  hardwareAcceleration: { column: 'hardwareAcceleration', ok: flag },
  customRpcUrl: { column: 'customRpcUrl', ok: (v) => v === null || text(300)(v) },
  testnetMode: { column: 'testnetMode', ok: flag },
  gasPreset: { column: 'gasPreset', ok: text(16) },
  maxSlippage: { column: 'maxSlippage', ok: number(0, 100) },
  mevProtection: { column: 'mevProtection', ok: flag },
  emailAlerts: { column: 'emailAlerts', ok: flag },
  telegramAlerts: { column: 'telegramAlerts', ok: flag },
  audioAlerts: { column: 'soundEffects', ok: flag },
  ledgerAlertThreshold: { column: 'ledgerAlertThreshold', ok: number(0, 1e15) },
  inactivityLockMinutes: { column: 'inactivityLockMinutes', ok: (v) => Number.isInteger(v) && number(0, 525_600)(v) },
  autoDisconnectTimer: { column: 'autoDisconnectTimer', ok: text(16) },
  stealthMode: { column: 'stealthMode', ok: flag },
  requireSignForExports: { column: 'requireSignForExports', ok: flag },
  allowAnalytics: { column: 'allowAnalytics', ok: flag },
  qrLabel: { column: 'qrLabel', ok: text(64) },
  hiddenAssets: { column: 'hiddenAssets', ok: (v) => Array.isArray(v) && v.length <= 500 && v.every(text(100)) },
}));

const USER_COLUMNS: ReadonlySet<string> = new Set(Object.keys(Prisma.UserScalarFieldEnum));

export type SettingsSplit =
  | { ok: true; columns: Record<string, unknown>; extended: Record<string, unknown> }
  | { ok: false; key: string };

/** Splits a request into columns and extendedSettings; `ok: false` names the first bad value. */
export function splitSettings(input: Record<string, unknown>): SettingsSplit {
  const columns: Record<string, unknown> = {};
  const extended: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key === 'syncHash') continue;
    const rule = WRITABLE.get(key);
    if (rule) {
      if (!rule.ok(value)) return { ok: false, key };
      if (!(rule.column in columns)) columns[rule.column] = value;
    } else if (!USER_COLUMNS.has(key)) {
      extended[key] = value;
    }
  }
  return { ok: true, columns, extended };
}

const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v ?? {}), 'utf8');

/** Too large to store. A row that was already over the limit may still shrink. */
export function settingsTooLarge(current: unknown, merged: unknown): boolean {
  const next = bytes(merged);
  return next > MAX_SETTINGS_BYTES && next >= bytes(current);
}
