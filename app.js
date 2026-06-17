// Wallet Wrapped — UI orchestration.
// Loads the chain list + demo from baked JSON, calls the CoinStats wallet API
// with the visitor's own key (BYOK), and renders the animated "wrapped" story.

import { fetchBalance, computeWrapped } from './assets/coinstats.js';

const $ = (sel) => document.querySelector(sel);
const KEY_STORE = 'ww_apikey';

const landing = $('#landing');
const wrappedEl = $('#wrapped');
const footer = $('#footer');
const loading = $('#loading');
const loadingText = $('#loadingText');
const form = $('#form');
const chainSel = $('#chain');
const addressInput = $('#address');
const keyInput = $('#apikey');
const formError = $('#formError');

// ---------- formatting helpers ----------
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
const fmtUSDfull = (n) => '$' + fmtInt(n);
function fmtUSDcompact(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + n.toFixed(0);
}
const fmtUSD = (n) => (Math.abs(n) >= 1e7 ? fmtUSDcompact(n) : fmtUSDfull(n));
const fmtPct = (n) => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shortAddr = (a) => (a && a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a || '');

// ---------- boot ----------
init();

async function init() {
  // restore saved key
  try {
    const saved = localStorage.getItem(KEY_STORE);
    if (saved) keyInput.value = saved;
  } catch {}

  // populate chains
  try {
    const chains = await fetch('./chains.json').then((r) => r.json());
    chainSel.innerHTML = chains
      .map((c) => `<option value="${esc(c.connectionId)}">${esc(c.name)}</option>`)
      .join('');
  } catch {
    chainSel.innerHTML = '<option value="ethereum">Ethereum</option>';
  }

  form.addEventListener('submit', onSubmit);
  $('#demoBtn').addEventListener('click', onDemo);
}

// ---------- actions ----------
async function onDemo() {
  setError('');
  showLoading('Summoning vitalik.eth…');
  try {
    const data = await fetch('./demo.json').then((r) => r.json());
    renderWrapped(data, { demo: true });
  } catch (e) {
    hideLoading();
    setError('Could not load the demo. Try again.');
  }
}

async function onSubmit(e) {
  e.preventDefault();
  setError('');
  const address = addressInput.value.trim();
  const connectionId = chainSel.value;
  const apiKey = keyInput.value.trim();
  const chainName = chainSel.options[chainSel.selectedIndex]?.text || connectionId;

  if (!address) return setError('Paste a wallet address first.');
  if (!apiKey) return setError('Enter your CoinStats API key — or try the vitalik.eth demo.');

  try {
    localStorage.setItem(KEY_STORE, apiKey);
  } catch {}

  showLoading('Reading the chain…');
  const ticker = rotateLoading(['Reading the chain…', 'Fetching balances…', 'Deleting the scam airdrops…', 'Counting the dust…', 'Wrapping it up…']);

  try {
    const raw = await fetchBalance(address, connectionId, apiKey);
    const data = computeWrapped(raw, { address, connectionId, chainName, generatedAt: new Date().toISOString() });
    clearInterval(ticker);
    if (!data.totalValue && !data.rawTokenCount) {
      hideLoading();
      return setError('No tokens found for that address on ' + chainName + '. Double-check the chain.');
    }
    renderWrapped(data, { demo: false });
  } catch (err) {
    clearInterval(ticker);
    hideLoading();
    setError(err.message || 'Something went wrong fetching that wallet.');
  }
}

// ---------- loading helpers ----------
function showLoading(msg) {
  loadingText.textContent = msg;
  loading.hidden = false;
}
function hideLoading() {
  loading.hidden = true;
}
function rotateLoading(msgs) {
  let i = 0;
  return setInterval(() => {
    i = (i + 1) % msgs.length;
    loadingText.textContent = msgs[i];
  }, 1400);
}
function setError(msg) {
  formError.textContent = msg;
  formError.hidden = !msg;
}

// ---------- render ----------
function renderWrapped(d, { demo }) {
  wrappedEl.innerHTML = buildSlides(d, demo);
  landing.hidden = true;
  loading.hidden = true;
  wrappedEl.hidden = false;
  footer.hidden = false;
  wrappedEl.scrollTop = 0;

  wireReveal();
  wireShare(d, demo);
}

