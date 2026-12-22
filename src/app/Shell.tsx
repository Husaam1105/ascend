import * as RD from '@radix-ui/react-dialog';
import { BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, ChevronsLeft, ChevronsRight, GraduationCap, Hammer, Layers, Library, Map as MapIcon, Menu, NotebookPen, Pause, RotateCcw, Settings as Cog, Sun, Timer as TimerIcon, X, type LucideIcon } from 'lucide-react';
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

type Item = { to: string; label: string; icon: LucideIcon };
const groups: { title: string; items: Item[] }[] = [
  { title: 'Workspace', items: [{ to: '/', label: 'Today', icon: Sun }, { to: '/week', label: 'My Week', icon: CalendarDays }, { to: '/roadmap', label: 'Roadmap', icon: MapIcon }] },
  { title: 'Learning', items: [{ to: '/projects', label: 'Projects', icon: Hammer }, { to: '/skills', label: 'Skills', icon: Layers }, { to: '/revision', label: 'Revision', icon: RotateCcw }, { to: '/resources', label: 'Resources', icon: Library }] },
  { title: 'Routine', items: [{ to: '/focus', label: 'Focus', icon: TimerIcon }, { to: '/academics', label: 'Academics', icon: GraduationCap }, { to: '/journal', label: 'Journal', icon: NotebookPen }, { to: '/review', label: 'Review', icon: BookOpen }] },
];
const settings: Item = { to: '/settings', label: 'Settings', icon: Cog };
const titles = [...groups.flatMap((g) => g.items), settings];

function NavItem({ item, collapsed, badge, onClick }: { item: Item; collapsed?: boolean; badge?: number; onClick?: () => void }) {
  const I = item.icon;
  return (
    <NavLink to={item.to} end={item.to === '/'} onClick={onClick} aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) => cx('group relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors lg:min-h-9', collapsed && 'justify-center', isActive ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-raised hover:text-ink')}>
      <I aria-hidden className="size-[18px] shrink-0" />
      {!collapsed && <span className="flex-1">{item.label}</span>}
      {!!badge && !collapsed && <span className="rounded-sm bg-raised px-1.5 text-xs font-medium tabular-nums text-ink">{badge}<span className="sr-only"> due</span></span>}
      {collapsed && <span aria-hidden className="pointer-events-none absolute left-full z-30 ml-2 hidden whitespace-nowrap rounded-sm bg-ink px-2 py-1 text-xs text-canvas group-hover:block group-focus-visible:block">{item.label}</span>}
    </NavLink>
  );
}
function Nav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const due = dueRevisions(useData(), useToday()).length;
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-5">
      {groups.map((g) => (
        <div key={g.title} role="group" aria-label={g.title}>
          {!collapsed && <p aria-hidden className="mb-1 px-3 text-xs text-muted">{g.title}</p>}
          <div className="flex flex-col gap-0.5">{g.items.map((i) => <NavItem key={i.to} item={i} collapsed={collapsed} onClick={onNavigate} badge={i.to === '/revision' ? due : undefined} />)}</div>
        </div>
      ))}
      <div className="mt-auto"><NavItem item={settings} collapsed={collapsed} onClick={onNavigate} /></div>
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
  const page = titles.find((i) => (i.to === '/' ? pathname === '/' : pathname.startsWith(i.to)))?.label ?? 'Page not found';
  const title = t ? `${fmtClock(remaining(t, now))} ${t.status === 'paused' ? 'paused' : t.type === 'focus' ? 'focus' : 'break'}` : ended ? 'Session finished' : page;
  useEffect(() => { document.title = `${title} | Ascend`; }, [title]);
  return null;
}
function TimerPill() {
  const t = useStore((s) => s.data.timer);
  const now = useNow(t?.status === 'running');
  const { pathname } = useLocation();
  const ended = useEnded();
  if (pathname === '/focus') return null;
  if (ended) return <NavLink to="/focus" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-accent-soft px-4 text-sm font-medium text-accent lg:min-h-9"><TimerIcon aria-hidden className="size-4" />Session finished</NavLink>;
  if (!t) return null;
  return (
    <NavLink to="/focus" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium hover:bg-raised lg:min-h-9">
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

export function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('ascend:sidebar') === 'collapsed'; } catch { return false; } });
  const [menu, setMenu] = useState(false);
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
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface px-2 lg:hidden">
          <RD.Root open={menu} onOpenChange={setMenu}>
            <RD.Trigger asChild><IconButton label="Open menu"><Menu className="size-5" /></IconButton></RD.Trigger>
            <RD.Portal>
              <RD.Overlay className="overlay-in fixed inset-0 z-40 bg-scrim" />
              <RD.Content aria-describedby="" className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-surface px-3 py-3 shadow-overlay">
                <div className="mb-4 flex items-center justify-between pl-3"><RD.Title asChild><span><Logo /></span></RD.Title><RD.Close asChild><IconButton label="Close menu"><X className="size-5" /></IconButton></RD.Close></div>
                <Nav onNavigate={() => setMenu(false)} />
              </RD.Content>
            </RD.Portal>
          </RD.Root>
          <Logo />
          <span className="flex min-w-11 justify-end"><TimerPill /></span>
        </header>
        <main id="main" ref={main} tabIndex={-1} className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-9">
          <div className="mb-3 hidden justify-end empty:hidden lg:flex"><TimerPill /></div>
          <StorageBanners />
          {children}
        </main>
        <nav aria-label="Shortcuts" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          {[groups[0].items[0], groups[0].items[1], groups[2].items[0]].map(({ to, label, icon: I }) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx('flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs', isActive ? 'font-semibold text-accent' : 'text-muted')}><I aria-hidden className="size-5" />{label}</NavLink>)}
        </nav>
      </div>
      <TaskDrawer />
      <SwitchTimer />
      <Title />
    </div>
  );
}
