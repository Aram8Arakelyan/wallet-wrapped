// Shared CoinStats wallet client + "Wrapped" analyzer.
// Runs unchanged in Node 18+ (scripts/make-demo.mjs) and in the browser (app.js).
// Uses only the global `fetch`.
//
// The analyzer (computeWrapped) is the brain: it turns a raw, messy wallet
// balance (hundreds of dust/spam tokens) into one normalized "wrapped" object
// the UI can tell a story from.

// Verified working for the wallet endpoints. `https://api.coinstats.app` also
// serves the same OpenAPI — swap this one line if you prefer that host.
export const BASE_URL = 'https://openapiv1.coinstats.app';

// Drop holdings worth less than this from the headline stats (keeps dust from
// drowning out the real portfolio). Counted separately for a fun slide.
export const DUST_USD = 1;

// Holdings ranked worse than this (or with no market-cap rank at all) are
// treated as likely spam/scam airdrops — wallets like Vitalik's are flooded
// with fake-priced tokens (e.g. a "WHITE" worth a bogus $676k). We hide them
// from the headline but surface the count, which is half the fun.
export const SPAM_RANK = 5000;

// Symbols we treat as "stable" for archetype detection.
const STABLES = new Set([
  'USDT', 'USDC', 'DAI', 'BUSD', 'TUSD', 'USDP', 'GUSD', 'FRAX', 'LUSD', 'USDD',
  'FDUSD', 'PYUSD', 'USDE', 'CRVUSD', 'USDS', 'USDL', 'EURC', 'EURT',
]);

// --- tiny helpers ----------------------------------------------------------

const num = (v) => {
  const n = typeof v === 'string' ? Number(v.replace(/,/g, '')) : Number(v);
  return Number.isFinite(n) ? n : 0;
};

