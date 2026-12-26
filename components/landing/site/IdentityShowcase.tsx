'use client';
/**
 * Sign-up with ZKPassport, told by scrolling (29 Nov 2026). The left column holds the four steps of a
 * real sign-up (chip, face, proof, card); the right column stays in view and turns the scroll into the
 * story: a document whose chip is read, a face matched, the proof assembling, and then the verified
 * identity card itself (components/personhood/IdentityCard, the card people see in Settings) for an
 * example person, never a real one. Below, what everyone else sees: the verified name with the gold tick.
 *
 * One scroll listener, read once per animation frame, writes a few CSS variables: motion is transform
 * and opacity only, at the display's own refresh rate. With prefers-reduced-motion the card shows at
 * once and nothing moves.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IdentityCard, GoldSeal } from '@/components/personhood/IdentityCard';
import type { LocalIdentity } from '@/lib/personhood/identity-local';
import m from './immersive.module.css';

type Step = { id: string; title: string; text: string };
export interface IdentityStory {
  title: string; lead: string; steps: readonly Step[];
  stage: { chip: string; face: string; proof: string; card: string };
  example: string; level: string; publicLabel: string; publicLine: string;
}

/** An example person. The account is built at run time so no address-like literal sits in the page. */
const EXAMPLE: LocalIdentity = {
  wallet: '0x' + '7a3c'.repeat(10),
  firstname: 'Alex',
  lastname: 'Moreno',
  birthdate: '1996-04-18',
  nationality: 'ESP',
  verifiedAt: '2026-11-28T10:00:00.000Z',
  method: 'zkpassport',
};

const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

/** Deterministic particles for the proof. */
const PARTS = (() => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 64 }, () => { const a = rnd() * Math.PI * 2, r = 90 + rnd() * 120; return { x: Math.cos(a) * r, y: Math.sin(a) * r, d: 0.35 + rnd() * 0.65 }; });
})();

