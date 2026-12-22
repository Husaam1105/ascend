import { ChartNoAxesColumnIncreasing, ChevronsLeft, ChevronsRight, Pause, Settings as Cog, Timer as TimerIcon, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Banner, Button, cx, IconButton } from '../components/ui';
import { SwitchTimer } from '../features/SwitchTimer';
import { TaskDrawer } from '../features/TaskDrawer';
import { useData, useEnded, useNow, useToday } from '../lib/hooks';
import { dueRevisions } from '../lib/revision';
import { fmtClock, remaining } from '../lib/timer';
import { backupName, downloadText, makeBackup } from '../store/persistence';
import { getData, useStore } from '../store/store';
import { placeOf, places, tabOf } from './nav';

type Item = { to: string; label: string; icon: LucideIcon };
const settings: Item = { to: '/settings', label: 'Settings', icon: Cog };
const isHere = (to: string, path: string) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`));

function NavItem({ item, collapsed, badge }: { item: Item; collapsed?: boolean; badge?: number }) {
  const I = item.icon;
  const here = isHere(item.to, useLocation().pathname);
  return (
    <NavLink to={item.to} aria-current={here ? 'page' : undefined} aria-label={collapsed ? item.label : undefined}
      className={cx('group relative flex min-h-10 items-center gap-3 rounded-md px-3 text-[15px] transition-colors', collapsed && 'justify-center', here ? 'bg-accent-soft font-semibold text-ink' : 'text-muted hover:bg-raised hover:text-ink')}>
      <I aria-hidden className="size-5 shrink-0" />
      {!collapsed && <span className="flex-1">{item.label}</span>}
      {!!badge && !collapsed && <span className="rounded-sm bg-raised px-1.5 text-xs font-medium tabular-nums text-ink">{badge}<span className="sr-only"> revision due</span></span>}
      {collapsed && <span aria-hidden className="pointer-events-none absolute left-full z-30 ml-2 hidden whitespace-nowrap rounded-sm bg-ink px-2 py-1 text-xs text-canvas group-hover:block group-focus-visible:block">{item.label}</span>}
    </NavLink>
  );
}
function useDue() { return dueRevisions(useData(), useToday()).length; }
function Nav({ collapsed }: { collapsed?: boolean }) {
  const due = useDue();
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
      {places.map((p) => <NavItem key={p.to} item={p} collapsed={collapsed} badge={p.to === '/notes' ? due : undefined} />)}
      <div className="mt-auto"><NavItem item={settings} collapsed={collapsed} /></div>
    </nav>
  );
}
const Logo = ({ small }: { small?: boolean }) => (
  <span className="inline-flex items-center gap-2.5 font-semibold tracking-tight"><ChartNoAxesColumnIncreasing aria-hidden strokeWidth={2.75} className="size-5 text-accent" />{!small && 'Ascend'}</span>
);

/** The tab title carries the countdown, so it can be read from another tab. */
function Title() {
  const t = useStore((s) => s.data.timer);
  const now = useNow(t?.status === 'running');
  const ended = useEnded();
  const { pathname } = useLocation();
  const place = placeOf(pathname);
  const page = pathname === '/settings' ? 'Settings' : place ? (place.tabs ? tabOf(place, pathname)?.label ?? place.label : place.label) : 'Page not found';
  const title = t ? `${fmtClock(remaining(t, now))} ${t.status === 'paused' ? 'paused' : t.type === 'focus' ? 'focus' : 'break'}` : ended ? 'Session finished' : page;
  useEffect(() => { document.title = `${title} | Ascend`; }, [title]);
  return null;
}
function TimerPill() {
  const t = useStore((s) => s.data.timer);
  const now = useNow(t?.status === 'running');
  const { pathname } = useLocation();
  const ended = useEnded();
  if (pathname === '/') return null;
  if (ended) return <NavLink to="/?timer=1" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-accent-soft px-4 text-sm font-medium text-accent lg:min-h-9"><TimerIcon aria-hidden className="size-4" />Session finished</NavLink>;
  if (!t) return null;
  return (
    <NavLink to="/?timer=1" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium hover:bg-raised lg:min-h-9">
      {t.status === 'paused' ? <Pause aria-hidden className="size-4 text-warn" /> : <TimerIcon aria-hidden className="size-4 text-accent" />}
      <span className="tabular-nums">{fmtClock(remaining(t, now))}</span><span className="text-muted">{t.status === 'paused' ? 'Paused' : t.type === 'focus' ? 'Focus' : 'Break'}</span>
    </NavLink>
  );
}
export function StorageBanners() {
  const status = useStore((s) => s.saveStatus);
  if (status === 'ok') return null;
  const exportNow = <Button size="sm" onClick={() => downloadText(backupName(), makeBackup(getData()))}>Download backup</Button>;
  if (status === 'conflict') return <div className="mb-6"><Banner tone="warn" title="Ascend was changed in another tab" action={<><Button size="sm" variant="primary" onClick={() => location.reload()}>Reload to continue</Button>{exportNow}</>}>Changes you make here will not be saved until you reload.</Banner></div>;
  return <div className="mb-6"><Banner tone="danger" title={status === 'unavailable' ? 'This browser is blocking storage' : 'Your last change was not saved'} action={exportNow}>{status === 'unavailable' ? 'You can look around, but progress will be lost when you close the tab. Allow site data or leave private browsing.' : 'Browser storage is full or blocked. Download a backup now, then free some space.'}</Banner></div>;
}

function MobileNav() {
  const { pathname } = useLocation();
  const due = useDue();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      {places.map(({ to, label, icon: I }) => { const here = isHere(to, pathname); return <NavLink key={to} to={to} aria-current={here ? 'page' : undefined} className={cx('relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs', here ? 'font-semibold text-ink' : 'text-muted')}><span className={cx('flex h-7 w-12 items-center justify-center rounded-full', here && 'bg-accent-soft')}><I aria-hidden className="size-5" /></span>{label}{to === '/notes' && due > 0 && <span className="absolute right-[calc(50%-22px)] top-1.5 size-2 rounded-full bg-ink"><span className="sr-only">, revision due</span></span>}</NavLink>; })}
    </nav>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('ascend:sidebar') === 'collapsed'; } catch { return false; } });
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);
  const toggle = () => setCollapsed((c) => { try { localStorage.setItem('ascend:sidebar', c ? 'open' : 'collapsed'); } catch { /* preference only */ } return !c; });
  return (
    <div className="lg:flex">
      <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }} className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
      <aside className={cx('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface px-3 py-4 lg:flex', collapsed ? 'w-[68px]' : 'w-[244px] overflow-y-auto')}>
        <div className={cx('mb-6 flex items-center px-1', collapsed ? 'flex-col gap-2' : 'justify-between pl-3')}><Logo small={collapsed} /><IconButton label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggle}>{collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}</IconButton></div>
        <Nav collapsed={collapsed} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-line bg-surface pl-4 pr-1 lg:hidden">
          <Logo />
          <span className="flex items-center gap-1"><TimerPill /><NavLink to="/settings" aria-label="Settings" className={({ isActive }) => cx('inline-flex size-11 items-center justify-center rounded-md', isActive ? 'text-ink' : 'text-muted hover:text-ink')}><Cog aria-hidden className="size-5" /></NavLink></span>
        </header>
        <main id="main" ref={main} tabIndex={-1} className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-9">
          <div className="mb-3 hidden justify-end empty:hidden lg:flex"><TimerPill /></div>
          <StorageBanners />
          {children}
        </main>
        <MobileNav />
      </div>
      <TaskDrawer />
      <SwitchTimer />
      <Title />
    </div>
  );
}