function coinRow(h, max) {
  const w = max ? Math.max(3, (h.value / max) * 100) : 0;
  const icon = h.icon
    ? `<img src="${esc(h.icon)}" alt="" onerror="this.style.visibility='hidden'" />`
    : `<span style="width:26px"></span>`;
  return `
    <div class="coin">
      ${icon}
      <div class="meta">
        <div class="sym">${esc(h.symbol)} <span style="color:var(--muted);font-weight:500">${esc(h.name).slice(0, 22)}</span></div>
        <div class="bar"><i style="--w:${w}%"></i></div>
      </div>
      <div class="val">${fmtUSD(h.value)}<small>${(h.pct * 100).toFixed(1)}%</small></div>
    </div>`;
}

function buildSlides(d, demo) {
  const who = d.label || shortAddr(d.address) || 'this wallet';
  const top = d.top || [];
  const max = top.length ? top[0].value : 0;
  const up = d.change24hPct >= 0;
  const slides = [];

  // 1 — intro
  slides.push(`
    <section class="slide"><div class="inner">
      <p class="eyebrow">Wallet Wrapped</p>
      <h2>${esc(who)}</h2>
      <p class="note">${esc(d.chainName || '')} · ${demo ? 'demo wallet' : 'live snapshot'}</p>
    </div><div class="scrollhint">scroll ↓</div></section>`);

  // 2 — total value
  slides.push(`
    <section class="slide"><div class="inner">
      <p class="eyebrow">Total portfolio value</p>
      <div class="big" data-count="${d.totalValue}" data-format="usd">$0</div>
      <p class="note">across <b>${d.tokenCount}</b> real tokens on ${esc(d.chainName || 'chain')}</p>
    </div><div class="scrollhint">scroll ↓</div></section>`);

  // 3 — biggest bag
  if (d.biggest) {
    slides.push(`
      <section class="slide"><div class="inner">
        <p class="eyebrow">Your biggest bag</p>
        <h2>${esc(d.biggest.symbol)}</h2>
        <div class="big" style="font-size:clamp(2.4rem,9vw,4rem)" data-count="${d.biggest.value}" data-format="usd">$0</div>
        <p class="note">that's <b>${(d.concentrationPct * 100).toFixed(1)}%</b> of the whole portfolio</p>
      </div><div class="scrollhint">scroll ↓</div></section>`);
  }

  // 4 — top holdings
  if (top.length > 1) {
    slides.push(`
      <section class="slide"><div class="inner">
        <p class="eyebrow">Top holdings</p>
        <h2>The real portfolio</h2>
        <div class="coinlist">${top.slice(0, 6).map((h) => coinRow(h, max)).join('')}</div>
      </div><div class="scrollhint">scroll ↓</div></section>`);
  }

  // 5 — chain split (only if multi-chain)
  if (d.chainCount > 1) {
    const cmax = d.chains[0].value;
    slides.push(`
      <section class="slide"><div class="inner">
        <p class="eyebrow">Spread across chains</p>
        <h2>${d.chainCount} chains</h2>
        <div class="chainrow">${d.chains.slice(0, 6).map((c) => `
          <div class="chain">
            <div class="label"><span>${esc(c.chain || '—')}</span><span>${(c.pct * 100).toFixed(1)}%</span></div>
            <div class="track"><i style="--w:${Math.max(3, (c.value / cmax) * 100)}%"></i></div>
          </div>`).join('')}</div>
      </div><div class="scrollhint">scroll ↓</div></section>`);
  }

  // 6 — the stuff we hid (signature slide)
  slides.push(`
    <section class="slide"><div class="inner">
      <p class="eyebrow">The stuff we quietly deleted</p>
      <div class="big" data-count="${d.suspectCount}" data-format="int">0</div>
      <p class="note">
        suspected spam / scam tokens${d.suspectValue ? ` claiming a fake <b>${fmtUSD(d.suspectValue)}</b>` : ''}.
        ${d.dustCount ? `Plus <b>${d.dustCount}</b> dust tokens worth under $1.` : ''}
      </p>
    </div><div class="scrollhint">scroll ↓</div></section>`);

  // 7 — 24h mood
  slides.push(`
    <section class="slide"><div class="inner">
      <p class="eyebrow">Last 24 hours</p>
      <div class="big ${up ? 'pos' : 'neg'}" style="-webkit-background-clip:initial;background:none;color:${up ? 'var(--green)' : 'var(--red)'}" data-count="${d.change24hPct}" data-format="pct">0%</div>
      <p class="note">${up ? 'green day — your bags are up' : 'red day — your bags are down'} ${d.bestPerformer ? `· best: <b>${esc(d.bestPerformer.symbol)}</b> ${fmtPct(d.bestPerformer.change24h)}` : ''}</p>
    </div><div class="scrollhint">scroll ↓</div></section>`);

  // 8 — diversification grade
  slides.push(`
    <section class="slide"><div class="inner">
      <p class="eyebrow">Diversification</p>
      <div class="grade">${esc(d.diversification.grade)}</div>
      <h2>${esc(d.diversification.label)}</h2>
      <p class="note">top holding is ${(d.concentrationPct * 100).toFixed(0)}% of the bag</p>
    </div><div class="scrollhint">scroll ↓</div></section>`);

  // 9 — archetype + share card
  slides.push(`
    <section class="slide"><div class="inner">
      <p class="eyebrow">Your investor archetype</p>
      <div class="card" id="shareCard">
        <div class="emoji">${d.archetype.emoji}</div>
        <div class="arch">${esc(d.archetype.name)}</div>
        <div class="blurb">${esc(d.archetype.blurb)}</div>
        <div class="hr"></div>
        <div class="stat-row"><span>Wallet</span><span>${esc(who)}</span></div>
        <div class="stat-row"><span>Real value</span><span>${fmtUSD(d.totalValue)}</span></div>
        <div class="stat-row"><span>Top holding</span><span>${d.biggest ? esc(d.biggest.symbol) + ' · ' + (d.concentrationPct * 100).toFixed(0) + '%' : '—'}</span></div>
        <div class="stat-row"><span>Real tokens</span><span>${d.tokenCount}</span></div>
        <div class="stat-row"><span>Spam hidden</span><span>${d.suspectCount}</span></div>
        <div class="wm">wallet wrapped · data by CoinStats API</div>
      </div>
      <div class="sharebtns">
        <button class="btn primary" id="copyBtn">Copy summary 📋</button>
        <button class="btn ghost" id="imgBtn">Download image 🖼️</button>
        <button class="btn ghost" id="resetBtn">Wrap another ↺</button>
      </div>
    </div></section>`);

  return slides.join('');
}

