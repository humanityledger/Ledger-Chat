'use client';

/**
 * components/chat/profile/ProfileShare.tsx — profile, username and the personal QR code, laid
 * out like Signal's Settings → Profile and Share screens, in the Ledger Chat design.
 *
 *   ProfileHeaderCard   the card at the top of Settings: photo, name, @username, QR button
 *   ProfilePanel        Settings → Profile: name, username (copy, change, delete), QR code or link
 *   UsernameEditor      choose or change the username; a name someone else holds cannot be saved
 *   ProfileSharePanel   the QR code as a credential card: Share, Copy link, Save image, Color, the link, Reset
 *   WalletAddressPanel  the wallet address as the same card
 *
 * Usernames and links: lib/chat/usernames.ts, /api/chat/username. The QR code encodes the
 * profile link (a random token), never the wallet address or the username.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { textFace } from '@/lib/ui/canvasFont';
import { toast } from 'sonner';
import { loadQrLogo } from './BrandedQr';
import { HumanIdCard } from './HumanIdCard';
import { drawBrandedQr } from '@/lib/chat/brandedQr';
import { AlertCircle, AtSign, Check, ChevronRight, Copy, Download, Info, Link2, LoaderCircle, MoreHorizontal, Palette, Pencil, QrCode, RotateCcw, Search, Share2, Trash2, User } from 'lucide-react';
import { PeerAvatar } from '@/components/chat/ui/kit';
import { QR_COLORS, USERNAME_MAX, USERNAME_MIN, USERNAME_PROBLEM_TEXT, canonicalUsername, qrColor, usernameProblem, type QrColorId } from '@/lib/chat/usernames';
import { UsernameError, useUsername, usernameAvailable } from '@/lib/chat/useUsername';
import { t as tr, useT } from '@/lib/i18n/client';
import { copyText } from '@/lib/ui/copyText';
import { VerifiedName } from '@/components/personhood/GoldTick';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';

const INK = '#141900';
const INK_2 = '#626554';
const INK_3 = '#626554';
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900]';

async function copy(text: string, what: string) {
  // Works on iOS Safari and in-app wallet browsers too (lib/ui/copyText.ts).
  if (await copyText(text)) toast.success(tr("{what} copied", { what: tr(what) }));
  else toast.error(tr("Could not copy. Select the text and copy it instead."));
}

const shortAddr = (a: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');

// ─── Settings header card ───────────────────────────────────────────────────

export function ProfileHeaderCard({ address, name, photo, onOpenProfile, onOpenShare }: {
  address: string;
  name: string;
  photo?: string | null;
  onOpenProfile: () => void;
  onOpenShare: () => void;
}) {
  const tr = useT();
  const { username, loaded } = useUsername(!!address);
  return (
    // Design 199: the person at the top of Settings, a plain card (ld-card): photo, verified name with
    // the gold tick, @username; the QR code stays one tap away on the right.
    <div className="ld-card flex items-center gap-2 pl-4 pr-2 py-3">
      <button type="button" onClick={onOpenProfile} className={`flex-1 min-w-0 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-left rounded-xl ${FOCUS}`}>
        <PeerAvatar address={address} name={name} photo={photo} size={56} />
        <span className="min-w-0 flex-1 basis-24">
          <VerifiedName address={address} fallback={name} tickSize={17} className="ld-title" />
          <span className="block ld-meta [overflow-wrap:anywhere]">
            {!loaded ? ' ' : username ? `@${username}` : tr("Choose a username")}
          </span>
          <span className="block ld-small tabular-nums">{shortAddr(address)}</span>
        </span>
        <span className="sr-only">{tr("Open your profile")}</span>
      </button>
      <button
        type="button"
        onClick={onOpenShare}
        aria-label={tr("Your QR code and link")}
        className={`ld-icon-btn shrink-0 hover:bg-[var(--ld-subtle)] ${FOCUS}`}
      >
        <QrCode size={20} strokeWidth={1.9} style={{ color: 'var(--ld-ink)' }} aria-hidden="true" />
      </button>
    </div>
  );
}

// ─── Profile panel ──────────────────────────────────────────────────────────

function Group({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div>
      <div className="ld-card">{children}</div>
      {footer && <p className="text-[12.5px] leading-relaxed px-1.5 mt-2" style={{ color: INK_3 }}>{footer}</p>}
    </div>
  );
}

function Row({ icon, children, onClick, trailing, label }: { icon: React.ReactNode; children: React.ReactNode; onClick?: () => void; trailing?: React.ReactNode; label?: string }) {
  const body = (
    <>
      <span className="w-6 grid place-items-center shrink-0" aria-hidden="true">{icon}</span>
      <span className="flex-1 min-w-0 text-[15px] truncate" style={{ color: INK }}>{children}</span>
      {trailing}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label} className={`w-full min-h-[52px] flex items-center gap-3.5 px-4 text-left hover:bg-[#f9f3ea] border-t border-[#f2ede4] first:border-t-0 ${FOCUS}`}>
      {body}
    </button>
  ) : (
    <div className="w-full min-h-[52px] flex items-center gap-3.5 px-4 border-t border-[#f2ede4] first:border-t-0">{body}</div>
  );
}

export function ProfilePanel({ address, name, photo, onEditName, onEditUsername, onOpenShare, header, children }: {
  address: string;
  name: string;
  photo?: string | null;
  onEditName?: () => void;
  onEditUsername: () => void;
  onOpenShare: () => void;
  /** Replaces the read-only avatar at the top (Settings passes its editable profile card). */
  header?: React.ReactNode;
  /** More groups after the username, in the same page (devices, visibility, data, session). */
  children?: React.ReactNode;
}) {
  const tr = useT();
  const u = useUsername(!!address);
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);

  return (
    <div className="space-y-5">
      {header ?? (
        <div className="flex flex-col items-center pt-2">
          <PeerAvatar address={address} name={name} photo={photo} size={88} />
          {onEditName && (
            <button type="button" onClick={onEditName} className={`icon-btn mt-3 h-8 px-3.5 rounded-full bg-[#f2ede4] hover:bg-[#e8e8e6] text-[13px] font-semibold ${FOCUS}`} style={{ color: INK }}>
              {tr("Edit name and photo")}
            </button>
          )}
        </div>
      )}

      {header ? (
        // The editable card already shows the name and the address: only the note stays.
        <p className="text-[12.5px] leading-relaxed px-1.5 -mt-2" style={{ color: INK_3 }}>
          {tr("Your name and photo are visible to the people you message, your contacts and your groups.")}
        </p>
      ) : (
        <Group footer={tr("Your name and photo are visible to the people you message, your contacts and your groups.")}>
          <Row icon={<User size={18} strokeWidth={1.8} style={{ color: INK }} />} onClick={onEditName} label={onEditName ? tr("Edit your name") : undefined}>
            {name}
          </Row>
          <Row icon={<span className="text-[12px] font-semibold" style={{ color: INK_3 }}>0x</span>} trailing={<button type="button" onClick={() => copy(address, 'Wallet address')} aria-label={tr("Copy wallet address")} className={`icon-btn w-9 h-9 grid place-items-center rounded-full hover:bg-[#f2ede4] ${FOCUS}`}><Copy size={15} strokeWidth={1.8} style={{ color: INK_2 }} /></button>}>
            <span className="tabular-nums">{shortAddr(address)}</span>
          </Row>
        </Group>
      )}

      <Group footer={tr("Your username, QR code and link are not shown on your profile. Share them only with people you trust: anyone who has one can start a chat with you.")}>
        {!u.loaded ? (
          <Row icon={<LoaderCircle size={17} className="animate-spin motion-reduce:animate-none" style={{ color: INK_3 }} />}>
            <span style={{ color: INK_3 }}>{tr("Loading")}</span>
          </Row>
        ) : u.error && !u.username ? (
          <Row icon={<AtSign size={18} strokeWidth={1.8} style={{ color: INK }} />} trailing={<RetryButton onRetry={u.reload} />}>
            <span className="text-[14px] leading-snug" style={{ color: '#C0362C' }} role="alert">{u.error}</span>
          </Row>
        ) : u.username ? (
          <div className="relative" ref={menuRef}>
            {confirmDelete ? (
              <div className="px-4 py-3 flex items-center gap-3" role="group" aria-label={tr("Delete your username?")}>
                <span className="flex-1 text-[14px] leading-snug" style={{ color: INK }}>{tr("Delete {0}? Your link and QR code stop working, and someone else can take the name.", { 0: <span className="font-semibold">@{u.username}</span> })}</span>
                <button type="button" onClick={() => setConfirmDelete(false)} className={`icon-btn h-9 px-3 rounded-full text-[14px] font-semibold hover:bg-[#f2ede4] ${FOCUS}`} style={{ color: INK }}>{tr("Cancel")}</button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await u.remove();
                      toast.success(tr("Username deleted"));
                    } catch (e) {
                      toast.error(tr((e as Error).message));
                    } finally {
                      setBusy(false);
                      setConfirmDelete(false);
                    }
                  }}
                  className={`icon-btn h-9 px-3 rounded-full text-[14px] font-semibold text-white bg-[#c0362c] hover:bg-[#a82e25] disabled:opacity-40 ${FOCUS}`}
                >
                  {tr("Delete")}
                </button>
              </div>
            ) : (
              <Row
                icon={<AtSign size={18} strokeWidth={1.8} style={{ color: INK }} />}
                trailing={
                  <span className="flex items-center gap-1 shrink-0">
                    {/* Changing the username is one tap, in plain sight (18 November 2026: it was
                        only inside the ⋯ menu and people could not find it). */}
                    <button type="button" onClick={onEditUsername} className={`icon-btn h-9 px-3.5 rounded-full bg-[#f2ede4] hover:bg-[#e8e8e6] text-[13.5px] font-semibold ${FOCUS}`} style={{ color: INK }} data-testid="change-username">
                      {tr("Change")}
                    </button>
                    <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label={tr("Username options")} className={`icon-btn w-9 h-9 grid place-items-center rounded-full hover:bg-[#f2ede4] ${FOCUS}`}>
                      <MoreHorizontal size={18} strokeWidth={1.9} style={{ color: INK }} />
                    </button>
                  </span>
                }
              >
                @{u.username}
              </Row>
            )}
            {menu && (
              <div role="menu" aria-label={tr("Username options")} className="absolute right-3 top-[46px] z-20 w-[220px] lg-card rounded-2xl shadow-[0_16px_48px_-8px_rgba(20,25,0,0.28)] p-1.5">
                <MenuItem icon={<Copy size={16} strokeWidth={1.8} />} onClick={() => { setMenu(false); void copy(`@${u.username}`, 'Username'); }}>{tr("Copy username")}</MenuItem>
                <MenuItem icon={<Pencil size={16} strokeWidth={1.8} />} onClick={() => { setMenu(false); onEditUsername(); }}>{tr("Change username")}</MenuItem>
                <MenuItem icon={<Trash2 size={16} strokeWidth={1.8} />} danger onClick={() => { setMenu(false); setConfirmDelete(true); }}>{tr("Delete username")}</MenuItem>
              </div>
            )}
          </div>
        ) : (
          <Row icon={<AtSign size={18} strokeWidth={1.8} style={{ color: INK }} />} onClick={onEditUsername} trailing={<ChevronRight size={18} strokeWidth={2} style={{ color: 'var(--ld-text-3)' }} />}>
            {tr("Choose a username")}
          </Row>
        )}
        <Row icon={<QrCode size={18} strokeWidth={1.8} style={{ color: INK }} />} onClick={onOpenShare} trailing={<ChevronRight size={18} strokeWidth={2} style={{ color: 'var(--ld-text-3)' }} />}>
          {tr("QR code or link")}
        </Row>
      </Group>
      {children}
    </div>
  );
}

