<div align="center">

# 🎁 Wallet Wrapped

### Paste any wallet. We pull its live on-chain portfolio, quietly delete the scam airdrops, and turn what's left into a shareable year-in-review.

A zero-dependency static web app that reads any wallet's balances across 140+ chains via the
**[CoinStats wallet/DeFi API](https://coinstats.app/api/)** and tells its story Spotify-Wrapped style —
total value, top holdings, diversification grade, 24h mood, and your **investor archetype**.

[![Powered by CoinStats API](https://img.shields.io/badge/Powered%20by-CoinStats%20API-6f5cff?style=flat-square)](https://coinstats.app/api/)
![License: MIT](https://img.shields.io/badge/license-MIT-3cff8e?style=flat-square)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-ff4d8d?style=flat-square)
![Deploys to GitHub Pages](https://img.shields.io/badge/deploy-GitHub%20Pages-222?style=flat-square)

### 🌐 [**Live demo →**](https://aram8arakelyan.github.io/wallet-wrapped/)  ·  📊 Data by the [**CoinStats Crypto API**](https://coinstats.app/api/)

</div>

![Wallet Wrapped — total value slide](docs/preview.png)

---

## ✨ What it does

Paste a wallet address, pick a chain, and scroll through an animated story:

- 💰 **Total portfolio value** — a count-up of the wallet's real, de-spammed value.
- 🏆 **Biggest bag & top holdings** — ranked by USD value, with live logos, 24h change, and bars.
- 🧲 **The stuff we hid** — a count of the spam/scam airdrops we filtered out (and the *fake* dollar value they claimed). This is half the fun.
- 📊 **Diversification grade** — an A→F grade from a Herfindahl concentration index.
- 📈 **24h mood** — your bags, value-weighted, up or down on the day.
- 🃏 **Investor archetype** — Airdrop Magnet, Diamond-Hand Maxi, Stablecoin Boomer, Multichain Nomad… with a **downloadable share card**.

|                  Landing                  |               Top holdings                |              Share card               |
| :---------------------------------------: | :---------------------------------------: | :-----------------------------------: |
| ![Landing](docs/landing.png)              | ![Holdings](docs/holdings.png)            | ![Share card](docs/card.png)          |

## 🧹 The spam filter (why this isn't just a balance dump)

Real wallets are *flooded* with scam tokens. The demo wallet (vitalik.eth) returns **327 tokens** —
and its "biggest holding" by raw value is a junk token called **WHITE** claiming a fake **$676k**, with
a counterfeit **WETH** and **VNDC** right behind it.

Wallet Wrapped treats any holding that is **unranked or ranked worse than #5,000** on CoinStats as
likely spam: it's hidden from the headline, but counted and shown off ("we deleted 42 junk tokens
worth a fake $688k"). What's left is the *real* portfolio — ETH, ENS, OMG — instead of scam noise.
See [`computeWrapped()` in `assets/coinstats.js`](assets/coinstats.js).

## 🛟 How it works (and how your API key stays safe)

GitHub Pages is **static hosting** — there's no server to hide a key behind, and wallet data is
per-request (you type the address), so it can't be pre-baked. Instead the app uses **bring-your-own-key**:

```mermaid
flowchart LR
  A[Your browser] -->|"X-API-KEY (yours, kept in localStorage)"| B(CoinStats API)
  B -->|"wallet balances · 140+ chains"| A
  A --> C[computeWrapped: de-spam, rank, grade, archetype]
  C --> D[animated Wrapped story + downloadable card]
  E[(demo.json — baked once)] -.->|keyless demo| A
```

Your key and the address **never leave your browser** and never touch a server. The live **demo**
(vitalik.eth) is a snapshot baked into `demo.json` at build time, so anyone can try it without a key.

## 🚀 Run it locally

```bash
git clone https://github.com/Aram8Arakelyan/wallet-wrapped.git
cd wallet-wrapped
npm run serve            # static server on http://localhost:4321 — no install, zero deps
```

The site works immediately with the baked demo. To pull **live** wallets, paste your own CoinStats
key into the form (or regenerate the demo + chain list):

```bash
cp .env.example .env     # paste your key — get one at https://coinstats.app/api/
npm run demo             # rewrites demo.json (vitalik.eth) and chains.json
```

| Command | Does |
| --- | --- |
| `npm run serve` | Serves the static site at `http://localhost:4321` |
| `npm run demo`  | Refreshes `demo.json` + `chains.json` from the CoinStats API |

## ☁️ Deploy your own (free)

1. **Fork** this repo.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. Push (or run the **Deploy** workflow). It publishes the static files as-is — **no secrets required**,
   because the key is the visitor's own.

Your site goes live at `https://<your-username>.github.io/wallet-wrapped/`.

## 📊 Powered by the CoinStats API

Built entirely on the **[CoinStats Crypto API](https://coinstats.app/api/)** — grab a free key at
**[coinstats.app/api](https://coinstats.app/api/)**. Endpoints used:

| Data | Endpoint |
| --- | --- |
| Supported chains (dropdown) | `GET /wallet/blockchains` |
| Wallet token balances | `GET /wallet/balance?address={addr}&connectionId={chain}` |

Base URL: `https://openapiv1.coinstats.app`. The balance call costs ~40 credits; the free tier
includes 20,000/month. 📚 Full docs: <https://coinstats.app/api/>

## 🧰 Tech

Vanilla HTML + CSS + ES modules. **No frameworks, no build step, no dependencies.** The slides use
CSS scroll-snap + `IntersectionObserver` reveal, the bars and count-ups are hand-rolled, and the
share card is drawn to a `<canvas>` (text-only, so no cross-origin tainting). The same
`assets/coinstats.js` runs in Node (the demo generator) and the browser.

## ⚠️ Disclaimer

For fun and curiosity, **not financial advice**. Balances and prices are best-effort from a third-party
API and can be wrong; the spam heuristic is deliberately blunt. Always do your own research.

## 📄 License

[MIT](LICENSE) © Aram Arakelyan
