import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

// A relative base lets the same build work at a domain root or any repository subpath.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'curriculum', test: /src[\\/]data[\\/]/ }, { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ }] } } } },
  test: { environment: 'jsdom', globals: true, setupFiles: './tests/setup.ts', include: ['tests/unit/**/*.test.ts', 'tests/component/**/*.test.tsx'], testTimeout: 20000 },
});
