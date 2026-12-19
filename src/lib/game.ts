import type { Address } from 'viem'
import { arcTestnet } from 'viem/chains'
import { getUsdc, requireChain } from '@/onchain-facts'
import { formatUnitsFixed, parseUsdc, usdcDecimalsFor } from '@/onchain-money'

export const CHAIN_ID = arcTestnet.id
export const CHAIN_NAME = requireChain(CHAIN_ID).name
export const ROOMS = 7
export const DOORS = [1, 2, 3] as const
export const BPS = 10_000n

export const GAME_ADDRESS = import.meta.env.VITE_DUNGEON_ESCAPE_ADDRESS as Address
export const DEPLOY_BLOCK = BigInt((import.meta.env.VITE_DUNGEON_DEPLOY_BLOCK as string | undefined) ?? '0')

const usdcFact = getUsdc(CHAIN_ID)
if (!usdcFact) throw new Error(`USDC is not registered for chain ${CHAIN_ID}`)
export const USDC_ADDRESS = usdcFact.address as Address
export const USDC_DECIMALS = usdcDecimalsFor(CHAIN_ID)

export const STAKE_CHIPS: bigint[] = ['0.1', '0.25', '0.5', '1'].map((v) => parseUsdc(v))
export const ALLOWANCE_STEP = parseUsdc('50')
export const VAULT_CHIPS: bigint[] = ['5', '10', '20'].map((v) => parseUsdc(v))

export const ROOM_NAMES = [
  'Torch Hall',
  'Bone Crypt',
  'Flooded Vault',
  'Mirror Maze',
  'Lava Bridge',
  "Dragon's Hoard",
  'The Exit',
] as const

/** USDC base units to a trimmed string with at least 2 and at most 4 decimals. */
export function fmtUsdc(raw: bigint): string {
  const fixed = formatUnitsFixed(raw, USDC_DECIMALS, 4)
  const [whole, frac = ''] = fixed.split('.')
  let trimmed = frac.replace(/0+$/, '')
  if (trimmed.length < 2) trimmed = trimmed.padEnd(2, '0')
  return `${whole}.${trimmed}`
}

export function shortAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

export function payout(stake: bigint, bps: bigint): bigint {
  return (stake * bps) / BPS
}

export function multiplierLabel(bps: bigint): string {
  const whole = bps / BPS
  const hundredths = ((bps % BPS) * 100n) / BPS
  return `${whole}.${hundredths.toString().padStart(2, '0')}x`
}

export type PendingStatus = 0 | 1 | 2 | 3 | 4
export const PENDING = { none: 0, waiting: 1, safe: 2, trap: 3, expired: 4 } as const

export const OUTCOME_LABEL = ['Trapped', 'Cashed out', 'Escaped', 'Closed after idle', 'Refunded'] as const