async function get(path, apiKey, fetchImpl, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${BASE_URL}${path}`, {
      headers: { 'X-API-KEY': apiKey, accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status === 401) throw new Error('Invalid API key (401). Check your CoinStats key.');
    if (res.status === 429) throw new Error('Rate limited (429). Wait a moment and try again.');
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} (${path})`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// --- raw API calls ---------------------------------------------------------

/** List the chains CoinStats can read, e.g. {connectionId, name, icon, chain}. */
export async function fetchBlockchains(apiKey, opts = {}) {
  const fetchImpl = opts.fetch || globalThis.fetch;
  const raw = await get('/wallet/blockchains', apiKey, fetchImpl);
  const list = Array.isArray(raw) ? raw : raw?.result || raw?.data || [];
  return list
    .map((b) => ({
      connectionId: b.connectionId || b.id || b.chain,
      name: b.name || b.connectionId || 'Unknown',
      icon: b.icon || b.image || '',
      chain: b.chain || b.connectionId,
    }))
    .filter((b) => b.connectionId);
}

/**
 * Every token a wallet holds on one chain. value (USD) = amount * price.
 * Big wallets can be slow to compute server-side, so the timeout is generous
 * and one retry covers a cold first call.
 */
export async function fetchBalance(address, connectionId, apiKey, opts = {}) {
  const fetchImpl = opts.fetch || globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? 45000;
  const q = `address=${encodeURIComponent(address)}&connectionId=${encodeURIComponent(connectionId)}`;
  const path = `/wallet/balance?${q}`;
  let raw;
  try {
    raw = await get(path, apiKey, fetchImpl, timeoutMs);
  } catch (e) {
    if (opts.retried) throw e;
    raw = await fetchBalance(address, connectionId, apiKey, { ...opts, retried: true });
    return raw;
  }
  return Array.isArray(raw) ? raw : raw?.result || raw?.data || raw?.balances || [];
}

// --- normalize + analyze ---------------------------------------------------

export function normalizeHolding(h) {
  const amount = num(h.amount ?? h.balance);
  const price = num(h.price ?? h.priceUsd);
  const symbol = String(h.symbol || h.coinId || '').toUpperCase();
  return {
    coinId: h.coinId || h.id || symbol.toLowerCase(),
    symbol,
    name: h.name || h.symbol || 'Unknown',
    amount,
    price,
    value: amount * price,
    change24h: num(h.pCh24h ?? h.priceChange1d ?? h.priceChange24h),
    rank: h.rank ? num(h.rank) : null,
    icon: h.imgUrl || h.icon || h.image || '',
    chain: h.chain || h.connectionId || '',
    contractAddress: h.contractAddress || '',
    isStable: STABLES.has(symbol),
    isNative: !h.contractAddress,
  };
}

/** 0..1 Herfindahl index of portfolio concentration → a letter grade. */
function gradeDiversification(shares) {
  const hhi = shares.reduce((s, x) => s + x * x, 0);
  let grade, label;
  if (hhi < 0.15) { grade = 'A'; label = 'Highly diversified'; }
  else if (hhi < 0.3) { grade = 'B'; label = 'Diversified'; }
  else if (hhi < 0.5) { grade = 'C'; label = 'Moderately concentrated'; }
  else if (hhi < 0.75) { grade = 'D'; label = 'Concentrated'; }
  else { grade = 'F'; label = 'All eggs, one basket'; }
  return { grade, label, hhi };
}

/** Pick a fun investor archetype from the portfolio's shape. First match wins. */
function pickArchetype({ totalValue, stablePct, concentrationPct, biggest, tokenCount, change24hPct, chainCount, suspectCount }) {
  const rules = [
    [totalValue <= 0, { name: 'The Ghost', emoji: '👻', blurb: 'Nothing here but cobwebs and hope. A blank canvas!' }],
    [suspectCount >= 40, { name: 'Airdrop Magnet', emoji: '🧲', blurb: `Scammers adore you — ${suspectCount} junk tokens showed up uninvited.` }],
    [stablePct >= 0.6, { name: 'Stablecoin Boomer', emoji: '🏦', blurb: 'You like to sleep at night. Volatility is for other people.' }],
    [concentrationPct >= 0.75 && biggest?.isStable, { name: 'The Cash Hoarder', emoji: '💵', blurb: 'One giant stable stack. Dry powder, or just scared?' }],
    [concentrationPct >= 0.75, { name: 'Diamond-Hand Maxi', emoji: '💎', blurb: `It's ${biggest?.symbol || 'one coin'} or nothing. Conviction… or stubbornness.` }],
    [chainCount >= 4, { name: 'Multichain Nomad', emoji: '🧭', blurb: 'You bridge first and ask questions later. Home is everywhere.' }],
    [tokenCount >= 40, { name: 'The Airdrop Farmer', emoji: '🌾', blurb: 'A wallet of a thousand tokens. Half are dust, all are dreams.' }],
    [change24hPct <= -10, { name: 'Knife Catcher', emoji: '🔪', blurb: 'Down bad today, but you call it "buying the dip".' }],
    [change24hPct >= 10, { name: 'On a Heater', emoji: '🚀', blurb: 'Everything green today. Enjoy it while it lasts.' }],
    [concentrationPct >= 0.5, { name: 'The Conviction Bettor', emoji: '🎯', blurb: 'A clear favorite, with a few side bets. Focused.' }],
  ];
  for (const [cond, val] of rules) if (cond) return val;
  return { name: 'Balanced Builder', emoji: '⚖️', blurb: 'Spread out, steady, no single coin can ruin your week.' };
}

/**
 * Turn a raw /wallet/balance array into one normalized "wrapped" object.
 * @param {object[]} rawHoldings  array from fetchBalance()
 * @param {object} [meta] {address, connectionId, chainName, generatedAt}
 */
export function computeWrapped(rawHoldings, meta = {}) {
  const all = (rawHoldings || []).map(normalizeHolding).filter((h) => h.symbol);
  const valued = all.filter((h) => h.value > 0);
  const dust = valued.filter((h) => h.value < DUST_USD);
  const aboveDust = valued.filter((h) => h.value >= DUST_USD);

  // Spam = above-dust but unranked or ranked worse than SPAM_RANK (fake airdrops).
  const isSuspect = (h) => h.rank == null || h.rank > SPAM_RANK;
  const suspect = aboveDust.filter(isSuspect);
  const suspectValue = suspect.reduce((s, h) => s + h.value, 0);
  const real = aboveDust.filter((h) => !isSuspect(h)).sort((a, b) => b.value - a.value);

  // If the spam filter nukes everything (e.g. a wallet of only obscure tokens),
  // fall back to the best of what's above dust so the page still tells a story.
  const ranked = real.length ? real : aboveDust.sort((a, b) => b.value - a.value).slice(0, 10);

  const totalValue = ranked.reduce((s, h) => s + h.value, 0);
  const withPct = ranked.map((h) => ({ ...h, pct: totalValue ? h.value / totalValue : 0 }));

  // Chain breakdown.
  const chainMap = new Map();
  for (const h of withPct) {
    const c = chainMap.get(h.chain) || { chain: h.chain, value: 0 };
    c.value += h.value;
    chainMap.set(h.chain, c);
  }
  const chains = [...chainMap.values()]
    .map((c) => ({ ...c, pct: totalValue ? c.value / totalValue : 0 }))
    .sort((a, b) => b.value - a.value);

  const biggest = withPct[0] || null;
  const concentrationPct = biggest ? biggest.pct : 0;
  const stableValue = withPct.filter((h) => h.isStable).reduce((s, h) => s + h.value, 0);
  const stablePct = totalValue ? stableValue / totalValue : 0;
  const change24hPct = totalValue
    ? withPct.reduce((s, h) => s + h.value * (h.change24h / 100), 0) / totalValue * 100
    : 0;

  const movers = withPct.filter((h) => Number.isFinite(h.change24h) && h.change24h !== 0);
  const bestPerformer = movers.length ? movers.reduce((a, b) => (b.change24h > a.change24h ? b : a)) : null;
  const worstPerformer = movers.length ? movers.reduce((a, b) => (b.change24h < a.change24h ? b : a)) : null;

  const diversification = gradeDiversification(withPct.map((h) => h.pct));
  const archetype = pickArchetype({
    totalValue, stablePct, concentrationPct, biggest,
    tokenCount: ranked.length, change24hPct, chainCount: chains.length,
    suspectCount: suspect.length,
  });

  return {
    address: meta.address || '',
    connectionId: meta.connectionId || '',
    chainName: meta.chainName || meta.connectionId || '',
    generatedAt: meta.generatedAt || null,
    totalValue,
    tokenCount: ranked.length,
    dustCount: dust.length,
    suspectCount: suspect.length,
    suspectValue,
    spamCount: all.length - valued.length,
    rawTokenCount: all.length,
    holdings: withPct,
    top: withPct.slice(0, 8),
    biggest,
    concentrationPct,
    stableValue,
    stablePct,
    change24hPct,
    bestPerformer,
    worstPerformer,
    diversification,
    chains,
    chainCount: chains.length,
    archetype,
  };
}
