import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

// Pages load on demand. Under a full parallel run the first load can pass one second.
configure({ asyncUtilTimeout: 4000 });

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => cleanup());
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
window.scrollTo = () => {};
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
