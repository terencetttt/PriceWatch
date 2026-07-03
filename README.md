# PriceWatch

**Watch any price. Trust the chain.**

PriceWatch is a decentralized application (dApp) on the [GenLayer](https://www.genlayer.com/) Bradbury Testnet that creates price alerts living entirely on-chain. The Intelligent Contract itself fetches live prices from the web — no oracle, no centralized alert service — and records every result permanently on the blockchain.

🔗 **Live app:** [price-watch-omega.vercel.app](https://price-watch-omega.vercel.app)

---

## Screenshots

### Create a watch
![PriceWatch home page](screenshots/home.png)

### Watches with live on-chain prices
![Watch cards with target hit](screenshots/watches.png)

---

## What it does

Pick something to watch — Bitcoin, Ethereum, Solana via one-click presets, or **any custom URL** with a price on it. Set a target price and a direction (above / below). Then:

1. Your watch is stored **on-chain** via a wallet transaction
2. When you trigger a check, the **contract itself fetches the live web page**
3. An **LLM extracts the current price** from the raw page content
4. **Validators reach consensus** on the result
5. The price is recorded on-chain — and if it crossed your target, the watch flips to **TARGET_HIT**, permanently and verifiably

## Why this needs GenLayer

Ordinary smart contracts are blind to the outside world — a Solidity contract cannot open a web page. It needs an oracle: a paid, centralized middleman that becomes the new single point of trust, and which only covers popular assets.

GenLayer's Intelligent Contracts have **native web access** (`gl.nondet.web.render`) and can run **LLM reasoning inside the contract** (`gl.nondet.exec_prompt`). PriceWatch uses both, with no oracle anywhere in the stack.

The key design decision is consensus on moving data: live prices tick between requests, so the leader and validators may fetch slightly different values seconds apart. Strict equality would deadlock forever. PriceWatch uses `gl.eq_principle.prompt_non_comparative` with criteria that **explicitly accept small price differences between validators** — enabling objective consensus on inherently non-deterministic data.

## Features

- **One-click crypto presets** — Bitcoin, Ethereum, Solana (CoinGecko API)
- **Watch anything** — paste any URL with a price; the AI reads the page
- **Above / below targets** — alert direction of your choice
- **TARGET_HIT detection** — permanent on-chain record when your price is reached
- **Defensive engineering** — failed fetches (rate limits, blocked pages, malformed output) degrade gracefully instead of crashing; a failed check preserves the last good price
- **Auto network switching** — connecting prompts the wallet to switch to (or add) the GenLayer network automatically

## On-chain details

| | |
|---|---|
| **Network** | GenLayer Bradbury Testnet |
| **Contract** | `0xD6e55a7F180de4606869a6dC8744ebfEc21535d6` |
| **Explorer** | [explorer-bradbury.genlayer.com](https://explorer-bradbury.genlayer.com/address/0xD6e55a7F180de4606869a6dC8744ebfEc21535d6) |

### Contract methods

- `create_watch(label, source_url, target_price, direction)` — create a price watch (write)
- `check_price(watch_id)` — fetch the live price, reach consensus, update the watch (write)
- `get_watch(id)`, `get_all_watches()`, `get_user_watches(owner)`, `get_count()` — views (JSON)

## Tech stack

- **Smart contract:** Python Intelligent Contract on GenLayer
- **Frontend:** Vue 3 + TypeScript + Vite
- **Chain interaction:** genlayer-js v1.1.8
- **Wallet:** Rabby / MetaMask (EVM)
- **Hosting:** Vercel

## Running locally

```bash
npm install
npm run dev
```

The app expects a `VITE_CONTRACT_ADDRESS` environment variable pointing at the deployed contract (a `.env` with the current testnet address is included). You'll need an EVM wallet connected to the GenLayer network to create watches or trigger price checks — the app offers to add/switch the network automatically on connect.

---

*Built on GenLayer — Intelligent Contracts with native web access and on-chain AI consensus.*
