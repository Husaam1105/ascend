import { useCallback, useEffect, useState } from 'react';
import { useStore } from '../store/store';
import type { Session } from '../types/domain';
import { localDate } from './dates';

export const useData = () => useStore((s) => s.data);

/** Local calendar date that also rolls over while the tab stays open. */
export function useToday(): string {
  const [d, set] = useState(() => localDate());
  useEffect(() => {
    const check = () => set(localDate());
    const t = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, []);
  return d;
}
export function useNow(active: boolean): number {
  const [n, set] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => set(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 500);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [active]);
  return n;
}
export const clearDraft = (key: string) => { try { sessionStorage.removeItem(`ascend:draft:${key}`); } catch { /* drafts are optional */ } };

/** Form state that survives closing a dialog or refreshing, until it is saved or discarded. */
export function useDraft<T extends object>(key: string, initial: T) {
  const k = `ascend:draft:${key}`;
  const [state, setState] = useState<{ value: T; dirty: boolean }>(() => {
    try { const raw = sessionStorage.getItem(k); if (raw) return { value: { ...initial, ...(JSON.parse(raw) as Partial<T>) }, dirty: true }; } catch { /* ignore */ }
    return { value: initial, dirty: false };
  });
  const set = useCallback((patch: Partial<T>) => setState((s) => {
    const value = { ...s.value, ...patch };
    try { sessionStorage.setItem(k, JSON.stringify(value)); } catch { /* ignore */ }
    return { value, dirty: true };
  }), [k]);
  const reset = useCallback((value: T) => { clearDraft(key); setState({ value, dirty: false }); }, [key]);
  return { value: state.value, dirty: state.dirty, set, reset };
}

/** The focus session that just ended, until the student says how it went. */
export function useEnded(): Session | null {
  const s = useData(), seen = useStore((x) => x.seenSession);
  const [opened] = useState(() => Date.now());
  const last = s.sessions.filter((x) => x.source === 'timer').reduce<Session | null>((a, b) => (!a || b.end > a.end ? b : a), null);
  return last && !s.timer && last.id !== seen && opened - Date.parse(last.end) < 12 * 3600000 ? last : null;
}

/** One message per field. A failed check moves focus to the first field that needs attention. */
export function useFieldErrors() {
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [fails, setFails] = useState(0);
  useEffect(() => {
    if (!fails) return;
    const root = [...document.querySelectorAll('[role=dialog]')].at(-1) ?? document;
    root.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
  }, [fails]);
  const check = (next: Record<string, string | false | undefined>) => {
    const found = Object.fromEntries(Object.entries(next).filter(([, v]) => v)) as Record<string, string>;
    setErrors(found);
    if (!Object.keys(found).length) return true;
    setFails((n) => n + 1);
    return false;
  };
  const clear = (k: string) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  return { errors, check, clear };
}
