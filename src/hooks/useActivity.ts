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
}

const runEnded = getAbiItem({ abi: dungeonEscapeAbi, name: 'RunEnded' })
// Never scan from genesis: stop at the deploy block or a bounded lookback from head, whichever is later.
// The Arc Testnet RPC rejected a 10,000 block log range when measured and accepted 5,000, so scan in 5,000 block windows.
const WINDOW = 5_000n
const INITIAL_WINDOWS = 3
const REFRESH_MS = 20_000

interface Scan {
  items: ActivityItem[]
  scannedTo: bigint
}
// The first fetch looks back a few windows; every later refresh only reads the blocks since the last scan,
// which keeps the request count (and rate-limit pressure) low.
const scans = new Map<string, Scan>()

export function useActivity(player?: Address, limit = 8) {
  const client = usePublicClient({ chainId: CHAIN_ID })
  const key = `${GAME_ADDRESS}:${player ?? 'all'}`

  return useQuery({
    queryKey: ['activity', GAME_ADDRESS, player ?? 'all', limit],
    enabled: Boolean(client),
    refetchInterval: REFRESH_MS,
    queryFn: async (): Promise<ActivityItem[]> => {
      if (!client) return []
      const head = await client.getBlockNumber()
      const known = scans.get(key)
      const fresh: ActivityItem[] = []

      const readWindow = async (fromBlock: bigint, toBlock: bigint) => {
        const logs = await client.getLogs({
          address: GAME_ADDRESS,
          event: runEnded,
          args: player ? { player } : undefined,
          fromBlock,
          toBlock,
        })
        const mapped: ActivityItem[] = []
        for (const log of [...logs].reverse()) {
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

      try {
        if (known) {
          // Catch up on new blocks only, newest window first.
          let toBlock = head
          while (toBlock > known.scannedTo) {
            const fromBlock = toBlock - WINDOW + 1n > known.scannedTo + 1n ? toBlock - WINDOW + 1n : known.scannedTo + 1n
            fresh.push(...(await readWindow(fromBlock, toBlock)))
            toBlock = fromBlock - 1n
          }
          const items = [...fresh, ...known.items].slice(0, limit)
          scans.set(key, { items, scannedTo: head })
          return items
        }
        const items: ActivityItem[] = []
        let toBlock = head
        for (let i = 0; i < INITIAL_WINDOWS && items.length < limit && toBlock >= DEPLOY_BLOCK; i++) {
          const fromBlock = toBlock - WINDOW + 1n > DEPLOY_BLOCK ? toBlock - WINDOW + 1n : DEPLOY_BLOCK
          items.push(...(await readWindow(fromBlock, toBlock)))
          toBlock = fromBlock - 1n
        }
        const result = items.slice(0, limit)
        scans.set(key, { items: result, scannedTo: head })
        return result
      } catch (error) {
        // Keep showing what we already have if a refresh is rate limited.
        if (known) return known.items
        throw error
      }
    },
  })
}
