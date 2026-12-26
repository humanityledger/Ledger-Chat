'use client';
/**
 * Design 135 «Community rules» (26 Dec 2026, wave 96; the operator chose form B of
 * docs/plan/fichas/135-normas-de-la-comunidad.md). Manage › Rules, for every member.
 *
 *   read     «Rules», the community's name, the rules as a list, «Last updated: <date>» and «Got it»,
 *            which only goes back (nothing is sent, nobody is told who read them)
 *   write    the owner and admins: one rule per line and «Save the rules». Saving sends one post to
 *            the main channel and pins it, the way a pin is made today (145), and unpins the old one
 *
 * Where the post lives (lib/communities/rules.ts): in an encrypted community an encrypted group
 * message, so our server does not see the rules; in an open community a post like any other there.
 * A read-only legacy community cannot get rules. Not from the board: «· por Lucía Romero» (the
 * author is the post's, shown by name only where the app already shows names) and rules before
 * joining (form A, not chosen).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import { useT, useLocale } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { LdNote } from '@/components/ledger-ds';
import { isMlsCommunity, mlsGroupOf, postToGroup, readGroupPosts } from '@/lib/communities/mls';
import { isOpenCommunity } from '@/lib/communities/open';
import { effectivePermissions, encodePin, encodeUnpin, mayPinFor, pinnedIds, rankIn, type Rank } from '@/lib/communities/settings';
import { settingsLocked } from '@/lib/moderation/policy';
import { RULES_MAX_CHARS, composeRules, findRules, mayEditRules, rulesLines, sameRules, type CommunityRules, type RulesPostLike } from '@/lib/communities/rules';
import { resolveInboxIdToAddress } from '@/lib/xmtp/client';

type Load = 'loading' | 'ready' | 'error' | 'offline';

export function CommunityRulesView({ community, communityId, base, f, headers, me, rank, xmtpClient, onDone }: {
  community: any;
  communityId: string;
  /** `/api/chat/communities/<id>`. */
  base: string;
  f: typeof fetch;
  headers: Record<string, string>;
  me: string;
  rank: Rank | null;
  xmtpClient?: any;
  /** «Got it»: back to Manage. */
  onDone: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const mls = isMlsCommunity(community);
  const open = isOpenCommunity(community);
  const group = mlsGroupOf(community);
  const supported = (mls && !!group) || open;
  const locked = settingsLocked(community?.moderationStatus);
  const editor = mayEditRules(rank) && supported && !locked;

  const [load, setLoad] = useState<Load>('loading');
  const [rules, setRules] = useState<CommunityRules | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const rankOf = useCallback((a: string) => rankIn(community, a), [community]);

  const refresh = useCallback(async () => {
    if (!supported) { setLoad('ready'); return; }
    try {
      let pinned: RulesPostLike[] = [];
      if (mls) {
        if (!xmtpClient || !group) { setLoad('offline'); return; }
        const msgs = await readGroupPosts(xmtpClient, group);
        const addr = new Map<string, string>();
        const all: RulesPostLike[] = [];
        for (const m of msgs) {
          if (!addr.has(m.senderInboxId)) addr.set(m.senderInboxId, (await resolveInboxIdToAddress(m.senderInboxId, xmtpClient).catch(() => null)) ?? '');
          all.push({ id: m.id, content: m.content, authorAddress: addr.get(m.senderInboxId) || null, createdAt: m.createdAt });
        }
        const p = effectivePermissions(community?.permissions);
        const ids = pinnedIds(all.map((x) => ({ ...x, authorAddress: x.authorAddress ?? undefined, createdAt: Number(x.createdAt) })), (a) => mayPinFor(p, rankIn(community, a)));
        const byId = new Map(all.map((x) => [x.id, x]));
        pinned = ids.map((id) => byId.get(id)).filter(Boolean) as RulesPostLike[];
      } else {
        const res = await f(`${base}/posts?pinned=1`, { headers, credentials: 'include', cache: 'no-store' });
        if (!res.ok) throw new Error('load');
        const d = await res.json().catch(() => ({}));
        pinned = (Array.isArray(d.posts) ? d.posts : [])
          .filter((p: any) => p && p.id && p.pinnedAt)
          .sort((a: any, b: any) => Date.parse(b.pinnedAt) - Date.parse(a.pinnedAt));
      }
      setRules(findRules(pinned, rankOf));
      setLoad('ready');
    } catch {
      setLoad((s) => (s === 'ready' ? 'ready' : 'error'));
    }
  }, [supported, mls, xmtpClient, group, community, f, base, headers, rankOf]);

  useEffect(() => { void refresh(); }, [refresh]);

  const text = draft ?? (rules ? rules.lines.join('\n') : '');
  const tooLong = composeRules(t("Community rules"), rulesLines(text)).length > RULES_MAX_CHARS;

  const pinServer = async (id: string, pin: boolean): Promise<boolean> => {
    const res = await f('/api/chat/communities', { method: 'PATCH', headers, credentials: 'include', body: JSON.stringify({ action: pin ? 'PIN_MESSAGE' : 'UNPIN_MESSAGE', communityId, messageId: id }) });
    const d = await res.json().catch(() => ({}));
    return res.ok && d?.ok === true;
  };

  const save = async () => {
    const lines = rulesLines(text);
    setNote(null);
    // Saving the same rules twice sends nothing.
    if (sameRules(rules, lines)) { setNote({ kind: 'ok', text: t("Saved.") }); setDraft(null); return; }
    if (tooLong) return;
    setBusy(true);
    try {
      let newId: string | null = null;
      if (lines.length > 0) {
        const content = composeRules(t("Community rules"), lines);
        if (mls) {
          if (!xmtpClient || !group) { setNote({ kind: 'error', text: t("Encrypted messaging is not connected on this device yet. Try again in a moment.") }); return; }
          newId = (await postToGroup(xmtpClient, group, content)) ?? null;
          if (!newId) throw new Error('send');
          await postToGroup(xmtpClient, group, encodePin(newId));
        } else {
          const res = await f(`${base}/posts`, { method: 'POST', headers, credentials: 'include', body: JSON.stringify({ content, clientId: `rules-${Date.now().toString(36)}` }) });
          const d = await res.json().catch(() => ({}));
          if (!res.ok || !d?.post?.id) { setNote({ kind: 'error', text: serverWords(d?.error, t("Not saved. The rules are as they were."), t) }); return; }
          newId = String(d.post.id);
          if (!(await pinServer(newId, true))) { setNote({ kind: 'error', text: t("The rules were posted but not pinned. Pin the post from the community, or try again.") }); return; }
        }
      }
      // The old rules stop being the rules: unpinned, not deleted.
      if (rules && rules.id !== newId) {
        if (mls && xmtpClient && group) await postToGroup(xmtpClient, group, encodeUnpin(rules.id)).catch(() => undefined);
        else if (!mls) await pinServer(rules.id, false).catch(() => false);
      }
      setDraft(null);
      setNote({ kind: 'ok', text: lines.length > 0 ? t("Saved. The rules are pinned in the main channel.") : t("Saved. This community has no rules now.") });
      await refresh();
    } catch {
      setNote({ kind: 'error', text: t("Not saved. The rules are as they were.") });
    } finally {
      setBusy(false);
    }
  };

  const date = rules?.updatedAt ? new Date(rules.updatedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : null;

  return (
    <div className="flex flex-col gap-4 min-w-0" data-testid="community-rules">
      {note && (
        <p role={note.kind === 'error' ? 'alert' : 'status'} className="ld-card px-4 py-3 ld-body flex items-start gap-2" style={{ color: 'var(--ld-ink)' }}>
          {note.kind === 'error' ? <AlertTriangle size={18} aria-hidden="true" className="shrink-0 mt-0.5" style={{ color: 'var(--ld-danger)' }} /> : null}
          {note.text}
        </p>
      )}

      <section className="ld-card p-4 flex flex-col gap-3" aria-labelledby="community-rules-title">
        <div>
          <h2 id="community-rules-title" className="ld-title">{t("Rules")}</h2>
          <p className="ld-meta">{community?.name}</p>
        </div>
        {load === 'loading' ? (
          <p className="ld-meta" role="status">{t("Loading…")}</p>
        ) : load === 'offline' ? (
          <p className="ld-meta" role="status">{t("Encrypted messaging is not connected on this device yet. Try again in a moment.")}</p>
        ) : load === 'error' ? (
          <div className="flex flex-col gap-2" role="alert">
            <p className="ld-body">{t("The rules could not be loaded. Check your connection and try again.")}</p>
            <button type="button" className="ld-btn ld-btn--secondary self-start" onClick={() => { setLoad('loading'); void refresh(); }}>{t("Try again")}</button>
          </div>
        ) : rules ? (
          <>
            <ol className="list-decimal pl-5 flex flex-col gap-2 ld-body" style={{ color: 'var(--ld-ink)' }} data-testid="community-rules-list">
              {rules.lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}
            </ol>
            {date && <p className="ld-meta">{t("Last updated: {date}", { date })}</p>}
          </>
        ) : (
          <p className="ld-body" data-testid="community-rules-none">{t("This community has no rules.")}</p>
        )}
        <button type="button" className="ld-btn ld-btn--primary" onClick={onDone}>{t("Got it")}</button>
      </section>

      {!supported && (
        <LdNote>{mls ? t("This community has no encrypted channel yet, so it cannot get rules here.") : t("This community was made before posts were encrypted, so it cannot get rules here.")}</LdNote>
      )}

      {editor && load !== 'loading' && (
        <section className="ld-card p-4 flex flex-col gap-3" aria-labelledby="community-rules-edit" data-testid="community-rules-editor">
          <h2 id="community-rules-edit" className="ld-title">{t("Write the rules")}</h2>
          <label htmlFor="community-rules-text" className="ld-meta">{t("One rule per line. Leave it empty to remove the rules.")}</label>
          <textarea
            id="community-rules-text"
            value={text}
            onChange={(e) => setDraft(e.target.value)}
            rows={6}
            className="w-full rounded-[10px] border px-3 py-2 ld-body bg-[var(--ld-surface)]"
            style={{ borderColor: 'var(--ld-control-line)', color: 'var(--ld-ink)' }}
          />
          {tooLong && <p className="ld-meta" role="alert">{t("The rules are too long for one post.")}</p>}
          <button type="button" className="ld-btn ld-btn--primary" disabled={busy || tooLong || load === 'offline'} onClick={() => void save()}>
            {busy ? t("Saving…") : t("Save the rules")}
          </button>
          <p className="ld-meta flex items-start gap-1.5">
            {mls ? <Lock size={14} aria-hidden="true" className="shrink-0 mt-0.5" /> : null}
            {mls
              ? t("The rules are an encrypted post, pinned in the main channel. Only members read them; our server does not.")
              : t("The rules are a post pinned in the main channel. Like every post in an open community, anyone on Ledger Chat can read it, and so can our server.")}
          </p>
        </section>
      )}
    </div>
  );
}
