// Verifies that each URL in src/data/resources.ts still responds.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/data/resources.ts', import.meta.url), 'utf8');
const urls = [...new Set([...src.matchAll(/'(https:\/\/[^']+)'/g)].map((m) => m[1]))];
let bad = 0;
const check = async (url) => {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(25000), headers: { 'user-agent': 'Mozilla/5.0 link-check' } });
    const title = ((await r.text()).match(/<title[^>]*>([^<]*)/i)?.[1] ?? '').trim().slice(0, 70);
    if (!r.ok) bad++;
    console.log(`${r.ok ? 'ok ' : 'BAD'} ${r.status} ${url} | ${title}`);
  } catch (e) { bad++; console.log(`BAD --- ${url} | ${e.message}`); }
};
for (let i = 0; i < urls.length; i += 8) await Promise.all(urls.slice(i, i + 8).map(check));
console.log(`${urls.length} links, ${bad} need a manual look`);
if (bad) process.exitCode = 1;
