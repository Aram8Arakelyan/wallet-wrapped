#!/usr/bin/env node
// Fetches one iconic public wallet and bakes a `demo.json` so the live site has
// a working demo without anyone needing an API key. Run once, commit the result.
//   npm run demo
// Reads COINSTATS_API_KEY from .env (local) or the process env (CI).

import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fetchBalance, fetchBlockchains, computeWrapped } from '../assets/coinstats.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Vitalik Buterin's public address — iconic, busy, and great for a demo.
const DEMO = {
  address: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
  connectionId: 'ethereum',
  chainName: 'Ethereum',
  label: 'vitalik.eth',
};

// Minimal .env loader (zero deps). Real env vars win, so CI secrets always
// take precedence over a stray local file.
async function loadDotEnv() {
  try {
    const text = await readFile(join(ROOT, '.env'), 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (v) process.env[m[1]] = v;
    }
  } catch {
    /* no .env — use the real environment (CI) */
  }
}

await loadDotEnv();

const apiKey = process.env.COINSTATS_API_KEY;
if (!apiKey) {
  console.error('✗ Missing COINSTATS_API_KEY.');
  console.error('  Local: cp .env.example .env and paste your key.');
  console.error('  Get a free key at https://coinstats.app/api/');
  process.exit(1);
}

console.log(`⏳ Fetching ${DEMO.label} on ${DEMO.chainName}…`);
const raw = await fetchBalance(DEMO.address, DEMO.connectionId, apiKey);
console.log(`   ${raw.length} raw tokens returned`);

const wrapped = computeWrapped(raw, {
  address: DEMO.address,
  connectionId: DEMO.connectionId,
  chainName: DEMO.chainName,
  generatedAt: new Date().toISOString(),
});
wrapped.label = DEMO.label;
wrapped.isDemo = true;
// Keep the committed file small — the UI only needs the top holdings + aggregates.
wrapped.holdings = wrapped.holdings.slice(0, 25);

if (!wrapped.totalValue) {
  console.error('✗ Wallet came back empty — keeping the existing demo.json.');
  process.exit(1);
}

await writeFile(join(ROOT, 'demo.json'), JSON.stringify(wrapped, null, 2) + '\n');
console.log('✓ Wrote demo.json');
console.log(
  `  total=$${Math.round(wrapped.totalValue).toLocaleString()}  tokens=${wrapped.tokenCount}` +
    `  top=${wrapped.biggest?.symbol}  archetype=${wrapped.archetype.name}`,
);

// Bake the full chain list so the dropdown works offline without a key.
console.log('⏳ Fetching supported chains…');
const POPULAR = [
  'ethereum', 'binancesmartchain', 'solana', 'polygon', 'arbitrum', 'optimism',
  'base', 'avalanche', 'bitcoin', 'tron', 'cronos', 'fantom',
];
const chains = await fetchBlockchains(apiKey);
chains.sort((a, b) => {
  const ia = POPULAR.indexOf(a.connectionId), ib = POPULAR.indexOf(b.connectionId);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return a.name.localeCompare(b.name);
});
await writeFile(join(ROOT, 'chains.json'), JSON.stringify(chains, null, 2) + '\n');
console.log(`✓ Wrote chains.json (${chains.length} chains)`);
