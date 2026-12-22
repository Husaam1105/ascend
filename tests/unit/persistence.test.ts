import { finishTimer, startTimer } from '../../src/lib/timer';
import { createDefaultState } from '../../src/store/defaults';
import { backupName, DataError, KEY, load, makeBackup, parseBackup, parseState, REV_KEY, save, SNAPSHOT_KEY } from '../../src/store/persistence';
import { selectWeeks } from '../../src/store/selectors';
import { boot, getData, recoverWith, replaceAll, update, useStore } from '../../src/store/store';
import { state } from '../fixtures';

const full = () => { const at = '2026-12-21T10:00:00.000Z'; return finishTimer(startTimer(state({ progress: { 'w01-setup': { status: 'completed', completedAt: at } }, taskOverrides: { 'w01-marks': { title: 'My calculator', updatedAt: at } } }), { type: 'focus', track: 'sat' }, 's1', Date.parse(at)), Date.parse(at) + 600000); };

describe('loading', () => {
  it('starts empty, then round-trips state and keeps a snapshot', () => {
    expect(load(localStorage).kind).toBe('empty');
    expect(save(localStorage, full(), 0)).toBe('saved');
    const r = load(localStorage);
    expect(r.kind === 'ok' && r.state.sessions[0].focusedSeconds).toBe(600);
    expect(localStorage.getItem(SNAPSHOT_KEY)).toBe(localStorage.getItem(KEY));
  });
  it('never overwrites unreadable data and offers the last good copy', () => {
    save(localStorage, full(), 0); load(localStorage);
    localStorage.setItem(KEY, '{"schemaVersion":1,"broken":');
    const r = load(localStorage);
    expect(r.kind).toBe('invalid');
    if (r.kind === 'invalid') { expect(r.raw).toContain('broken'); expect(r.snapshot?.progress['w01-setup'].status).toBe('completed'); }
    expect(localStorage.getItem(KEY)).toContain('broken');
  });
  it('blocks saving while data needs recovery, then keeps the damaged text aside', () => {
    localStorage.setItem(KEY, 'not json');
    useStore.setState(boot());
    update((s) => ({ ...s, focusCount: 5 }));
    expect(localStorage.getItem(KEY)).toBe('not json');
    recoverWith(null);
    expect(useStore.getState().recovery).toBeNull();
    expect(load(localStorage).kind).toBe('ok');
    expect(Object.keys(localStorage).some((k) => k.startsWith('ascend:damaged-') && localStorage.getItem(k) === 'not json')).toBe(true);
  });
  it('reports blocked storage', () => {
    const blocked = { getItem() { throw new Error('denied'); } } as unknown as Storage;
    expect(load(blocked).kind).toBe('unavailable'); expect(load(undefined).kind).toBe('unavailable'); expect(save(blocked, full(), 0)).toBe('failed');
  });
  it('reports a full disk but sacrifices the spare copy first', () => {
    const mk = (fails: number) => { const m = new Map([[SNAPSHOT_KEY, 'x']]); let n = 0; return { m, getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => void m.delete(k), setItem: (k: string, v: string) => { if (n++ < fails) throw new DOMException('full', 'QuotaExceededError'); m.set(k, v); } }; };
    const once = mk(1); expect(save(once as unknown as Storage, full(), 0)).toBe('saved'); expect(once.m.has(SNAPSHOT_KEY)).toBe(false);
    expect(save(mk(9) as unknown as Storage, full(), 0)).toBe('failed');
  });
});

describe('migrations', () => {
  const v1 = () => JSON.parse(JSON.stringify(state())) as Record<string, unknown>;
  it('upgrades old data step by step and validates the result', () => {
    const old = { ...v1(), schemaVersion: -1 } as Record<string, unknown>; delete old.focusCount;
    const out = parseState(old, { [-1]: (d) => ({ ...d, focusCount: 0 }), 0: (d) => ({ ...d, bookmarks: ['cs50p'] }) });
    expect(out.focusCount).toBe(0); expect(out.bookmarks).toEqual(['cs50p']); expect(out.schemaVersion).toBe(1);
  });
  it('rejects newer, unknown and badly migrated data', () => {
    expect(() => parseState({ ...v1(), schemaVersion: 99 })).toThrow(/newer version/);
    expect(() => parseState({ ...v1(), schemaVersion: 0 })).toThrow(/not supported/);
    expect(() => parseState({ ...v1(), schemaVersion: 0 }, { 0: (d) => ({ ...d, sessions: 'oops' }) })).toThrow(/damaged/);
  });
  it('keeps progress and overrides after a curriculum update', () => {
    const s = parseState({ ...JSON.parse(JSON.stringify(full())), curriculumVersion: '0.9.0' });
    const w = selectWeeks(s)[0];
    expect(w.tasks.find((t) => t.id === 'w01-setup')?.progress.status).toBe('completed'); expect(w.tasks.find((t) => t.id === 'w01-marks')?.title).toBe('My calculator');
  });
});

describe('backups', () => {
  it('round-trips and is named by local date', () => { expect(parseBackup(makeBackup(full())).state).toEqual(full()); expect(backupName(new Date(2026, 11, 21))).toBe('ascend-backup-2026-12-21.json'); });
  it('rejects bad files', () => {
    for (const bad of ['', '{', '[]', 'null', '{"app":"other","data":{}}', '{"app":"ascend"}', makeBackup(full()).replace('"completed"', '"finished"'), makeBackup(full()).replace('"focusedSeconds": 600', '"focusedSeconds": -5')]) expect(() => parseBackup(bad)).toThrow(DataError);
  });
  it('rejects duplicate records and unsafe links', () => {
    const f = full(); expect(() => parseBackup(makeBackup({ ...f, sessions: [...f.sessions, ...f.sessions] }))).toThrow(/same ID/);
    expect(() => parseBackup(makeBackup({ ...f, progress: { 'w01-setup': { status: 'completed', reference: 'javascript:alert(1)' } } }))).toThrow(DataError);
  });
});

describe('store', () => {
  beforeEach(() => useStore.setState({ data: createDefaultState(), recovery: null, saveStatus: 'ok', toasts: [] }));
  it('does not overwrite a newer save from another tab', () => {
    update((s) => ({ ...s, focusCount: 1 }));
    localStorage.setItem(REV_KEY, '50'); localStorage.setItem(KEY, 'newer');
    update((s) => ({ ...s, focusCount: 2 }));
    expect(useStore.getState().saveStatus).toBe('conflict'); expect(localStorage.getItem(KEY)).toBe('newer');
  });
  it('undoes a change, unless later changes depend on it', () => {
    update((s) => ({ ...s, bookmarks: ['a'] }), 'Saved');
    useStore.getState().toasts.at(-1)!.undo!(); expect(getData().bookmarks).toEqual([]);
    update((s) => ({ ...s, bookmarks: ['a'] }), 'Saved'); const undo = useStore.getState().toasts.at(-1)!.undo!;
    update((s) => ({ ...s, bookmarks: ['a', 'b'] })); undo(); expect(getData().bookmarks).toEqual(['a', 'b']);
  });
  it('keeps the previous data as a snapshot when everything is replaced', () => {
    update((s) => ({ ...s, bookmarks: ['old'] })); replaceAll(full());
    expect(getData().progress['w01-setup'].status).toBe('completed'); expect(localStorage.getItem(SNAPSHOT_KEY)).toContain('old'); expect(load(localStorage).kind).toBe('ok');
  });
});
