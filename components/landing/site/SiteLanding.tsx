/**
 * The landing page of ledgerchat.org (21 November 2026, second pass): product first, then the
 * protection explained in plain words, then in detail. A server component with four small client
 * islands (the conversation seen from inside and outside, the private payment in four steps, the
 * two-balls example and the architecture diagram). Everything else is HTML and CSS, native scroll.
 *
 * Copy: lib/landing/chapters.ts. Status words: lib/landing/claims.ts. Library versions are read
 * from the repository (lib/landing/facts.ts). Nothing here is typed by hand.
 */
import React from 'react';
import * as KRaw from '@/lib/landing/chapters';
import { translateDeep } from '@/lib/i18n/deep';

const CLAIM_WORDS = new Set(['Live', 'Closed alpha', 'Not enabled yet', 'In design']);
import { versions } from '@/lib/landing/facts';
import { labelOf } from '@/lib/landing/claims';
import { AztecWordmark } from '@/components/brand/AztecWordmark';
import { BRAND_FILES } from '@/lib/landing/content';
import { Arrow, SiteFooter, SiteHeader } from './Chrome';
import { StatusLabel } from './StatusLabel';
import { HeroConversation } from './HeroConversation';
import { ProofSequence } from './ProofSequence';
import { ZkAnalogy } from './ZkAnalogy';
import { Architecture } from './Architecture';
import { PhoneScreen } from './Phones';
import { GlyphIcon } from './Glyphs';
import { AmbientField } from './AmbientField';
import { ScrollMotion } from './ScrollMotion';
import { IdentityShowcase } from './IdentityShowcase';
import { DuoFold } from './DuoFold';
import { GoldSeal } from '@/components/personhood/IdentityCard';
import { Bn254Banner } from './Bn254Banner';
import s from './site.module.css';
import m from './immersive.module.css';
import { getT } from '@/lib/i18n/server';

/** Questions shown on the brief landing; the rest are on /how-it-works. */
const BRIEF_QUESTIONS = 5;

/** The three doors from the brief landing to the details. */
const BRIEF_DOORS = [
  { title: 'How it works', text: 'Encryption, the private payment and what each party sees, in plain words.', cta: 'See how it works', href: '/how-it-works' },
  { title: 'Security', text: 'The threat model, the limits we know of and how to report a problem.', cta: 'Read the security page', href: '/security' },
  { title: 'Open source', text: 'The code, the tests and the evidence for every claim are public.', cta: 'Open the code', href: 'https://github.com/humanityledger/Ledger-Chat' },
] as const;

const Info = () => (
  <svg width="17" height="17" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M8 7v4M8 5h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
);

function Head({ id, title, body, center, eyebrow }: { id: string; title: string; body?: string; center?: boolean; eyebrow?: string }) {
  return (
    <header className={`${s.head} ${center ? s.center : ''}`}>
      {eyebrow ? <p className={s.eyebrow}>{eyebrow}</p> : null}
      <h2 className={s.h2} id={`${id}-title`}>{title}</h2>
      {body ? <p className={s.body}>{body}</p> : null}
    </header>
  );
}

function Section({ id, tone, children }: { id: string; tone?: 'wash' | 'ink'; children: React.ReactNode }) {
  // Sections ease in as they reach the screen (ScrollMotion); the sign-up section moves by itself (IdentityShowcase).
  const reveal = id !== 'sign-up';
  const cls = [s.section, tone === 'wash' ? s.sectionWash : '', tone === 'ink' ? `${s.sectionInk} ${s.onInk}` : ''].join(' ');
  return (
    <section id={id} className={cls} aria-labelledby={`${id}-title`}>
      <div className={s.wrap} {...(reveal ? { 'data-reveal': '' } : {})}>{children}</div>
    </section>
  );
}

/**
 * `brief` (ledgerchat.org, 11 Dec 2026): what Ledger Chat is in one screen and a few short rows, as
 * Rainbow does it: hero, the phone, the features, sign-up, a three-card door to the details, five
 * questions, the closing. `deep` (/how-it-works): every explanation that was on the landing before,
 * unchanged, with all the questions. Same components, same copy, same claims.
 */