export function IdentityShowcase({ story, ctas }: { story: IdentityStory; ctas: React.ReactNode }) {
  const root = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState(0);
  // The large card on wide screens, the regular one on phones (it is laid out for that width).
  const [wide, setWide] = useState(true);
  // The card writes its date in the browser's language, which the server cannot know: until the page is
  // live it has none. Two different dates made React draw the whole landing again (error 418).
  const [live, setLive] = useState(false);
  useEffect(() => { setLive(true); }, []);
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 901px)');
    if (!mq) return;
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Nothing moves: the story shows its end, the card.
    if (reduced) { el.style.setProperty('--card', '1'); setStep(3); return; }
    let raf = 0, last = -1;
    // Each value moves in its own part of the scroll and rests in the others. A value is written on the picture that uses it, not
    // on the whole story, only when it moved, and a picture that cannot be seen is out: it is neither drawn nor kept as a layer.
    const parts = (['doc', 'face', 'proof', 'card', 'row'] as const).map((k) => el.querySelector<HTMLElement>(`[data-part="${k}"]`));
    const [doc, face, proof, card, row] = parts;
    const written = new Map<HTMLElement, Record<string, string>>();
    const put = (to: HTMLElement | null, name: string, v: number) => {
      if (!to) return;
      const was = written.get(to) ?? {};
      const next = v.toFixed(4);
      if (was[name] !== next) to.style.setProperty(name, next);
      written.set(to, { ...was, [name]: next });
    };
    const seen = (to: HTMLElement | null, on: boolean) => { if (to && to.hasAttribute('data-out') === on) to.toggleAttribute('data-out', !on); };
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // 0 when the section's top reaches the middle of the screen, 1 when its end does.
      const p = clamp((vh * 0.5 - r.top) / Math.max(1, r.height - vh * 0.6));
      if (Math.abs(p - last) < 0.0005) return;
      last = p;
      const v = { chip: seg(p, 0.0, 0.22), chipOut: seg(p, 0.24, 0.32), face: seg(p, 0.28, 0.5), faceOut: seg(p, 0.5, 0.56), proof: seg(p, 0.52, 0.72), card: seg(p, 0.68, 0.84) };
      put(doc, '--chip', v.chip);
      put(doc, '--chipOut', v.chipOut);
      put(face, '--face', v.face);
      put(face, '--faceOut', v.faceOut);
      put(proof, '--proof', v.proof);
      put(proof, '--card', v.card);
      put(card, '--card', v.card);
      put(row, '--card', v.card);
      seen(doc, v.chip > 0 && v.chipOut < 1);
      seen(face, v.face > 0 && v.faceOut < 1);
      seen(proof, v.proof > 0 && v.card < 1);
      seen(card, v.card > 0);
      setStep(p < 0.27 ? 0 : p < 0.52 ? 1 : p < 0.74 ? 2 : 3);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);

  // The four pictures move by the values written above, not by React: the step only changes the words around them. Kept apart,
  // reaching a step no longer draws two hundred elements again in the middle of the scroll.
  const scene = useMemo(() => (
    <>
      {/* 1. The document and its chip */}
      <div className={m.docWrap} data-part="doc" aria-hidden="true">
        <div className={m.doc}>
          <i className={m.docLine} style={{ top: 26 }} /><i className={m.docLine} style={{ top: 40, right: 70 }} />
          <div className={m.chip} />
          <i className={m.docLine} style={{ top: 152 }} /><i className={m.docLine} style={{ top: 168, right: 54 }} /><i className={m.docLine} style={{ top: 184, right: 90 }} />
        </div>
      </div>
      {/* 2. The face */}
      <div className={m.faceWrap} data-part="face" aria-hidden="true">
        <div className={m.face}><i className={m.head} /><i className={m.shoulders} /></div>
        <svg className={m.ticks} viewBox="0 0 300 300">
          {Array.from({ length: 72 }, (_, i) => {
            const a = (i / 72) * Math.PI * 2 - Math.PI / 2;
            return <line key={i} x1={150 + 128 * Math.cos(a)} y1={150 + 128 * Math.sin(a)} x2={150 + 142 * Math.cos(a)} y2={150 + 142 * Math.sin(a)} style={{ ['--k' as string]: i / 72 }} />;
          })}
        </svg>
      </div>
      {/* 3. The proof */}
      <div className={m.proof} data-part="proof" aria-hidden="true">
        {PARTS.map((q, i) => <i key={i} className={m.dot} style={{ ['--x' as string]: `${q.x.toFixed(1)}px`, ['--y' as string]: `${q.y.toFixed(1)}px`, ['--d' as string]: q.d.toFixed(2) }} />)}
        <svg className={m.shield} viewBox="0 0 24 24"><path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" /><path d="M8.3 12.2l2.6 2.6 5-5.2" /></svg>
      </div>
      {/* 4. The card */}
      <div className={m.cardWrap} data-part="card">
        <span className={m.example}>{story.example}</span>
        <IdentityCard identity={live ? EXAMPLE : { ...EXAMPLE, verifiedAt: '' }} wallet={EXAMPLE.wallet} large={wide} />
      </div>
    </>
  ), [live, wide, story.example]);

  const label = [story.stage.chip, story.stage.face, story.stage.proof, story.stage.card][step];

  return (
    <div ref={root} className={m.show} data-step={step}>
      <div className={m.steps}>
        <p className={m.storyLead}>{story.lead}</p>
        <ol className={m.stepList}>
          {story.steps.map((s, i) => (
            <li key={s.id} className={m.step} data-on={i === step ? 'true' : undefined} data-done={i < step ? 'true' : undefined}>
              <span className={m.stepNum} aria-hidden="true">{i + 1}</span>
              <div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className={m.ctas}>{ctas}</div>
      </div>

      <div className={m.stageCol}>
        <div className={m.stage}>
          {scene}
          <div className={m.stageLabel} aria-live="polite"><span className={m.pulse} />{label}</div>
        </div>
        <div className={m.publicRow} data-part="row">
          <span className={m.publicK}>{story.publicLabel}</span>
          <span className={m.publicChip}>
            <span className={m.ident} aria-hidden="true">{'011010110110111011001000100100101001101010101'.split('').map((c, i) => <i key={i} data-on={c === '1' ? 'true' : undefined} />)}</span>
            <b>Alex M.</b><GoldSeal size={20} />
            <small>{story.publicLine}</small>
          </span>
          <span className={m.level}>{story.level}</span>
        </div>
      </div>
    </div>
  );
}
