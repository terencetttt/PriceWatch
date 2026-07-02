<template>
  <div class="app">
    <!-- animated background -->
    <div class="bg-grid"></div>
    <div class="bg-stars" ref="starsEl"></div>
    <div class="bg-glow"></div>

    <!-- top bar -->
    <header class="nav">
      <div class="brand">
        <div class="brand-mark">P</div>
        <span class="brand-name">Price<span class="accent">Watch</span></span>
      </div>
      <button v-if="!isConnected" class="wallet-btn" @click="onConnect">
        Connect Wallet
      </button>
      <div v-else class="wallet-pill">
        <span class="dot"></span>{{ shortAddress(walletAddress) }}
      </div>
    </header>

    <main class="wrap">
      <!-- hero -->
      <section class="hero">
        <div class="tagline">ON-CHAIN PRICE ALERTS</div>
        <h1 class="title">Watch any price.<br /><span class="accent">Trust the chain.</span></h1>
        <p class="sub">A contract that checks real prices from the live web and records them on-chain — forever, verifiable, no oracle.</p>
      </section>

      <!-- create watch -->
      <section class="card create-card">
        <div class="card-head">
          <span class="card-title">Create a watch</span>
          <div class="preset-row">
            <button class="preset" @click="applyPreset('bitcoin')">Bitcoin</button>
            <button class="preset" @click="applyPreset('ethereum')">Ethereum</button>
            <button class="preset" @click="applyPreset('solana')">Solana</button>
          </div>
        </div>

        <div class="field">
          <label>What to watch</label>
          <input v-model="form.label" type="text" placeholder="e.g. Bitcoin, or a product name" />
        </div>

        <div class="field">
          <label>Price source URL</label>
          <input v-model="form.source_url" type="text" placeholder="https://api.coingecko.com/..." />
          <span class="hint">Crypto presets fill this automatically. Or paste any page/API URL with a price.</span>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Target price (USD)</label>
            <input v-model="form.target_price" type="text" placeholder="e.g. 100000" />
          </div>
          <div class="field">
            <label>Alert when price is</label>
            <div class="toggle">
              <button :class="['toggle-btn', form.direction === 'below' ? 'on' : '']" @click="form.direction = 'below'">Below ↓</button>
              <button :class="['toggle-btn', form.direction === 'above' ? 'on' : '']" @click="form.direction = 'above'">Above ↑</button>
            </div>
          </div>
        </div>

        <div v-if="error" class="error">{{ error }}</div>

        <button class="primary" :disabled="creating" @click="onCreate">
          <span v-if="creating" class="spin"></span>
          {{ creating ? 'Creating on-chain…' : '+ Create watch' }}
        </button>
      </section>

      <!-- watches -->
      <section class="watches">
        <div class="watches-head">
          <span class="card-title">All watches</span>
          <button class="ghost" :disabled="loading" @click="loadWatches">
            {{ loading ? 'Loading…' : '↻ Refresh' }}
          </button>
        </div>

        <div v-if="loading && watches.length === 0" class="empty">Loading watches from chain…</div>
        <div v-else-if="watches.length === 0" class="empty">No watches yet. Create the first one above.</div>

        <div v-else class="grid">
          <div
            v-for="w in watches"
            :key="w.id"
            :class="['watch', w.status === 'TARGET_HIT' ? 'hit' : '']"
          >
            <div class="watch-top">
              <span class="watch-label">{{ w.label }}</span>
              <span :class="['badge', w.status === 'TARGET_HIT' ? 'badge-hit' : 'badge-watch']">
                {{ w.status === 'TARGET_HIT' ? 'TARGET HIT' : 'WATCHING' }}
              </span>
            </div>

            <div class="watch-price">
              <span v-if="w.last_price && w.last_price !== '-1' && w.last_price !== ''">
                ${{ formatPrice(w.last_price) }}
              </span>
              <span v-else class="no-price">—</span>
            </div>
            <div class="watch-target">
              Target: ${{ formatPrice(w.target_price) }} · {{ w.direction }}
            </div>

            <div class="bar">
              <div class="bar-fill" :style="{ width: progressPct(w) + '%' }"></div>
            </div>

            <button class="check-btn" :disabled="checkingId === w.id" @click="onCheck(w.id)">
              <span v-if="checkingId === w.id" class="spin small"></span>
              {{ checkingId === w.id ? 'Checking price…' : 'Check price now' }}
            </button>
          </div>
        </div>
      </section>

      <footer class="foot">
        Built on GenLayer Bradbury Testnet · Contract
        <a :href="explorerUrl" target="_blank" class="foot-link">{{ shortAddress(contractAddress) }}</a>
      </footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import {
  connectWallet, walletAddress, isConnected, shortAddress,
  readContract, writeContract, parseJson, CONTRACT_ADDRESS,
} from './client'

