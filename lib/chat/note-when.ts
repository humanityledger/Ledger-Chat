/**
 * Design 075 (private notes): each note says when it was written above its text, as the board does
 * ("Today, 08:12"). Today and yesterday by name, older notes by date; the year only when it is not this one.
 */

export interface NoteWhenLabels {
  today: string;
  yesterday: string;
}

function dayStart(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function noteWhen(
  createdAt: number,
  now: number,
  labels: NoteWhenLabels,
  locale?: string,
): string {
  if (!Number.isFinite(createdAt) || createdAt <= 0) return '';
  const d = new Date(createdAt);
  const n = new Date(Number.isFinite(now) ? now : Date.now());
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((dayStart(n) - dayStart(d)) / 86_400_000);
  if (days === 0) return `${labels.today}, ${time}`;
  if (days === 1) return `${labels.yesterday}, ${time}`;
  const date = d.toLocaleDateString(locale, d.getFullYear() === n.getFullYear()
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
  return `${date}, ${time}`;
}