// ---------- reveal + count-up ----------
function wireReveal() {
  const slides = wrappedEl.querySelectorAll('.slide');
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (en.isIntersecting && !en.target.classList.contains('in')) {
          en.target.classList.add('in');
          en.target.querySelectorAll('[data-count]').forEach(animateCount);
        }
      }
    },
    { root: wrappedEl, threshold: 0.55 },
  );
  slides.forEach((s) => io.observe(s));
}

function animateCount(el) {
  const target = parseFloat(el.dataset.count) || 0;
  const fmt = el.dataset.format;
  const dur = 1100;
  const t0 = performance.now();
  const sign = target < 0 ? '-' : fmt === 'pct' && target > 0 ? '+' : '';
  const abs = Math.abs(target);
  const render = (v) => {
    if (fmt === 'usd') return '$' + (abs >= 1e7 ? fmtUSDcompact(v).slice(1) : fmtInt(v));
    if (fmt === 'pct') return v.toFixed(2) + '%';
    return fmtInt(v);
  };
  function tick(now) {
    const t = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = sign + render(abs * eased);
    if (t < 1) requestAnimationFrame(tick);
    else el.textContent = sign + render(abs);
  }
  requestAnimationFrame(tick);
}

// ---------- share ----------
function wireShare(d, demo) {
  const who = d.label || shortAddr(d.address) || 'this wallet';
  $('#resetBtn')?.addEventListener('click', softReset);

  $('#copyBtn')?.addEventListener('click', async (e) => {
    const text =
      `${who} is a ${d.archetype.emoji} ${d.archetype.name}.\n` +
      `${fmtUSD(d.totalValue)} across ${d.tokenCount} real tokens on ${d.chainName}. ` +
      `Biggest bag: ${d.biggest ? d.biggest.symbol + ' (' + (d.concentrationPct * 100).toFixed(0) + '%)' : '—'}. ` +
      `Hid ${d.suspectCount} spam tokens.\n` +
      `🎁 Wallet Wrapped · data by the CoinStats API`;
    try {
      await navigator.clipboard.writeText(text);
      flash(e.target, 'Copied! ✓');
    } catch {
      flash(e.target, 'Copy failed');
    }
  });

  $('#imgBtn')?.addEventListener('click', (e) => {
    try {
      downloadCard(d, who);
      flash(e.target, 'Saved ✓');
    } catch {
      flash(e.target, 'Failed');
    }
  });
}