const contractAddress = CONTRACT_ADDRESS
const explorerUrl = 'https://explorer-bradbury.genlayer.com/address/' + CONTRACT_ADDRESS

const starsEl = ref<HTMLElement | null>(null)

const form = ref({
  label: '',
  source_url: '',
  target_price: '',
  direction: 'below' as 'below' | 'above',
})

const watches = ref<any[]>([])
const loading = ref(false)
const creating = ref(false)
const checkingId = ref<string | null>(null)
const error = ref('')

const PRESETS: Record<string, { label: string; url: string }> = {
  bitcoin:  { label: 'Bitcoin',  url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd' },
  ethereum: { label: 'Ethereum', url: 'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd' },
  solana:   { label: 'Solana',   url: 'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd' },
}

function applyPreset(key: string) {
  const p = PRESETS[key]
  if (!p) return
  form.value.label = p.label
  form.value.source_url = p.url
}

function formatPrice(v: string): string {
  const n = Number(v)
  if (!isFinite(n) || n < 0) return '—'
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 })
}

function progressPct(w: any): number {
  if (w.status === 'TARGET_HIT') return 100
  const last = Number(w.last_price)
  const target = Number(w.target_price)
  if (!isFinite(last) || !isFinite(target) || last < 0 || target <= 0) return 8
  let pct: number
  if (w.direction === 'below') {
    // closer as last approaches target from above
    pct = target >= last ? 100 : (target / last) * 100
  } else {
    pct = last >= target ? 100 : (last / target) * 100
  }
  return Math.max(8, Math.min(100, pct))
}

async function onConnect() {
  error.value = ''
  try {
    await connectWallet()
    await loadWatches()
  } catch (e: any) {
    error.value = e?.message || 'Could not connect wallet.'
  }
}

async function onCreate() {
  error.value = ''
  if (!form.value.label.trim()) { error.value = 'Please enter what to watch.'; return }
  if (!form.value.source_url.trim()) { error.value = 'Please provide a price source URL (or pick a preset).'; return }
  if (!form.value.target_price.trim()) { error.value = 'Please enter a target price.'; return }

  creating.value = true
  try {
    await writeContract('create_watch', [
      form.value.label,
      form.value.source_url,
      form.value.target_price,
      form.value.direction,
    ])
    form.value.label = ''
    form.value.source_url = ''
    form.value.target_price = ''
    form.value.direction = 'below'
    await loadWatches()
  } catch (e: any) {
    error.value = e?.message || 'Could not create watch.'
  } finally {
    creating.value = false
  }
}

async function onCheck(id: string) {
  error.value = ''
  checkingId.value = id
  try {
    await writeContract('check_price', [String(id)])
    await loadWatches()
  } catch (e: any) {
    error.value = e?.message || 'Could not check price (it may take a while — try again).'
  } finally {
    checkingId.value = null
  }
}

async function loadWatches() {
  loading.value = true
  try {
    const raw = await readContract('get_all_watches', [])
    const list = parseJson<any[]>(raw, [])
    watches.value = Array.isArray(list) ? [...list].reverse() : []
  } catch (e: any) {
    error.value = e?.message || 'Could not load watches.'
  } finally {
    loading.value = false
  }
}

function makeStars() {
  const host = starsEl.value
  if (!host) return
  for (let i = 0; i < 60; i++) {
    const d = document.createElement('div')
    const sz = Math.random() * 2 + 1
    d.style.position = 'absolute'
    d.style.width = sz + 'px'
    d.style.height = sz + 'px'
    d.style.borderRadius = '50%'
    d.style.background = '#fff'
    d.style.top = Math.random() * 100 + '%'
    d.style.left = Math.random() * 100 + '%'
    d.style.opacity = '0.2'
    d.style.animation = `tw ${2 + Math.random() * 3}s ease-in-out ${Math.random() * 3}s infinite`
    host.appendChild(d)
  }
}

