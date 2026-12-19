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
const MAX_WINDOWS = 6

export function useActivity(player?: Address, limit = 8) {
  const client = usePublicClient({ chainId: CHAIN_ID })

  return useQuery({
    queryKey: ['activity', GAME_ADDRESS, player ?? 'all', limit],
    enabled: Boolean(client),
    refetchInterval: 8000,
    queryFn: async (): Promise<ActivityItem[]> => {
      if (!client) return []
      const head = await client.getBlockNumber()
      const items: ActivityItem[] = []
      let toBlock = head
      for (let i = 0; i < MAX_WINDOWS && items.length < limit && toBlock >= DEPLOY_BLOCK; i++) {
        const fromBlock = toBlock - WINDOW + 1n > DEPLOY_BLOCK ? toBlock - WINDOW + 1n : DEPLOY_BLOCK
        try {
          const logs = await client.getLogs({
            address: GAME_ADDRESS,
            event: runEnded,
            args: player ? { player } : undefined,
            fromBlock,
            toBlock,
          })
          for (const log of [...logs].reverse()) {
            items.push({
              player: log.args.player as Address,
              runId: Number(log.args.runId),
              roomsCleared: Number(log.args.roomsCleared),
              payout: log.args.payout ?? 0n,
              outcome: Number(log.args.outcome),
              txHash: log.transactionHash,
              blockNumber: log.blockNumber,
            })
          }
        } catch {
          break
        }
        toBlock = fromBlock - 1n
      }
      return items.slice(0, limit)
    },
  })
}
