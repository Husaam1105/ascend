import { Component, lazy, Suspense, useLayoutEffect, type ReactNode } from 'react';
import { HashRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Button, buttonClass, EmptyState, Toasts } from '../components/ui';
import { Onboarding } from '../features/Onboarding';
import { Recovery } from '../features/Recovery';
import { Today } from '../features/Today';
import { WeekPage } from '../features/Week';
import { useStore } from '../store/store';
import { Hub } from './Hub';
import { legacy, places } from './nav';
import { Shell } from './Shell';

const Roadmap = lazy(() => import('../features/Roadmap').then((m) => ({ default: m.Roadmap })));
const Projects = lazy(() => import('../features/Projects').then((m) => ({ default: m.Projects })));
const ProjectDetail = lazy(() => import('../features/Projects').then((m) => ({ default: m.ProjectDetail })));
const Skills = lazy(() => import('../features/Skills').then((m) => ({ default: m.Skills })));
const Revision = lazy(() => import('../features/Revision').then((m) => ({ default: m.Revision })));
const Resources = lazy(() => import('../features/Resources').then((m) => ({ default: m.Resources })));
const ProgressOverview = lazy(() => import('../features/Overview').then((m) => ({ default: m.ProgressOverview })));
const Academics = lazy(() => import('../features/Academics').then((m) => ({ default: m.Academics })));
const Journal = lazy(() => import('../features/Journal').then((m) => ({ default: m.Journal })));
const Review = lazy(() => import('../features/Review').then((m) => ({ default: m.Review })));
const Settings = lazy(() => import('../features/Settings').then((m) => ({ default: m.Settings })));

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <EmptyState title="This page ran into a problem" action={<><Button variant="primary" onClick={() => location.reload()}>Reload the page</Button><Link className={buttonClass()} to="/" onClick={() => this.setState({ error: null })}>Go to Today</Link></>}>Your saved progress is not affected. Details: {this.state.error.message}</EmptyState>;
  }
}
/** Old addresses move to their new place. Anything else is a real miss. */
function NotFound() {
  const { pathname, search } = useLocation();
  const to = legacy(pathname);
  if (to) return <Navigate replace to={`${to}${pathname === '/focus' ? '?timer=1' : search}`} />;
  return <EmptyState title="That page does not exist" action={<Link className={buttonClass('primary')} to="/">Go to Today</Link>}>The address may be mistyped or out of date.</EmptyState>;
}
function Page({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary key={pathname}><Suspense fallback={<p role="status" className="py-10 text-muted">Loading…</p>}>{children}</Suspense></Boundary>;
}
function useTheme() {
  const theme = useStore((s) => s.data.settings.theme);
  useLayoutEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const t = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = t;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#1a1a19' : '#f6f6f5');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

export function App() {
  useTheme();
  const recovery = useStore((s) => s.recovery);
  const ready = useStore((s) => s.data.settings.onboardingComplete);
  if (recovery) return <><Recovery /><Toasts /></>;
  return (
    <HashRouter>
      {!ready ? <Onboarding /> : (
        <Shell>
          <Page>
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/plan" element={<Hub place={places[1]} />}>
                <Route index element={<WeekPage />} />
                <Route path="week/:number" element={<WeekPage />} />
                <Route path="year" element={<Roadmap />} />
                <Route path="resources" element={<Resources />} />
              </Route>
              <Route path="/progress" element={<Hub place={places[2]} />}>
                <Route index element={<ProgressOverview />} />
                <Route path="skills" element={<Skills />} />
                <Route path="projects" element={<Projects />} />
                <Route path="projects/:id" element={<ProjectDetail />} />
                <Route path="school" element={<Academics />} />
                <Route path="reviews" element={<Review />} />
              </Route>
              <Route path="/notes" element={<Hub place={places[3]} />}>
                <Route index element={<Journal />} />
                <Route path="revision" element={<Revision />} />
              </Route>
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Page>
        </Shell>
      )}
      <Toasts />
    </HashRouter>
  );
}