onMounted(() => {
  makeStars()
  loadWatches()
})
</script>

<style>
:root {
  --bg: #05070A;
  --accent: #00FF8C;
  --accent-dim: rgba(0, 255, 140, 0.12);
  --accent-bdr: rgba(0, 255, 140, 0.35);
  --text: #ffffff;
  --muted: #8a9099;
  --card: rgba(255, 255, 255, 0.03);
  --card-bdr: rgba(255, 255, 255, 0.08);
}

* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  background: var(--bg);
  color: var(--text);
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
}

.app { position: relative; min-height: 100vh; overflow-x: hidden; }

/* background */
.bg-grid {
  position: fixed; inset: 0; z-index: 0;
  background-image:
    linear-gradient(rgba(0,255,140,0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0,255,140,0.05) 1px, transparent 1px);
  background-size: 44px 44px;
  animation: drift 14s linear infinite;
}
.bg-stars { position: fixed; inset: 0; z-index: 0; }
.bg-glow {
  position: fixed; top: -160px; left: 50%; transform: translateX(-50%);
  width: 620px; height: 320px; z-index: 0;
  background: radial-gradient(ellipse at center, rgba(0,255,140,0.10), transparent 70%);
  pointer-events: none;
}
@keyframes drift { from { background-position: 0 0; } to { background-position: 44px 44px; } }
@keyframes tw { 0%,100% { opacity: 0.12; } 50% { opacity: 0.85; } }

/* nav */
.nav {
  position: relative; z-index: 2;
  display: flex; align-items: center; justify-content: space-between;
  padding: 20px 28px; max-width: 900px; margin: 0 auto;
}
.brand { display: flex; align-items: center; gap: 10px; }
.brand-mark {
  width: 32px; height: 32px; border-radius: 8px; background: var(--accent);
  color: var(--bg); font-weight: 800; font-size: 18px;
  display: flex; align-items: center; justify-content: center;
}
.brand-name { font-weight: 700; font-size: 18px; letter-spacing: -0.3px; }
.accent { color: var(--accent); }

.wallet-btn {
  background: var(--accent); color: var(--bg); border: none;
  font-weight: 700; font-size: 14px; padding: 10px 18px; border-radius: 9px;
  cursor: pointer; transition: transform .15s, box-shadow .15s;
}
.wallet-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(0,255,140,0.25); }
.wallet-pill {
  display: flex; align-items: center; gap: 8px;
  border: 1px solid var(--accent-bdr); color: var(--accent);
  padding: 8px 14px; border-radius: 9px; font-size: 13px; font-weight: 600;
}
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 8px var(--accent); }

/* layout */
.wrap { position: relative; z-index: 2; max-width: 900px; margin: 0 auto; padding: 20px 28px 60px; }

.hero { text-align: center; margin: 30px 0 40px; }
.tagline { font-size: 11px; letter-spacing: 3px; color: var(--accent); margin-bottom: 16px; }
.title { font-size: 44px; font-weight: 800; line-height: 1.05; letter-spacing: -1.5px; }
.sub { font-size: 15px; color: var(--muted); margin: 18px auto 0; max-width: 520px; line-height: 1.6; }

/* cards */
.card {
  background: var(--card); border: 1px solid var(--card-bdr);
  border-radius: 18px; padding: 24px; backdrop-filter: blur(10px);
}
.create-card { max-width: 620px; margin: 0 auto 44px; }
.card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; flex-wrap: wrap; gap: 12px; }
.card-title { font-size: 16px; font-weight: 700; }
.preset-row { display: flex; gap: 8px; }
.preset {
  background: var(--accent-dim); border: 1px solid var(--accent-bdr); color: var(--accent);
  font-size: 12px; font-weight: 600; padding: 6px 12px; border-radius: 8px; cursor: pointer;
  transition: background .15s;
}
.preset:hover { background: rgba(0,255,140,0.2); }