export async function SiteLanding({ part = 'brief' }: { part?: 'brief' | 'deep' } = {}) {
  const brief = part === 'brief';
  const __t = await getT();
  // Every text of the page in the reader's language, including what is printed without t() and
  // what the client islands receive as props (lib/i18n/deep.ts).
  // The four claim words stay English here: StatusLabel picks its colour from them and translates
  // them itself.
  const tx = (x: string) => (CLAIM_WORDS.has(x) ? x : __t(x));
  const K = translateDeep({ ...KRaw }, tx) as typeof KRaw;
  const v = versions();
  const stack = translateDeep(KRaw.stackRows(v), tx);

  return (
    <div className={s.site} data-site="public">
      <a href="#main" className={s.skip}>{__t("Skip to content")}</a>
      <AmbientField />
      <ScrollMotion />
      <SiteHeader />
      {/* Off unless the operator sets NEXT_PUBLIC_BN254_BANNER=on (lib/security/bn254-banner.ts). */}
      <Bn254Banner t={__t} />

      <main id="main">
        {brief ? (<>
        {/* Hero */}
        <section className={s.hero} aria-labelledby="hero-title">
          <div className={s.wrap}>
            <div className={s.heroGrid}>
              <div className={s.heroIn}>
                <h1 className={s.h1} id="hero-title">{__t(K.HERO.title)}</h1>
                <p className={s.lede}>{K.HERO.line}</p>
                <div className={s.actions}>
                  <a className={`${s.btn} ${s.btnPrimary}`} href={K.HERO.primary.href}>{__t(K.HERO.primary.label)}<Arrow /></a>
                  <a className={s.textLink} href={K.HERO.secondary.href}>{__t(K.HERO.secondary.label)}<Arrow /></a>
                </div>
                <ul className={s.points}>
                  {K.HERO.points.map((p) => <li key={p}>{__t(p)}</li>)}
                </ul>
              </div>
              <div className={s.heroPhone}>
                <HeroConversation thread={K.HERO_THREAD} />
              </div>
            </div>
            {/*
              The networks under the product, as one aligned rail (18 Dec 2026): a label column and a
              row of names on a shared baseline, two columns on phones so no name is left alone on a line.
              Third-party names stay text; only the marks cleared in public/brand/README.md are shown, at
              the size of the text (ZKPassport, and Ethereum's diamond from BRAND_FILES). Aztec's wordmark has a
              smallest width of its own, 60 px (lib/brand/aztec.ts).
            */}
            <dl className={s.rail}>
              <div className={s.railRow}>
                <dt className={s.railLabel}>{__t("Built on open networks")}</dt>
                <dd className={s.railItems}>
                  <span className={s.railItem}>{__t("XMTP")}</span>
                  <AztecWordmark width={84} className={`${s.railItem} ${s.railMark}`} />
                  <span className={s.railItem}>Noir</span>
                  <span className={s.railItem}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {BRAND_FILES.ethereum ? <img src={BRAND_FILES.ethereum} alt="" width={16} height={16} /> : null}
                    {__t("Ethereum")}
                  </span>
                </dd>
              </div>
              <div className={s.railRow}>
                <dt className={s.railLabel}>{__t("Works with")}</dt>
                <dd className={s.railItems}>
                  <a className={s.railItem} href="https://zkpassport.id" target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/zkpassport-logo.png" srcSet="/brand/zkpassport-logo-192.webp 192w, /brand/zkpassport-logo.png 868w" sizes="18px" alt="" width={18} height={18} />ZKPassport <small>{__t("sign-up")}</small>
                  </a>
                  <a className={s.railItem} href="https://nemi.fi/" target="_blank" rel="noopener noreferrer">Nemi <small>{__t("private swaps, from the wallet")}</small></a>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* iPhone Duo: the fold follows the scroll (lib/landing/chapters.ts DUO) */}
        <DuoFold copy={K.DUO} />

        {/* Features, one row each */}
        <section id="features" className={s.section} aria-label={__t("Features")}>
          <div className={`${s.wrap} ${s.rows}`}>
            {K.FEATURES_ROWS.map((r) => {
              const label = labelOf(r.claim);
              return (
                <article key={r.id} id={r.id} className={s.row} aria-labelledby={`${r.id}-title`} data-reveal="">
                  <div className={s.rowText}>
                    <h2 className={s.h2} id={`${r.id}-title`}>{r.title}</h2>
                    <p className={s.body}>{r.body}</p>
                    {r.note ? <p className={s.rowNote}><Info />{r.note}</p> : null}
                    {label === 'Not enabled yet' || label === 'In design' ? (
                      <div className={s.rowLabel}><StatusLabel label={label} /></div>
                    ) : null}
                  </div>
                  <div className={s.rowArt}>
                    <div data-parallax="">
                      <PhoneScreen screen={r.screen} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Sign up with ZKPassport: one person, one account (lib/landing/chapters.ts IDENTITY) */}
        <Section id="sign-up">
          <div className={s.idHead}>
            <p className={s.eyebrow}>{K.IDENTITY.eyebrow}</p>
            <StatusLabel label={labelOf(K.IDENTITY.claim)} />
          </div>
          <h2 className={s.h2} id="sign-up-title">{K.IDENTITY.title}</h2>
          <p className={s.lede}>{K.IDENTITY.body}</p>
          <IdentityShowcase
            story={K.IDENTITY.story}
            ctas={<>
              <a className={`${s.btn} ${s.btnPrimary}`} href={K.IDENTITY.cta.href}>{K.IDENTITY.cta.label}<Arrow /></a>
              <a className={`${s.textLink} ${m.zk}`} href={K.IDENTITY.app.href} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/zkpassport-logo.png" srcSet="/brand/zkpassport-logo-192.webp 192w, /brand/zkpassport-logo.png 868w" sizes="18px" alt="" width={18} height={18} />{K.IDENTITY.app.label}<Arrow />
              </a>
            </>}
          />
          <div className={m.levels} data-reveal="">
            {K.IDENTITY.levels.map((l, i) => (
              <div key={l.n} className={m.lv} data-gold={i === 1 ? 'true' : undefined}>
                <small>{l.n}</small>
                <h4>{l.title}{i === 1 ? <GoldSeal size={22} /> : null}</h4>
                <p>{l.text}</p>
              </div>
            ))}
          </div>
          <div className={m.sees} data-reveal="">
            <h3>{K.IDENTITY.sees.title}</h3>
            <div className={m.seesGrid}>
              {K.IDENTITY.sees.cols.map((c, i) => (
                <div key={c.k} className={m.col} data-k={(['receives', 'keeps', 'never'] as const)[i]}>
                  <b>{c.k}</b>
                  <ul>{c.items.map((it) => <li key={it}>{it}</li>)}</ul>
                </div>
              ))}
            </div>
          </div>
          <div className={m.built} data-reveal="">
            <b>{K.IDENTITY.stack.label}</b>
            {K.IDENTITY.stack.items.map((it) => <span key={it}>{it}</span>)}
          </div>
          <p className={s.honest}><Info />{K.IDENTITY.limit}</p>
        </Section>

        {/* The door to the details: three short cards (brief only). */}
        <Section id="inside" tone="wash">
          <Head id="inside" eyebrow={__t("Inside Ledger Chat")} title={__t("Private by design, open to check")} center />
          <ul className={s.why} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {BRIEF_DOORS.map((d) => (
              <li key={d.href} className={s.whyCard}>
                <h3>{__t(d.title)}</h3>
                <p>{__t(d.text)}</p>
                <a className={s.textLink} href={d.href}>{__t(d.cta)}<Arrow /></a>
              </li>
            ))}
          </ul>
        </Section>
        </>) : (
          <section className={s.hero} aria-labelledby="hero-title">
            <div className={s.wrap}>
              <h1 className={s.h1} id="hero-title">{__t("How Ledger Chat works")}</h1>
              <p className={s.lede}>{__t("Everything behind the conversation: what is encrypted, what is proved on your device, what our server can see, and how to check it yourself.")}</p>
            </div>
          </section>
        )}

        {!brief && (<>
        {/* Why */}
        <Section id="why" tone="wash">
          <Head id="why" title={__t(K.WHY.title)} body={__t(K.WHY.body)} center />
          <ul className={s.why} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {K.WHY.items.map((w) => (
              <li key={w.title} className={s.whyCard}>
                <span className={s.whyIcon}><GlyphIcon name={w.glyph} /></span>
                <h3>{__t(w.title)}</h3>
                <p>{__t(w.text)}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* How it protects you, and a private payment step by step */}
        <Section id="how">
          <Head id="how" eyebrow={__t("How it works")} title={__t(K.HOW.title)} body={__t(K.HOW.body)} center />
          <ul className={s.pillars} style={{ listStyle: 'none', padding: 0 }}>
            {K.HOW.pillars.map((p, i) => (
              <li key={p.title} className={s.pillar}>
                <GlyphIcon name={(['device', 'network', 'people'] as const)[i]} size={30} />
                <h3>{__t(p.title)}</h3>
                <p>{__t(p.text)}</p>
              </li>
            ))}
          </ul>
          <div className={s.subHead} id="payment">
            <div>
              <h3 className={s.h3}>{__t(K.PAYMENT.title)}</h3>
              <p>{__t(K.PAYMENT.body)}</p>
            </div>
          </div>
          <ProofSequence steps={K.PAYMENT.steps} label={<StatusLabel label={K.PAYMENT.label} />} />
          <p className={s.honest}><Info />{K.PAYMENT.honest}</p>
        </Section>

        {/* Zero-knowledge, in plain words */}
        <Section id="zero-knowledge" tone="wash">
          <div className={s.zkGrid}>
            <Head id="zero-knowledge" eyebrow={__t("Zero-knowledge, in plain words")} title={__t(K.ZK.title)} body={__t(K.ZK.body)} />
            <ZkAnalogy steps={K.ZK.analogy} />
          </div>
          <ol className={s.timeline} aria-label={__t("Zero-knowledge proofs, from 1985 to today")}>
            {K.ZK.timeline.map((t) => (
              <li key={t.year} className={s.tlItem}>
                <span className={s.tlYear}>{t.year}</span>
                <span className={s.tlText}>{__t(t.text)}</span>
              </li>
            ))}
          </ol>
          <div className={s.bridge}>
            <p>{K.ZK.bridge}</p>
            <a className={s.textLink} href={K.ZK.more.href}>{__t(K.ZK.more.label)}<Arrow /></a>
          </div>
        </Section>

        {/* What our server can see */}
        <Section id="visibility">
          <Head id="visibility" eyebrow={__t("Transparency")} title={__t(K.VISIBILITY.title)} body={__t(K.VISIBILITY.body)} center />
          <div className={`${s.tableWrap} ${s.tableCard}`}>
            <table className={`${s.table} ${s.vis}`}>
              <caption className={s.srOnly}>{__t("Who can read each part of Ledger Chat today, and what our server sees")}</caption>
              <thead><tr>{K.VISIBILITY.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {K.VISIBILITY.rows.map((r) => (
                  <tr key={r.part}>
                    <th scope="row">
                      {__t(r.part)}
                      <span className={`${s.mark} ${r.e2e ? s.markOn : s.markOff}`} style={{ display: 'flex' }}>
                        <i aria-hidden="true" />{r.e2e ? __t("Encrypted from end to end") : __t("Readable by our server today")}
                      </span>
                    </th>
                    <td data-k={K.VISIBILITY.head[1]}>{__t(r.who)}</td>
                    <td data-k={K.VISIBILITY.head[2]}>{__t(r.server)}</td>
                    <td data-k={K.VISIBILITY.head[3]}>{__t(r.next) || __t("No change needed")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {/* Under the hood */}
        <Section id="architecture" tone="wash">
          <Head id="architecture" eyebrow={__t("Architecture")} title={__t(K.ARCHITECTURE.title)} body={__t(K.ARCHITECTURE.body)} />
          <Architecture nodes={K.ARCHITECTURE.nodes} states={K.ARCHITECTURE.states} goal={K.ARCHITECTURE.goal} />
          <div style={{ display: 'grid', gap: 20, marginTop: 56 }}>
            <div className={`${s.tableWrap} ${s.tableCard}`}>
              <table className={`${s.table} ${s.stack}`}>
                <caption className={s.srOnly}>{__t("The stack, layer by layer")}</caption>
                <thead><tr>{K.ARCHITECTURE.stackHead.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                <tbody>
                  {stack.map((r) => (
                    <tr key={r.layer}>
                      <th scope="row">{r.layer}</th>
                      <td data-k="Technology">{r.tech}</td>
                      <td data-k="Standard">{r.standard}</td>
                      <td data-k="Status"><StatusLabel label={r.label} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={s.tableCard}>
              <h3 className={s.h3} style={{ fontSize: 22, margin: '18px 0 6px' }}>{__t(K.MESSAGES.title)}</h3>
              <dl className={s.spec}>
                {K.MESSAGES.spec.map((r) => (
                  <div key={r.k} className={s.specRow}><dt>{r.k}</dt><dd>{r.v}</dd></div>
                ))}
              </dl>
              <p className={s.limit} style={{ marginBottom: 18 }}><Info />{K.MESSAGES.limit}</p>
            </div>
          </div>
        </Section>

        {/* For organisations: Ledger Relay */}
        <Section id="relay">
          <div className={s.relayGrid}>
            <div>
              <div className={s.relayHead}>
                <p className={s.eyebrow}>{__t("For organisations")}</p>
                <StatusLabel label={K.RELAY.label} />
              </div>
              <h2 className={s.h2} id="relay-title">{__t(K.RELAY.title)}</h2>
              <p className={s.body}>{__t(K.RELAY.body)}</p>
              <a className={s.inkLink} href={K.RELAY.source.href} target="_blank" rel="noopener noreferrer">{__t(K.RELAY.source.label)}<Arrow /></a>
            </div>
            <div className={s.relayPanel}>
              <dl className={s.spec}>
                {K.RELAY.carries.map((r) => (
                  <div key={r.k} className={s.specRow}><dt>{r.k}</dt><dd>{r.v}</dd></div>
                ))}
              </dl>
              <p className={s.never}>{K.RELAY.never}</p>
              <p className={s.relayGoal}>{K.RELAY.goal}</p>
            </div>
          </div>
        </Section>

        {/* Open and verifiable */}
        <Section id="open">
          <Head id="open" eyebrow={__t("Open and verifiable")} title={__t(K.OPEN.title)} body={__t(K.OPEN.body)} center />
          <div className={s.cards}>
            {K.OPEN.cards.map((c) => (
              <a key={c.title} className={s.card} href={c.href} {...(c.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                <h3>{__t(c.title)}</h3>
                <p>{__t(c.text)}</p>
                <span>{__t(c.cta)}<Arrow /></span>
              </a>
            ))}
          </div>
          <p className={s.reviewNote}>{K.OPEN.review}</p>
        </Section>

        {/* What's next */}
        <Section id="next" tone="wash">
          <Head id="next" eyebrow={__t("Roadmap")} title={__t(K.NEXT.title)} body={__t(K.NEXT.body)} center />
          <ul className={s.next} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {K.NEXT.items.map((n) => (
              <li key={n.title} className={s.nextItem}>
                <StatusLabel label={labelOf(n.claim)} />
                <h3>{__t(n.title)}</h3>
                <p>{__t(n.text)}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* Aztec ecosystem: the other apps on the network, each with its own favicon */}
        <Section id="ecosystem">
          <Head id="ecosystem" eyebrow={K.ECOSYSTEM.eyebrow} title={K.ECOSYSTEM.title} body={K.ECOSYSTEM.body} center />
          <ul className={s.ecoGrid}>
            {K.ECOSYSTEM.apps.map((a) => (
              <li key={a.slug}>
                <a className={s.ecoCard} href={a.url} target="_blank" rel="noopener noreferrer" aria-label={`${a.brand}, ${a.category}, ${a.availability}`}>
                  <span className={s.ecoIcon} aria-hidden="true">
                    <span>{a.brand.slice(0, 1).toUpperCase()}</span>
                    {/* Favicon through DuckDuckGo's icon service (one host, no referrer); when it
                        fails, the letter tile shows instead (site.module.css .ecoIcon img::after). */}
                    {a.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`https://icons.duckduckgo.com/ip3/${a.icon}.ico`} alt="" data-l={a.brand.slice(0, 1).toUpperCase()} width={28} height={28} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                    ) : null}
                  </span>
                  <span className={s.ecoText}>
                    <b>{a.brand}</b>
                    <small>{a.category} · {a.availability}</small>
                    <span>{a.note}</span>
                  </span>
                  <Arrow />
                </a>
              </li>
            ))}
          </ul>
          <p className={s.ecoFoot}>
            <span>{K.ECOSYSTEM.source}</span>
            <a className={s.textLink} href={K.ECOSYSTEM.more.href} target="_blank" rel="noopener noreferrer">{K.ECOSYSTEM.more.label}<Arrow /></a>
          </p>
        </Section>

        </>)}

        {/* Questions */}
        <Section id="questions">
          <Head id="questions" title={__t("Questions")} center />
          <div className={s.faq}>
            {(brief ? K.FAQ.slice(0, BRIEF_QUESTIONS) : K.FAQ).map((f) => (
              <details key={f.q} className={s.faqItem}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
          {brief && K.FAQ.length > BRIEF_QUESTIONS ? (
            <p className={s.ecoFoot}><a className={s.textLink} href="/how-it-works#questions">{__t("All questions")}<Arrow /></a></p>
          ) : null}
        </Section>

        {/* Every screen */}
        <section id="start" className={s.section} style={{ paddingTop: 0 }} aria-labelledby="start-title">
          <div className={s.wrap}>
            <div className={`${s.closing} brand-cipher-ink`}>
              <h2 className={s.h2} id="start-title">{__t(K.CLOSING.title)}</h2>
              <p className={s.body}>{__t(K.CLOSING.body)}</p>
              <a className={s.btn} href="/chat">{__t("Open Ledger Chat")}<Arrow /></a>
              <div className={s.devices}>
                {K.DEVICES.map((d) => (
                  <div key={d.name} className={s.device}><b>{d.name}</b><span>{d.how}</span></div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
