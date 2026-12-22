import { CalendarDays, ChartColumn, NotebookPen, Sun, type LucideIcon } from 'lucide-react';

export interface Tab { to: string; label: string; exact?: boolean }
export interface Place { to: string; label: string; icon: LucideIcon; tabs?: Tab[] }

/** Four places. Everything else is a tab inside one of them. */
export const places: Place[] = [
  { to: '/', label: 'Today', icon: Sun },
  { to: '/plan', label: 'Plan', icon: CalendarDays, tabs: [{ to: '/plan', label: 'This week' }, { to: '/plan/year', label: 'Year' }, { to: '/plan/resources', label: 'Resources' }] },
  { to: '/progress', label: 'Progress', icon: ChartColumn, tabs: [{ to: '/progress', label: 'Overview', exact: true }, { to: '/progress/skills', label: 'Skills' }, { to: '/progress/projects', label: 'Projects' }, { to: '/progress/school', label: 'SAT and school' }, { to: '/progress/reviews', label: 'Reviews' }] },
  { to: '/notes', label: 'Notes', icon: NotebookPen, tabs: [{ to: '/notes', label: 'Journal', exact: true }, { to: '/notes/revision', label: 'Revision' }] },
];

export const placeOf = (path: string) => (path === '/' ? places[0] : places.slice(1).find((p) => path === p.to || path.startsWith(`${p.to}/`)));

/** The first tab owns every address in its place that no other tab claims, such as /plan/week/3. */
export function tabOf(place: Place, path: string) {
  const tabs = place.tabs ?? [];
  return tabs.slice(1).find((t) => (t.exact ? path === t.to : path === t.to || path.startsWith(`${t.to}/`))) ?? (tabs[0] && (path === tabs[0].to || path.startsWith(`${place.to}/`)) ? tabs[0] : undefined);
}

/** Addresses from before the menu was simplified, so bookmarks keep working. */
export function legacy(path: string): string | null {
  const rules: [RegExp, string][] = [
    [/^\/week\/(\d+)$/, '/plan/week/$1'], [/^\/week$/, '/plan'], [/^\/roadmap$/, '/plan/year'], [/^\/resources$/, '/plan/resources'],
    [/^\/projects(\/.+)?$/, '/progress/projects$1'], [/^\/skills$/, '/progress/skills'], [/^\/academics$/, '/progress/school'], [/^\/review$/, '/progress/reviews'],
    [/^\/journal$/, '/notes'], [/^\/revision$/, '/notes/revision'], [/^\/focus$/, '/'],
  ];
  for (const [re, to] of rules) if (re.test(path)) return path.replace(re, to);
  return null;
}