.field { margin-bottom: 16px; display: flex; flex-direction: column; }
.field label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; font-weight: 600; }
.field input {
  background: rgba(255,255,255,0.04); border: 1px solid var(--card-bdr);
  border-radius: 10px; padding: 12px 14px; color: var(--text); font-size: 14px; outline: none;
  transition: border-color .15s, box-shadow .15s;
}
.field input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-dim); }
.field input::placeholder { color: #555b63; }
.hint { font-size: 11px; color: #5a616b; margin-top: 6px; }
.field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }

.toggle { display: flex; gap: 6px; }
.toggle-btn {
  flex: 1; background: rgba(255,255,255,0.04); border: 1px solid var(--card-bdr);
  border-radius: 10px; padding: 12px; color: var(--muted); font-size: 13px; font-weight: 600; cursor: pointer;
  transition: all .15s;
}
.toggle-btn.on { background: var(--accent-dim); border-color: var(--accent); color: var(--accent); }

.primary {
  width: 100%; margin-top: 8px; background: var(--accent); color: var(--bg);
  border: none; font-weight: 700; font-size: 15px; padding: 14px; border-radius: 11px; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 8px;
  transition: transform .15s, box-shadow .15s;
}
.primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 8px 24px rgba(0,255,140,0.3); }
.primary:disabled { opacity: 0.7; cursor: default; }

.error {
  background: rgba(255,80,80,0.1); border: 1px solid rgba(255,80,80,0.3); color: #ff8080;
  font-size: 13px; padding: 10px 14px; border-radius: 10px; margin-bottom: 14px;
}

/* watches */
.watches-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; }
.ghost {
  background: transparent; border: 1px solid var(--card-bdr); color: var(--muted);
  font-size: 13px; padding: 8px 16px; border-radius: 9px; cursor: pointer; transition: all .15s;
}
.ghost:hover { border-color: var(--accent); color: var(--accent); }
.empty { text-align: center; color: var(--muted); padding: 40px; font-size: 14px; }

.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.watch {
  background: var(--card); border: 1px solid var(--card-bdr);
  border-radius: 16px; padding: 20px; transition: transform .15s, border-color .15s, box-shadow .15s;
}
.watch:hover { transform: translateY(-2px); border-color: var(--accent-bdr); }
.watch.hit { border-color: var(--accent); box-shadow: 0 0 30px rgba(0,255,140,0.15); }

.watch-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.watch-label { font-weight: 600; font-size: 15px; }
.badge { font-size: 10px; font-weight: 700; padding: 4px 10px; border-radius: 20px; letter-spacing: 0.5px; }
.badge-hit { background: var(--accent-dim); color: var(--accent); }
.badge-watch { background: rgba(255,255,255,0.06); color: var(--muted); }

.watch-price { font-size: 28px; font-weight: 800; letter-spacing: -1px; }
.no-price { color: #444b54; }
.watch-target { font-size: 12px; color: var(--muted); margin-top: 4px; }

.bar { height: 5px; background: rgba(255,255,255,0.07); border-radius: 3px; overflow: hidden; margin: 14px 0; }
.bar-fill { height: 100%; background: var(--accent); border-radius: 3px; transition: width .5s ease; }

.check-btn {
  width: 100%; background: rgba(255,255,255,0.04); border: 1px solid var(--card-bdr);
  color: var(--text); font-size: 13px; font-weight: 600; padding: 10px; border-radius: 9px; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 7px; transition: all .15s;
}
.check-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
.check-btn:disabled { opacity: 0.6; cursor: default; }

.foot { text-align: center; color: var(--muted); font-size: 12px; margin-top: 44px; }
.foot-link { color: var(--accent); text-decoration: none; }

.spin {
  width: 14px; height: 14px; border: 2px solid rgba(5,7,10,0.3); border-top-color: var(--bg);
  border-radius: 50%; animation: rot .7s linear infinite;
}
.spin.small { width: 12px; height: 12px; border-color: rgba(255,255,255,0.2); border-top-color: var(--accent); }
@keyframes rot { to { transform: rotate(360deg); } }

@media (max-width: 640px) {
  .title { font-size: 32px; }
  .grid { grid-template-columns: 1fr; }
  .field-row { grid-template-columns: 1fr; }
}
</style>
