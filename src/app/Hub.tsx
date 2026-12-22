import { Link, Outlet, useLocation } from 'react-router-dom';
import { cx } from '../components/ui';
import { tabOf, type Place } from './nav';

/** The sections inside one place, as links, so each has its own address. */
export function Hub({ place }: { place: Place }) {
  const { pathname } = useLocation();
  const current = tabOf(place, pathname);
  return (
    <>
      <nav aria-label={`${place.label} sections`} className="-mx-1 mb-6 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {place.tabs!.map((t) => <Link key={t.to} to={t.to} aria-current={t === current ? 'page' : undefined} className={cx('inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors lg:min-h-9', t === current ? 'border-transparent bg-accent-soft text-ink' : 'border-line bg-surface text-muted hover:text-ink')}>{t.label}</Link>)}
      </nav>
      <Outlet />
    </>
  );
}
