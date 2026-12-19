import { useQuery } from '@tanstack/react-query'
import { getAbiItem, type Address } from 'viem'
import { usePublicClient } from 'wagmi'
import { dungeonEscapeAbi } from '@/abi/dungeonEscape'
import { CHAIN_ID, DEPLOY_BLOCK, GAME_ADDRESS } from '@/lib/game'

export interface ActivityItem {
  player: Address
  runId: number
  roomsCleared: number
  payout: bigint
  outcome: number
  txHash: `0x${string}`
  blockNumber: bigint
  /** Stake of the run, read from its RunStarted event. Undefined if that event is older than the scan. */
  stake?: bigint
  /** Block time in unix seconds. */
  timestamp?: number
}

const runStarted = getAbiItem({ abi: dungeonEscapeAbi, name: 'RunStarted' })
const runEnded = getAbiItem({ abi: dungeonEscapeAbi, name: 'RunEnded' })
// Never scan from genesis: stop at the deploy block or a bounded lookback from head, whichever is later.
// The Arc Testnet RPC rejected a 10,000 block log range when measured and accepted 5,000, so scan in 5,000 block windows.
const WINDOW = 5_000n
const REFRESH_MS = 20_000

interface Scan {
  items: ActivityItem[]
  scannedTo: bigint
}
// The first fetch looks back a few windows; every later refresh only reads the blocks since the last scan,
// which keeps the request count (and rate-limit pressure) low.
const scans = new Map<string, Scan>()
const stakes = new Map<string, bigint>()
const blockTimes = new Map<bigint, number>()

export function useActivity(player?: Address, limit = 8) {
  const client = usePublicClient({ chainId: CHAIN_ID })
  const key = `${GAME_ADDRESS}:${player ?? 'all'}:${limit}`
  const initialWindows = player ? 10 : 3

  return useQuery({
    queryKey: ['activity', key],
    enabled: Boolean(client),
    refetchInterval: REFRESH_MS,
    queryFn: async (): Promise<ActivityItem[]> => {
      if (!client) return []
      const head = await client.getBlockNumber()
      const known = scans.get(key)

      const readWindow = async (fromBlock: bigint, toBlock: bigint) => {
        const args = player ? { player } : undefined
        // Both reads go out together and are batched into a single HTTP request.
        const [started, ended] = await Promise.all([
          client.getLogs({ address: GAME_ADDRESS, event: runStarted, args, fromBlock, toBlock }),
          client.getLogs({ address: GAME_ADDRESS, event: runEnded, args, fromBlock, toBlock }),
        ])
        for (const log of started) {
          stakes.set(`${log.args.player}:${log.args.runId}`, log.args.stake ?? 0n)
        }
        const mapped: ActivityItem[] = []
        for (const log of [...ended].reverse()) {
          mapped.push({
            player: log.args.player as Address,
            runId: Number(log.args.runId),
            roomsCleared: Number(log.args.roomsCleared),
            payout: log.args.payout ?? 0n,
            outcome: Number(log.args.outcome),
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
          })
        }
        return mapped
      }

      const enrich = async (items: ActivityItem[]): Promise<ActivityItem[]> => {
        const missing = [...new Set(items.filter((i) => !blockTimes.has(i.blockNumber)).map((i) => i.blockNumber))]
        await Promise.all(
          missing.map(async (blockNumber) => {
            try {
              const block = await client.getBlock({ blockNumber })
              blockTimes.set(blockNumber, Number(block.timestamp))
            } catch {
              // Leave the time blank rather than failing the whole list.
            }
          }),
        )
        return items.map((i) => ({
          ...i,
          stake: i.stake ?? stakes.get(`${i.player}:${i.runId}`),
          timestamp: i.timestamp ?? blockTimes.get(i.blockNumber),
        }))
      }

      try {
        if (known) {
          // Catch up on new blocks only, newest window first.
          const fresh: ActivityItem[] = []
          let toBlock = head
          while (toBlock > known.scannedTo) {
            const fromBlock = toBlock - WINDOW + 1n > known.scannedTo + 1n ? toBlock - WINDOW + 1n : known.scannedTo + 1n
            fresh.push(...(await readWindow(fromBlock, toBlock)))
            toBlock = fromBlock - 1n
          }
          const items = [...(await enrich(fresh)), ...known.items].slice(0, limit)
          scans.set(key, { items, scannedTo: head })
          return items
        }
        const found: ActivityItem[] = []
        let toBlock = head
        for (let i = 0; i < initialWindows && found.length < limit && toBlock >= DEPLOY_BLOCK; i++) {
          const fromBlock = toBlock - WINDOW + 1n > DEPLOY_BLOCK ? toBlock - WINDOW + 1n : DEPLOY_BLOCK
          found.push(...(await readWindow(fromBlock, toBlock)))
          toBlock = fromBlock - 1n
        }
        const items = await enrich(found.slice(0, limit))
        scans.set(key, { items, scannedTo: head })
        return items
      } catch (error) {
        // Keep showing what we already have if a refresh is rate limited.
        if (known) return known.items
        throw error
      }
    },
  })
}
