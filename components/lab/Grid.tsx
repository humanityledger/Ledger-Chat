/** The boxes of the hall as one server sees them: ink, the ones in the list. */
import React from 'react';
import { inList } from '@/lib/blind/demo';
import s from './lab.module.css';

const SIDE = 16;
export interface Mark { box: number; name?: string; lit?: boolean }

export function Grid({ list, marks = [], label }: { list: Uint8Array | null; marks?: Mark[]; label: string }) {
  let on = '', off = '';
  for (let i = 0; i < SIDE * SIDE; i++) {
    const cell = `M${(i % SIDE) + 0.12} ${Math.floor(i / SIDE) + 0.12}h.76v.76h-.76z`;
    if (list && inList(list, i)) on += cell; else off += cell;
  }
  return (
    <svg className={s.grid} viewBox={`0 0 ${SIDE} ${SIDE}`} role="img" aria-label={label}>
      <path d={off} className={s.off} />
      <path d={on} className={s.on} />
      {marks.map((m) => {
        const x = m.box % SIDE, y = Math.floor(m.box / SIDE), full = !!list && inList(list, m.box);
        return (
          <g key={m.box}>
            {m.lit ? <rect x={x - 0.6} y={y - 0.6} width={2.2} height={2.2} rx={0.5} className={s.halo} /> : null}
            {m.lit && !m.name ? <rect x={x + 0.12} y={y + 0.12} width={0.76} height={0.76} className={full ? s.on : s.off} /> : null}
            <rect x={x - 0.1} y={y - 0.1} width={1.2} height={1.2} className={m.lit ? s.lit : full ? s.markOn : s.markOff} />
            {m.name ? <text x={x + 0.5} y={y + 0.79} className={full && !m.lit ? s.nameOn : s.name}>{m.name}</text> : null}
          </g>
        );
      })}
    </svg>
  );
}
