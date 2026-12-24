'use client';
/**
 * The hole the blind mailboxes leave open, and what closes it: a wake-up schedule that is a function of the clock alone
 * (docs/research/WAKEUP_PRIVACY.md). Every number shown here comes from lib/blind/wake.ts, which the research and the
 * tests share; nothing is written here by hand.
 */
import React, { useState } from 'react';
import { useLocale, useT } from '@/lib/i18n/client';
import { MAX_BITS } from '@/lib/blind/params';
import {
  ATTACK_BY_PERIOD, WAKE_PERIOD_MIN, WAKE_PERIODS_MIN, appleShare, batteryPctDay, kbPerDay, measured, retentionMin, waitMeanMin,
  waitPct95Min, wakesPerDay,
} from '@/lib/blind/wake';
import s from './lab.module.css';

/** 1.4% in English, 1,4 % in Spanish: the prose around these numbers is translated, and they must match it. */
const percent = (x: number, locale: string) => (x / 100).toLocaleString(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const EVERY_PERIOD = Object.values(ATTACK_BY_PERIOD);

export function Wakeups() {
  const t = useT();
  const locale = useLocale();
  const [period, setPeriod] = useState<number>(WAKE_PERIOD_MIN);
  const today = measured('today').day14, ours = measured('read').day14, floor = measured('floor').day14;
  const attack = ATTACK_BY_PERIOD[period] ?? ours;
  const bars: { key: string; label: string; value: number }[] = [
    { key: 'today', label: t('Woken by each message, as today'), value: today },
    { key: 'schedule', label: t('A timetable, but you open the app when it buzzes'), value: measured('schedule').day14 },
    { key: 'ours', label: t('The full design: the app also opens by itself at times'), value: ours },
    { key: 'floor', label: t('Nothing there to find'), value: floor },
  ];

  return (
    <section className={s.block} aria-labelledby="lab-wake">
      <h2 id="lab-wake" className={`brand-display ${s.h2}`}>{t('And the hour your phone wakes up?')}</h2>
      <p className={s.text}>
        {t('Hiding which box your phone reads is worth little if the minute it reads says who wrote to you. Your phone sleeps, and Apple or Google wake it: they see which app was woken, on which device, at what time. So we simulated an application that wakes on a fixed timetable, the same one for everybody, and reads once each time, whether or not anybody wrote.')}
      </p>
      <p className={s.text}>
        {t('A timetable set before anybody speaks cannot tell anyone what was said. We then attacked it: 256 people, a fortnight, an attacker who sees only the minutes each phone was awake and tries ten different attacks, keeping the one that worked best. Out of 255 candidates it has to name your contact.')}
      </p>
      <h3 className={`brand-label ${s.h3}`}>{t('Simulation: pairs found in 14 days')}</h3>
      <ul className={s.bars} data-testid="wake-bars">
        {bars.map((b) => (
          <li key={b.key} className={s.bar} data-lit={b.key === 'ours' ? true : undefined} data-testid={`wake-bar-${b.key}`}>
            <span className={s.barLabel}>{b.label}</span>
            <span className={s.barTrack} aria-hidden="true"><span className={s.barFill} style={{ width: `${Math.max(b.value, 0.6)}%` }} /></span>
            <b className={s.barValue}>{percent(b.value, locale)}</b>
          </li>
        ))}
      </ul>
      <p className={s.small}>{t('Pure chance is 0.4%. The last line is the same attack when there is nothing at all to find: an attacker that keeps the best of ten tries wins by luck more often than chance, and that is the honest line to read the others against. We are near it, not at it.')}</p>

      <h3 className={`brand-label ${s.h3}`}>{t('What it costs you')}</h3>
      <div className={s.row} role="group" aria-label={t('Minutes between wake-ups')}>
        {WAKE_PERIODS_MIN.map((p) => (
          <button key={p} type="button" className={p === period ? s.button : s.quiet} aria-pressed={p === period}
            onClick={() => setPeriod(p)} data-testid={`wake-period-${p}`}>{t('{n} min', { n: p })}</button>
        ))}
      </div>
      <dl className={s.costs} data-testid="wake-costs">
        <div><dt>{t('Battery a day')}</dt><dd>{percent(batteryPctDay(period, MAX_BITS), locale)}</dd></div>
        <div><dt>{t('Data a day')}</dt><dd>{Math.round(kbPerDay(period, MAX_BITS)).toLocaleString(locale)} KB</dd></div>
        <div><dt>{t('Wake-ups a day')}</dt><dd>{wakesPerDay(period)}</dd></div>
        <div><dt>{t('Average wait')}</dt><dd>{t('{n} min', { n: Math.round(waitMeanMin(period)) })}</dd></div>
        <div><dt>{t('Pairs found in 14 days')}</dt><dd>{percent(attack, locale)}</dd></div>
      </dl>
      <p className={s.text} data-testid="wake-period-note">
        {t('From one end to the other, the attack stays between {low} and {high}: how often the phone wakes hardly changes it, so this is mostly a choice about battery and waiting. The servers keep each message for {hold} minutes.', { hold: retentionMin(period), low: percent(Math.min(...EVERY_PERIOD), locale), high: percent(Math.max(...EVERY_PERIOD), locale) })}
      </p>
      <p className={s.text} data-testid="wake-apple">
        {t('On a real iPhone it would be slower: Apple delivers one or two background wake-ups an hour, for all your apps together, and promises none of them. When one is dropped, the message waits for the next, so it costs waiting and not privacy: with two an hour, about {mean} minutes on average and {p95} in the slowest twentieth. That is why the design runs at full speed while the application is open, and on the timetable while it is closed.', { mean: Math.round(waitMeanMin(period, appleShare(period))), p95: Math.round(waitPct95Min(period, appleShare(period))) })}
      </p>
      <p className={s.small}>{t('Simulated, not lived: the battery is a model built on published measurements of LTE radios, nobody has run this on a phone, and the way people in the simulation behave is our guess. The chats of Ledger Chat do not work this way today.')}</p>
    </section>
  );
}
