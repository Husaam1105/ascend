/** Calendar dates are local YYYY-MM-DD strings. Arithmetic runs in UTC so daylight saving never skips a day. */
const toUtc = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const fromUtc = (n: number) => new Date(n).toISOString().slice(0, 10);
const pad = (n: number) => String(n).padStart(2, '0');

export function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s)) && fromUtc(toUtc(s)) === s;
}
export const localDate = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * 86400000);
export const diffDays = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86400000);
export const weekday = (d: string) => new Date(toUtc(d)).getUTCDay();
export const maxDate = (a: string, b: string) => (a > b ? a : b);
export const eachDay = (from: string, to: string) => Array.from({ length: Math.max(0, diffDays(from, to) + 1) }, (_, i) => addDays(from, i));
export const nextMonday = (from: string) => addDays(from, (8 - weekday(from)) % 7);

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' });
const short = fmt({ day: 'numeric', month: 'short' });
const long = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const full = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
const dow = fmt({ weekday: 'short' });
export const fmtShort = (d: string) => short.format(toUtc(d));
export const fmtLong = (d: string) => long.format(toUtc(d));
export const fmtFull = (d: string) => full.format(toUtc(d));
export const fmtDow = (d: string) => dow.format(toUtc(d));
export const fmtRange = (a: string, b: string) => `${fmtShort(a)} to ${fmtFull(b)}`;
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export function fmtMinutes(m: number): string {
  const r = Math.round(m);
  if (r < 60) return `${r} min`;
  return r % 60 ? `${Math.floor(r / 60)} h ${r % 60} min` : `${r / 60} h`;
}
export const fmtHours = (seconds: number) => `${Math.round((seconds / 3600) * 10) / 10} h`;
export function relativeDay(d: string, today: string): string {
  const n = diffDays(today, d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n < 0) return `${-n} days ago`;
  return n < 7 ? `In ${n} days` : fmtShort(d);
}
