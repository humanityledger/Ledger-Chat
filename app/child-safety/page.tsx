import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL_ENTITY } from '@/lib/constants/legalEntity';

/**
 * /child-safety — published child safety standards (Google Play Child Safety Standards; App Store 1.2).
 * Every rule here restates what the binding Terms and Content Policy already say (lib/docs/pages/legal.ts);
 * a new commitment belongs there first, through OD-8. The in-app paths are the ones the code offers:
 * ReportMessageSheet ("A child is at risk or is sexualised") and Contact info › Report account, which
 * /api/moderation/report escalates on the first report.
 */
export const metadata: Metadata = {
  title: 'Child safety standards · Ledger Chat',
  description: 'Ledger Chat does not allow child sexual abuse and exploitation. How to report it and what we do.',
  robots: { index: true, follow: true },
};

const h2 = 'text-[20px] font-semibold mt-8 mb-2';
const p = 'text-[16px] leading-relaxed text-[#292E17] mb-3';

export default function ChildSafetyPage() {
  const email = LEGAL_ENTITY.email;
  // In English, whatever the language of the rest: a screen reader has to read it with an English voice (lang).
  return (
    <main id="main-content" lang="en" className="min-h-screen bg-white text-[#141900] px-6 py-12">
      <article className="max-w-[640px] mx-auto">
        <h1 className="text-[30px] mb-2 font-display font-normal leading-[1.06] tracking-[-0.045em]">Child safety standards</h1>
        <p className="text-[14px] text-[#626554] mb-6">Ledger Chat · {LEGAL_ENTITY.tradingName} · <Link href="/docs/legal-notice" className="underline">Legal notice</Link></p>

        <p className={p}>
          Ledger Chat does not allow child sexual abuse and exploitation (CSAE) in any form. Our{' '}
          <Link href="/docs/terms" className="underline">Terms</Link> forbid sharing any sexual content involving minors, or any
          content that sexualises minors. The service is not intended for anyone under 16.
        </p>

        <h2 className={h2}>Report it in the app</h2>
        <p className={p}>
          A message: open the message menu, choose Report, then &ldquo;A child is at risk or is sexualised&rdquo;. An account: open
          Contact info, choose Report account and the same reason. These reports are escalated for review on the first report, and
          you can block the account at the same time.
        </p>

        <h2 className={h2}>Report it without the app</h2>
        <p className={p}>
          Write to <a href={`mailto:${email}`} className="underline">{email}</a>. You can report child sexual abuse material
          anonymously. This address is our designated point of contact for child safety, for users and for authorities.
        </p>

        <h2 className={h2}>What we do</h2>
        <p className={p}>
          We review every report without undue delay. We remove content that our servers hold, such as community posts, stories and
          profiles, and we can suspend the account from the parts of the service we operate. Reports of child sexual abuse material
          are passed to the competent authorities. The full process is in our{' '}
          <Link href="/docs/content-policy" className="underline">Content Policy</Link>.
        </p>

        <h2 className={h2}>What we cannot see</h2>
        <p className={p}>
          Direct messages are encrypted end to end, so we cannot read them. We act on what people report to us and on what our
          servers hold.
        </p>

        <p className={`${p} mt-8 font-semibold`}>If a child is in danger right now, call your local emergency number.</p>
      </article>
    </main>
  );
}