function flash(btn, msg) {
  const old = btn.textContent;
  btn.textContent = msg;
  btn.disabled = true;
  setTimeout(() => {
    btn.textContent = old;
    btn.disabled = false;
  }, 1500);
}

function softReset() {
  wrappedEl.hidden = true;
  footer.hidden = true;
  wrappedEl.innerHTML = '';
  landing.hidden = false;
  window.scrollTo({ top: 0 });
}

// Render the share card to a PNG (text-only → no cross-origin canvas taint).
function downloadCard(d, who) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');

  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#1a1030');
  g.addColorStop(0.5, '#2a1230');
  g.addColorStop(1, '#1a1226');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  // accent glow
  const glow = x.createRadialGradient(W / 2, 360, 40, W / 2, 360, 620);
  glow.addColorStop(0, 'rgba(255,77,141,0.30)');
  glow.addColorStop(1, 'rgba(255,77,141,0)');
  x.fillStyle = glow;
  x.fillRect(0, 0, W, 900);

  x.textAlign = 'center';
  x.fillStyle = '#a99fc4';
  x.font = '600 34px Inter, system-ui, sans-serif';
  x.fillText('WALLET WRAPPED', W / 2, 130);

  x.font = '300px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  x.fillText(d.archetype.emoji, W / 2, 470);

  x.fillStyle = '#f5f2fc';
  x.font = '900 84px Inter, system-ui, sans-serif';
  x.fillText(d.archetype.name, W / 2, 590);

  x.fillStyle = '#c9bfe6';
  x.font = '400 38px Inter, system-ui, sans-serif';
  wrapText(x, d.archetype.blurb, W / 2, 660, 900, 48);

  // stats block
  const rows = [
    ['Wallet', who],
    ['Real value', fmtUSD(d.totalValue)],
    ['Top holding', d.biggest ? `${d.biggest.symbol} · ${(d.concentrationPct * 100).toFixed(0)}%` : '—'],
    ['Real tokens', String(d.tokenCount)],
    ['Spam hidden', String(d.suspectCount)],
  ];
  let y = 880;
  x.font = '500 40px Inter, system-ui, sans-serif';
  for (const [k, v] of rows) {
    x.textAlign = 'left';
    x.fillStyle = '#a99fc4';
    x.fillText(k, 150, y);
    x.textAlign = 'right';
    x.fillStyle = '#f5f2fc';
    x.font = '700 40px Inter, system-ui, sans-serif';
    x.fillText(String(v).slice(0, 24), W - 150, y);
    x.font = '500 40px Inter, system-ui, sans-serif';
    y += 78;
  }

  x.textAlign = 'center';
  x.fillStyle = '#6f6690';
  x.font = '500 30px Inter, system-ui, sans-serif';
  x.fillText('data by the CoinStats API · coinstats.app/api', W / 2, H - 70);

  const a = document.createElement('a');
  a.download = `wallet-wrapped-${(who || 'wallet').replace(/[^\w.-]/g, '')}.png`;
  a.href = c.toDataURL('image/png');
  a.click();
}

function wrapText(ctx, text, cx, y, maxW, lh) {
  const words = String(text).split(' ');
  let line = '';
  const lines = [];
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  lines.forEach((ln, i) => ctx.fillText(ln, cx, y + i * lh));
}
