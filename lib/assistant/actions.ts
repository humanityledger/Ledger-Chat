/**
 * lib/assistant/actions.ts: what an answer can propose besides words. A date for the person's calendar, an e-mail for their mail
 * app, something to remember. The model only writes a block of text; this file reads it strictly, the page shows exactly
 * what it says, and nothing happens until the person presses. No account of theirs is connected and nothing is sent by us.
 */
export interface EventCard { title: string; start: string; end?: string; allDay: boolean; place?: string; notes?: string }
export interface EmailCard { to?: string; subject: string; body: string }

const clean = (s: string): string => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '').trim();

/** "key: value" lines, then a blank line, then free text. */
function fields(src: string, keys: readonly string[]): { head: Record<string, string>; rest: string } {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const head: Record<string, string> = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const m = lines[i].match(/^\s*([a-z]+)\s*:\s*(.*)$/i);
    if (!m || !keys.includes(m[1].toLowerCase())) break;
    head[m[1].toLowerCase()] = clean(m[2]);
  }
  return { head, rest: clean(lines.slice(i).join('\n')) };
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MOMENT = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/;

/** A date that exists, written the way the model was asked to: "2027-01-15" or "2027-01-15T18:30". No time zone: it is the person's own clock. */
function when(s: string | undefined): { at: Date; allDay: boolean; text: string } | null {
  const day = s?.match(DAY); const moment = s?.match(MOMENT);
  const m = day ?? moment;
  if (!m) return null;
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], moment?.[4] ?? '0', moment?.[5] ?? '0'].map(Number);
  const at = new Date(y, mo - 1, d, h, mi);
  if (y < 2000 || y > 2200 || at.getMonth() !== mo - 1 || at.getDate() !== d || h > 23 || mi > 59) return null;
  return { at, allDay: !!day, text: day ? m[0] : `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` };
}

export function readEvent(src: string): EventCard | null {
  const { head } = fields(src, ['title', 'start', 'end', 'place', 'notes']);
  const start = when(head.start);
  if (!head.title || !start) return null;
  const end = when(head.end);
  // An end that is not after the start, or of another kind, is left out: the calendar puts its own.
  const good = end && end.allDay === start.allDay && end.at > start.at ? end.text : undefined;
  return { title: head.title.slice(0, 200), start: start.text, ...(good ? { end: good } : {}), allDay: start.allDay, ...(head.place ? { place: head.place.slice(0, 300) } : {}), ...(head.notes ? { notes: head.notes.slice(0, 1_000) } : {}) };
}

const ADDRESS = /^[^\s@,;<>"'()?&=%]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

export function readEmail(src: string): EmailCard | null {
  const { head, rest } = fields(src, ['to', 'subject']);
  if (!rest) return null;
  return { ...(head.to && ADDRESS.test(head.to) ? { to: head.to } : {}), subject: (head.subject ?? '').slice(0, 200), body: rest };
}

/** Longer than this, phones cut the address of a new message without saying so. */
export const MAILTO_MAX = 1_900;
/** The address that opens the mail app, or null when it would not fit whole. The person sends it, from there. */
export function mailto(m: EmailCard): string | null {
  const q = [m.subject ? `subject=${encodeURIComponent(m.subject)}` : '', `body=${encodeURIComponent(m.body.replace(/\n/g, '\r\n'))}`].filter(Boolean).join('&');
  const url = `mailto:${m.to ? encodeURIComponent(m.to).replace('%40', '@') : ''}?${q}`;
  return url.length <= MAILTO_MAX ? url : null;
}

const two = (n: number): string => String(n).padStart(2, '0');
const stamp = (d: Date): string => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
const esc = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);

/** RFC 5545: no line over 75 bytes, and a letter is never cut in two. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = ''; let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 74) { out += '\r\n '; size = 1; }
    out += ch; size += n;
  }
  return out;
}

/**
 * A calendar file with one event and its reminder: an hour before, or the day before at nine for a whole day. Times carry no zone, so
 * they are shown at that hour wherever the phone is.
 */
export function calendarFile(e: EventCard, id: string, now = new Date()): string {
  const start = when(e.start)!; const end = when(e.end);
  const utc = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const next = new Date(start.at); next.setDate(next.getDate() + 1);
  // For whole days the end is the day after the last one.
  const last = end ? new Date(end.at) : null; last?.setDate(last.getDate() + 1);
  const hour = new Date(start.at.getTime() + 3_600_000);
  const moment = (d: Date) => `${stamp(d)}T${two(d.getHours())}${two(d.getMinutes())}00`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ledger Chat//Ledger Chat Agent//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${id}@ledgerchat.org`, `DTSTAMP:${utc}`,
    ...(e.allDay ? [`DTSTART;VALUE=DATE:${stamp(start.at)}`, `DTEND;VALUE=DATE:${stamp(last ?? next)}`] : [`DTSTART:${moment(start.at)}`, `DTEND:${moment(end?.at ?? hour)}`]),
    `SUMMARY:${esc(e.title)}`, ...(e.place ? [`LOCATION:${esc(e.place)}`] : []), ...(e.notes ? [`DESCRIPTION:${esc(e.notes)}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:${e.allDay ? '-PT15H' : '-PT1H'}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

/** How the date reads on the card: long, in the person's language, with the day of the week so a wrong date is seen. */
export function eventDate(e: EventCard, locale: string): string {
  const day = (d: Date) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const hour = (d: Date) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(d);
  const s = when(e.start)!.at; const f = when(e.end)?.at;
  if (e.allDay) return f ? `${day(s)} – ${day(f)}` : day(s);
  if (!f) return `${day(s)}, ${hour(s)}`;
  return s.toDateString() === f.toDateString() ? `${day(s)}, ${hour(s)} – ${hour(f)}` : `${day(s)}, ${hour(s)} – ${day(f)}, ${hour(f)}`;
}

export const ABOUT_MAX = 1_000;
export const readFact = (src: string): string | null => clean(src).replace(/\s*\n\s*/g, ' ').slice(0, 300) || null;
/** The note about the person with one more line; the same note if it is already there; null when it no longer fits. */
export function remember(about: string, fact: string): string | null {
  if (about.split('\n').some((l) => l.trim() === fact)) return about;
  const next = about.trim() ? `${about.trimEnd()}\n${fact}` : fact;
  return next.length <= ABOUT_MAX ? next : null;
}