function RetryButton({ onRetry }: { onRetry: () => Promise<void> | void }) {
  const tr = useT();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onRetry();
        } finally {
          setBusy(false);
        }
      }}
      className={`icon-btn h-9 px-3.5 rounded-full bg-[#f2ede4] hover:bg-[#e8e8e6] text-[13.5px] font-semibold shrink-0 disabled:opacity-50 ${FOCUS}`}
      style={{ color: INK }}
    >
      {busy ? tr("Trying…") : tr("Try again")}
    </button>
  );
}

function MenuItem({ icon, children, onClick, danger }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 h-10 rounded-xl text-[14.5px] text-left ${danger ? 'text-[#c0362c] hover:bg-[#fdeeec]' : 'text-[#141900] hover:bg-[#f2ede4]'} ${FOCUS}`}
    >
      {icon}
      {children}
    </button>
  );
}

// ─── Username editor ────────────────────────────────────────────────────────

export function UsernameEditor({ onDone }: { onDone: () => void }) {
  const tr = useT();
  const u = useUsername(true);
  const inputId = useId();
  const [value, setValue] = useState(u.username ?? '');
  const [touched, setTouched] = useState(false);
  const [availability, setAvailability] = useState<'idle' | 'checking' | 'free' | 'taken' | 'unknown'>('idle');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (u.loaded && !touched && u.username) setValue(u.username);
  }, [u.loaded, u.username, touched]);

  const canonical = canonicalUsername(value);
  const problem = usernameProblem(value);
  const unchanged = !!u.username && canonical === u.username;

  useEffect(() => {
    setServerError(null);
    if (problem || unchanged) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    let live = true;
    const t = setTimeout(async () => {
      const free = await usernameAvailable(canonical, u.username);
      if (live) setAvailability(free === null ? 'unknown' : free ? 'free' : 'taken');
    }, 450);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [canonical, problem, unchanged, u.username]);

  const save = async () => {
    setTouched(true);
    if (problem || unchanged) return;
    setBusy(true);
    try {
      await u.save(canonical);
      toast.success(tr("Your username is @{canonical}", { canonical }));
      onDone();
    } catch (e) {
      const err = e as UsernameError;
      setServerError(tr(err.message));
      if (err.problem === 'taken') {
        setAvailability('taken');
        setSuggestions(err.suggestions);
      }
    } finally {
      setBusy(false);
    }
  };

  // Each line is translated where it is made: "@name is taken" carries the name, so it cannot be
  // looked up afterwards as a fixed key (it used to stay in English).
  const status: { tone: 'danger' | 'ok' | 'muted'; text: string } | null =
    touched && problem
      ? { tone: 'danger', text: tr(USERNAME_PROBLEM_TEXT[problem]) }
      : serverError
        ? { tone: 'danger', text: serverError }
        : availability === 'taken'
          ? { tone: 'danger', text: tr("@{name} is taken. Usernames are unique: choose another one.", { name: canonical }) }
          : availability === 'free'
            ? { tone: 'ok', text: tr("@{name} is available.", { name: canonical }) }
            : availability === 'checking'
              ? { tone: 'muted', text: tr("Checking…") }
              : availability === 'unknown'
                ? { tone: 'muted', text: tr("Could not check right now. Saving will tell you.") }
                : null;
  const StatusIcon = status?.tone === 'danger' ? AlertCircle : status?.tone === 'ok' ? Check : availability === 'checking' ? Search : Info;

  // Design 201 (14 Dec 2026): the name in an ld card with its state as an icon and a word, the rules,
  // what changing it does, then Save. The board shows the name inside the profile link and says the
  // old link no longer works; in the code the link carries a random token, not the name, so changing
  // the name keeps the link and the QR code (app/api/chat/username PUT updates only the name).
  return (
    <div className="flex flex-col gap-3" data-testid="username-editor">
      <div className="ld-card ld-card--pad">
        <label htmlFor={inputId} className="ld-label block !mb-2">{tr("Username")}</label>
        <div
          className="flex items-center h-12 px-3 rounded-[10px] border bg-[var(--ld-surface)]"
          style={{ borderColor: status?.tone === 'danger' ? 'var(--ld-danger)' : status?.tone === 'ok' ? 'var(--ld-ok)' : 'var(--ld-control-line)' }}
        >
          <span className="ld-body !mr-0.5" style={{ fontWeight: 600, color: 'var(--ld-text-3)' }} aria-hidden="true">@</span>
          <input
            id={inputId}
            value={value}
            onChange={(e) => {
              setValue(e.target.value.replace(/\s/g, '').slice(0, USERNAME_MAX + 1));
              setSuggestions([]);
            }}
            onBlur={() => setTouched(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void save();
            }}
            placeholder={tr("name")}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={USERNAME_MAX + 1}
            aria-describedby={`${inputId}-status ${inputId}-help`}
            aria-invalid={status?.tone === 'danger' || undefined}
            className="flex-1 min-w-0 bg-transparent text-[17px] font-medium focus:outline-none"
            style={{ color: 'var(--ld-ink)' }}
          />
        </div>
        <p id={`${inputId}-status`} role="status" aria-live="polite" className="min-h-[20px] mt-2">
          {status && (
            <span className={`ld-status ld-status--${status.tone}`} style={{ alignItems: 'flex-start' }}>
              <StatusIcon size={16} strokeWidth={2.2} aria-hidden="true" style={{ flex: 'none', marginTop: 1 }} />
              <span>{status.text}</span>
            </span>
          )}
        </p>
        {suggestions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2" aria-label={tr("Free usernames")}>
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => { setValue(s); setSuggestions([]); setTouched(true); }} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ minHeight: 44 }}>
                @{s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span>
        <ul id={`${inputId}-help`} className="m-0 p-0 list-none flex flex-col gap-1">
          <li>{tr("From {min} to {max} characters.", { min: USERNAME_MIN, max: USERNAME_MAX })}</li>
          <li>{tr("Letters a to z, numbers and \"_\", starting with a letter. You can end it with a dot and numbers, like name.01.")}</li>
          <li>{tr("Unique in the world: nobody else can save the same username.")}</li>
          <li>{tr("People find you by your exact username. Nobody can search for it by its first letters.")}</li>
        </ul>
      </div>

      {u.username && (
        <div className="ld-note">
          <span style={{ flex: 'none', marginTop: 2 }}><Link2 size={16} aria-hidden="true" /></span>
          <span>{tr("If you change it, your link and QR code keep working: they do not carry your username. @{name} becomes free for someone else. Your chats do not change.", { name: u.username })}</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => void save()}
        disabled={busy || !!problem || unchanged || availability === 'taken' || availability === 'checking'}
        className="ld-btn ld-btn--primary"
      >
        {busy ? tr("Saving…") : tr("Save")}
      </button>
      <button type="button" onClick={onDone} disabled={busy} className="ld-btn ld-btn--text w-full">
        {tr("Cancel")}
      </button>
    </div>
  );
}

// ─── Share: QR code and link ────────────────────────────────────────────────

const colorKey = (a: string) => `hl.qr.color.${a.toLowerCase()}`;

/** Keeps the start and the end of a long link on one line: ledgerchat.org/u#PlSLqZ…lXnKeQ */
function middleTruncate(link: string): string {
  const bare = link.replace(/^https?:\/\//, '');
  const cut = bare.indexOf('#');
  const token = cut < 0 ? '' : bare.slice(cut + 1);
  if (token.length <= 12) return bare;
  return `${bare.slice(0, cut + 1)}${token.slice(0, 6)}…${token.slice(-6)}`;
}

/** The card as a PNG, drawn on a canvas in the same corporate layout as on screen. */
async function qrCardPng(link: string, handle: string, colorId: QrColorId): Promise<Blob> {
  const logo = await loadQrLogo();
  const c = qrColor(colorId);
  const W = 1080, H = 1400, side = 72, qrBox = W - side * 2 - 48;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const round = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  const font = (weight: number, px: number) => `${weight} ${px}px ${textFace()}`;
  // Surface and hairline.
  ctx.fillStyle = '#FFF9F2';
  round(0, 0, W, H, 72);
  ctx.fill();
  ctx.save();
  round(0, 0, W, H, 72);
  ctx.clip();
  ctx.fillStyle = c.card;
  ctx.fillRect(0, 0, W, 18);
  ctx.restore();
  ctx.strokeStyle = '#E8E8E6';
  ctx.lineWidth = 3;
  round(1.5, 1.5, W - 3, H - 3, 71);
  ctx.stroke();
  // Header: brand on the left, what the code is on the right.
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.font = font(600, 40);
  ctx.textAlign = 'left';
  ctx.fillText('Ledger Chat', side, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK_2;
  ctx.font = font(600, 30);
  ctx.fillText(tr('Personal code').toUpperCase(), W - side, 104);
  // The code in its frame.
  const qy = 168;
  ctx.strokeStyle = '#F2EDE4';
  ctx.lineWidth = 3;
  round(side, qy, W - side * 2, qrBox + 48, 44);
  ctx.stroke();
  drawBrandedQr(ctx, link, side + 24, qy + 24, qrBox, logo, 28);
  // Identity and footer.
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = font(650, 60);
  ctx.fillText(`@${handle}`, W / 2, qy + qrBox + 48 + 92);
  ctx.strokeStyle = '#F2EDE4';
  ctx.beginPath();
  ctx.moveTo(0, H - 120);
  ctx.lineTo(W, H - 120);
  ctx.stroke();
  ctx.font = font(600, 32);
  ctx.fillStyle = INK_2;
  ctx.textAlign = 'left';
  ctx.fillText('ledgerchat.org', side, H - 60);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK_3;
  ctx.font = font(500, 32);
  ctx.fillText(tr('Scan to start a chat'), W - side, H - 60);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}

/**
 * One action row in the ld card under the QR card (boards 185 and 192): an icon and a word, 56 px
 * high, nothing only on hover. A plain button so it can be disabled while the image is drawn.
 */
function ShareRow({ icon, label, onClick, disabled, expanded, trailing }: { icon: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; expanded?: boolean; trailing?: React.ReactNode }) {
  return (
    <button type="button" className="ld-row disabled:opacity-50" onClick={onClick} disabled={disabled} aria-expanded={expanded}>
      <span className="ld-row__icon" aria-hidden="true">{icon}</span>
      <span className="ld-row__text ld-body" style={{ fontWeight: 500 }}>{label}</span>
      {trailing}
    </button>
  );
}

export function ProfileSharePanel({ address, onEditUsername }: { address: string; onEditUsername: () => void }) {
  const tr = useT();
  const u = useUsername(!!address);
  const [colorId, setColorId] = useState<QrColorId>('ink');
  const [colorOpen, setColorOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem(colorKey(address));
      if (v && QR_COLORS.some((c) => c.id === v)) setColorId(v as QrColorId);
    } catch {
      /* default colour */
    }
  }, [address]);
  const pick = (id: QrColorId) => {
    setColorId(id);
    try {
      localStorage.setItem(colorKey(address), id);
    } catch {
      /* this session only */
    }
  };
  const c = qrColor(colorId);

  // Boards 185 and 192 (14 Dec 2026): the states as ld cards. Loading is a still placeholder
  // (NORMA §5: a skeleton without shimmer), not a pulse.
  if (!u.loaded) {
    return <div className="ld-card h-[460px] w-full max-w-[320px] mx-auto" data-testid="share-loading" aria-busy="true" aria-label={tr("Loading your QR code")} />;
  }
  if (u.error && !u.username) {
    return (
      <div className="ld-card ld-card--pad text-center w-full max-w-[320px] mx-auto" role="alert">
        <p className="flex justify-center">
          <span className="ld-status ld-status--danger"><AlertCircle size={16} aria-hidden="true" />{tr("Your QR code could not load")}</span>
        </p>
        <p className="ld-meta !mt-2">{u.error}</p>
        <div className="mt-4 flex justify-center">
          <RetryButton onRetry={u.reload} />
        </div>
      </div>
    );
  }
  if (!u.username || !u.link) {
    return (
      <div className="ld-card ld-card--pad text-center w-full max-w-[320px] mx-auto">
        <span className="ld-row__icon mx-auto" aria-hidden="true"><QrCode size={20} strokeWidth={1.9} style={{ color: 'var(--ld-ink)' }} /></span>
        <p className="ld-title !mt-3">{tr("Choose a username first")}</p>
        <p className="ld-meta !mt-1">
          {tr("Your QR code and link open a chat with you without showing your wallet address. They need a username.")}
        </p>
        <button type="button" onClick={onEditUsername} className="ld-btn ld-btn--primary mt-4">
          {tr("Choose a username")}
        </button>
      </div>
    );
  }

  const link = u.link;
  const handle = u.username;

  const share = async () => {
    // The system share sheet where there is one (phones); otherwise the link is copied.
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : null;
    if (nav?.share) {
      try {
        await nav.share({ title: 'Ledger Chat', text: `@${handle}`, url: link });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    await copy(link, 'Link');
  };

  const save = async () => {
    setBusy(true);
    try {
      const blob = await qrCardPng(link, handle, colorId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ledger-chat-${handle}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      toast.error(tr("Could not save the image. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      await u.resetLink();
      toast.success(tr("New QR code and link ready"));
    } catch (e) {
      toast.error(tr((e as Error).message));
    } finally {
      setBusy(false);
      setConfirmReset(false);
    }
  };

  return (
    <div className="w-full flex flex-col" data-testid="profile-share">
      {/* The card as a credential (components/chat/profile/HumanIdCard.tsx, protected: unchanged). */}
      <HumanIdCard address={address} link={link} handle={handle} card={c.card} text={c.text} onCopyHandle={() => copy(`@${handle}`, 'Username')} />

      <div className="mt-4 w-full max-w-[320px] mx-auto flex flex-col gap-3">
        <div>
          <p className="ld-label px-1 !mb-1.5">{tr("Your link")}</p>
          <div className="ld-card flex items-center gap-2 pl-4 pr-1 min-h-[52px]">
            <span className="flex-1 min-w-0 truncate ld-meta font-mono" style={{ color: 'var(--ld-ink)' }} title={link}>{middleTruncate(link)}</span>
            <button type="button" onClick={() => void copy(link, 'Link')} aria-label={tr("Copy your link")} className="ld-icon-btn shrink-0">
              <Copy size={16} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="ld-card" data-testid="share-actions">
          <ShareRow icon={<Share2 size={18} strokeWidth={1.9} />} label={tr("Send with another app")} onClick={() => void share()} />
          <ShareRow icon={<Link2 size={18} strokeWidth={1.9} />} label={tr("Copy link")} onClick={() => void copy(link, 'Link')} />
          <ShareRow icon={<Download size={18} strokeWidth={1.9} />} label={tr("Save image")} onClick={() => void save()} disabled={busy} />
          <ShareRow
            icon={<Palette size={18} strokeWidth={1.9} />}
            label={tr("QR code colour")}
            onClick={() => setColorOpen((o) => !o)}
            expanded={colorOpen}
            trailing={<span className="ld-meta shrink-0">{tr(c.name)}</span>}
          />
          {colorOpen && (
            <div role="radiogroup" aria-label={tr("QR code colour")} className="flex justify-between px-4 py-3" style={{ borderTop: '1px solid var(--ld-divider)' }}>
              {QR_COLORS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  role="radio"
                  aria-checked={k.id === colorId}
                  aria-label={tr(k.name)}
                  title={tr(k.name)}
                  onClick={() => pick(k.id)}
                  className="ld-icon-btn"
                >
                  <span
                    className={`w-8 h-8 rounded-full grid place-items-center ring-offset-2 ${k.id === colorId ? 'ring-2 ring-[var(--ld-ink)]' : 'ring-1 ring-black/10'}`}
                    style={{ background: k.card }}
                  >
                    {k.id === colorId && <Check size={14} strokeWidth={2.6} style={{ color: k.text }} aria-hidden="true" />}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="ld-note">
          <Info size={16} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{tr("Share your QR code and link only with people you trust. Anyone who has them sees your username and can start a chat with you.")}</span>
        </div>

        <div className="ld-card">
          <button type="button" className="ld-row" onClick={() => setConfirmReset(true)} disabled={busy}>
            <span className="ld-row__icon" aria-hidden="true"><RotateCcw size={18} strokeWidth={1.9} /></span>
            <span className="ld-row__text">
              <span className="ld-body block" style={{ fontWeight: 500 }}>{tr("Reset QR code and link")}</span>
              <span className="ld-small block">{tr("Codes and links you already shared stop working.")}</span>
            </span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title={tr("Reset your link?")}
        text={tr("Reset your QR code and link? The ones you shared stop working. Your username stays the same.")}
        confirmLabel={tr("Reset")}
        onConfirm={() => void reset()}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}

/** The wallet address as the same card, for people who need the address itself (a wallet app). */
export function WalletAddressPanel({ address }: { address: string }) {
  const tr = useT();
  const [colorId, setColorId] = useState<QrColorId>('ink');
  useEffect(() => {
    try {
      const v = localStorage.getItem(colorKey(address));
      if (v && QR_COLORS.some((c) => c.id === v)) setColorId(v as QrColorId);
    } catch {
      /* default colour */
    }
  }, [address]);
  if (!address) return null;
  return (
    <div className="w-full flex flex-col">
      <HumanIdCard address={address} link={address} handle={shortAddr(address)} card={qrColor(colorId).card} kind="address" onCopyHandle={() => copy(address, 'Wallet address')} />
      <p className="mt-4 w-full max-w-[320px] mx-auto flex gap-2 px-1 text-[12.5px] leading-relaxed" style={{ color: INK_3 }}>
        <Info size={14} strokeWidth={2} className="mt-[3px] shrink-0" aria-hidden="true" />
        <span>{tr("This code shows your wallet address. Your username code does not.")}</span>
      </p>
    </div>
  );
}
