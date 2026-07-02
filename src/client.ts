import { createClient } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import { TransactionStatus } from 'genlayer-js/types'
import { ref } from 'vue'

// Your deployed PriceWatch contract on GenLayer (via Studio network)
export const CONTRACT_ADDRESS =
  (import.meta as any).env?.VITE_CONTRACT_ADDRESS ||
  '0xD6e55a7F180de4606869a6dC8744ebfEc21535d6'

export const walletAddress = ref<string>('')
export const isConnected = ref<boolean>(false)

let client: any = null

function getEthereum(): any {
  return (window as any).ethereum || null
}

export function shortAddress(a: string): string {
  if (!a) return ''
  return a.slice(0, 6) + '…' + a.slice(-4)
}

function buildClient(account?: string) {
  const cfg: any = { chain: studionet }
  if (account) cfg.account = account as any
  client = createClient(cfg)
  return client
}

// Ask the wallet to switch to the GenLayer Studio network (add it if missing).
// This prevents "chainId should be same as current chainId" errors.
async function ensureCorrectNetwork(): Promise<void> {
  const eth = getEthereum()
  if (!eth) return
  const chain: any = studionet as any
  const chainIdHex = '0x' + Number(chain.id).toString(16)

  try {
    await eth.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainIdHex }],
    })
  } catch (switchErr: any) {
    // 4902 = chain not added to the wallet yet
    if (switchErr && (switchErr.code === 4902 || String(switchErr.message || '').includes('4902'))) {
      const rpcUrls =
        (chain.rpcUrls && chain.rpcUrls.default && chain.rpcUrls.default.http) ||
        (chain.rpcUrls && chain.rpcUrls.public && chain.rpcUrls.public.http) ||
        []
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: chainIdHex,
          chainName: chain.name || 'GenLayer Studio',
          nativeCurrency: chain.nativeCurrency || { name: 'GEN', symbol: 'GEN', decimals: 18 },
          rpcUrls: rpcUrls.length ? rpcUrls : undefined,
          blockExplorerUrls: chain.blockExplorers?.default?.url ? [chain.blockExplorers.default.url] : undefined,
        }],
      })
      // try switching again after adding
      await eth.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: chainIdHex }],
      })
    } else {
      throw switchErr
    }
  }
}

export async function connectWallet(): Promise<string> {
  const eth = getEthereum()
  if (!eth) {
    throw new Error('No wallet found. Please install Rabby or MetaMask.')
  }
  const accounts: string[] = await eth.request({ method: 'eth_requestAccounts' })
  if (!accounts || accounts.length === 0) {
    throw new Error('No account selected.')
  }
  await ensureCorrectNetwork()
  walletAddress.value = accounts[0]
  isConnected.value = true
  buildClient(accounts[0])
  return accounts[0]
}

function ensureClient() {
  if (!client) buildClient(walletAddress.value || undefined)
  return client
}

// ---------- reads ----------

export async function readContract(functionName: string, args: any[] = []): Promise<any> {
  const c = ensureClient()
  const result = await c.readContract({
    address: CONTRACT_ADDRESS as any,
    functionName,
    args,
  })
  return result
}

export function parseJson<T = any>(raw: any, fallback: T): T {
  if (raw == null) return fallback
  if (typeof raw !== 'string') return raw as T
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

// ---------- writes ----------

export async function writeContract(
  functionName: string,
  args: any[] = [],
): Promise<any> {
  if (!isConnected.value) {
    await connectWallet()
  }
  // Make sure the wallet is on the right network before every write.
  await ensureCorrectNetwork()
  const c = ensureClient()
  const txHash = await c.writeContract({
    address: CONTRACT_ADDRESS as any,
    functionName,
    args,
    value: 0n,
  })
  const receipt = await c.waitForTransactionReceipt({
    hash: txHash,
    status: TransactionStatus.FINALIZED,
    retries: 200,
    interval: 5000,
  })
  return receipt
}
