import { useCallback, useEffect, useRef, useState } from 'react'
import {
  useAccount,
  useBlockNumber,
  usePublicClient,
  useReadContract,
  useReadContracts,
  useSwitchChain,
  useWriteContract,
} from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi, zeroAddress, type Address, type Hash } from 'viem'
import { dungeonEscapeAbi } from '@/abi/dungeonEscape'
import { ALLOWANCE_STEP, CHAIN_ID, GAME_ADDRESS, ROOMS, USDC_ADDRESS, type PendingStatus } from '@/lib/game'
import { isUserRejection, parseGameError } from '@/lib/errors'

const game = { address: GAME_ADDRESS, abi: dungeonEscapeAbi, chainId: CHAIN_ID } as const

export interface RunView {
  active: boolean
  stake: bigint
  cleared: number
  pendingDoor: number
  pickBlock: bigint
  runId: number
}
export interface PendingView {
  status: PendingStatus
  trapDoor: number
  blocksLeft: bigint
}
export interface PlayerStats {
  runs: number
  escapes: number
  deepest: number
  wagered: bigint
  won: bigint
}
export interface Legend {
  player: Address
  payout: bigint
  rooms: number
  at: number
}
export interface VaultView {
  minStake: bigint
  maxStake: bigint
  free: bigint
  reserved: bigint
  paused: boolean
  totalRuns: bigint
  totalPaidOut: bigint
  totalEscapes: bigint
}
export type TxStatus = 'idle' | 'signing' | 'confirming' | 'success' | 'error'
export interface TxState {
  status: TxStatus
  label: string
  hash?: Hash
  error?: string
}

const IDLE: TxState = { status: 'idle', label: '' }

function useBlockClock() {
  const { data: blockNumber } = useBlockNumber({ chainId: CHAIN_ID, watch: { pollingInterval: 1000 } })
  const samples = useRef<{ n: number; t: number }[]>([])
  const [msPerBlock, setMsPerBlock] = useState<number | undefined>()

  useEffect(() => {
    if (blockNumber === undefined) return
    const n = Number(blockNumber)
    const list = samples.current
    if (list.length > 0 && list[list.length - 1].n === n) return
    list.push({ n, t: performance.now() })
    if (list.length > 30) list.shift()
    if (list.length >= 4) {
      const first = list[0]
      const last = list[list.length - 1]
      const delta = last.n - first.n
      if (delta > 0) setMsPerBlock((last.t - first.t) / delta)
    }
  }, [blockNumber])

  return { number: blockNumber, msPerBlock }
}

export function useGame() {
  const { address, chainId: walletChainId, isConnected } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const queryClient = useQueryClient()
  const block = useBlockClock()
  const [tx, setTx] = useState<TxState>(IDLE)

  const player: Address = address ?? zeroAddress

  const vaultReads = useReadContracts({
    contracts: [
      { ...game, functionName: 'minStake' },
      { ...game, functionName: 'maxStake' },
      { ...game, functionName: 'freeLiquidity' },
      { ...game, functionName: 'reservedPayouts' },
      { ...game, functionName: 'paused' },
      { ...game, functionName: 'totalRuns' },
      { ...game, functionName: 'totalPaidOut' },
      { ...game, functionName: 'totalEscapes' },
    ],
    query: { refetchInterval: 3000 },
  })

  const multiplierReads = useReadContracts({
    contracts: Array.from({ length: ROOMS }, (_, i) => ({
      ...game,
      functionName: 'multiplierBps' as const,
      args: [i + 1] as const,
    })),
    query: { staleTime: Infinity },
  })

  const playerReads = useReadContracts({
    contracts: [
      { ...game, functionName: 'runs', args: [player] },
      { ...game, functionName: 'pendingState', args: [player] },
      { ...game, functionName: 'stats', args: [player] },
      { address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [player], chainId: CHAIN_ID },
      { address: USDC_ADDRESS, abi: erc20Abi, functionName: 'allowance', args: [player, GAME_ADDRESS], chainId: CHAIN_ID },
    ],
    query: { enabled: Boolean(address), refetchInterval: 1500 },
  })

  const legendsRead = useReadContract({
    ...game,
    functionName: 'getLegends',
    query: { refetchInterval: 10_000 },
  })

  const v = vaultReads.data
  const vault: VaultView | undefined =
    v && v.every((r) => r.status === 'success')
      ? {
          minStake: v[0].result as bigint,
          maxStake: v[1].result as bigint,
          free: v[2].result as bigint,
          reserved: v[3].result as bigint,
          paused: v[4].result as boolean,
          totalRuns: v[5].result as bigint,
          totalPaidOut: v[6].result as bigint,
          totalEscapes: v[7].result as bigint,
        }
      : undefined

  const multipliers: bigint[] | undefined =
    multiplierReads.data && multiplierReads.data.every((r) => r.status === 'success')
      ? multiplierReads.data.map((r) => r.result)
      : undefined

  const p = playerReads.data
  const runTuple = p?.[0]?.status === 'success' ? p[0].result : undefined
  const run: RunView | undefined = runTuple
    ? {
        stake: runTuple[0],
        pickBlock: runTuple[1],
        runId: runTuple[3],
        cleared: runTuple[4],
        pendingDoor: runTuple[5],
        active: runTuple[6],
      }
    : undefined
  const pendingTuple = p?.[1]?.status === 'success' ? p[1].result : undefined
  const pending: PendingView | undefined = pendingTuple
    ? { status: pendingTuple[0] as PendingStatus, trapDoor: pendingTuple[1], blocksLeft: pendingTuple[2] }
    : undefined
  const statsTuple = p?.[2]?.status === 'success' ? p[2].result : undefined
  const stats: PlayerStats | undefined = statsTuple
    ? { runs: statsTuple[0], escapes: statsTuple[1], deepest: statsTuple[2], wagered: statsTuple[3], won: statsTuple[4] }
    : undefined
  const usdcBalance = p?.[3]?.status === 'success' ? (p[3].result) : undefined
  const allowance = p?.[4]?.status === 'success' ? (p[4].result) : undefined

  const legends: Legend[] = (legendsRead.data ?? [])
    .filter((l) => l.player !== zeroAddress)
    .map((l) => ({ player: l.player, payout: l.payout, rooms: l.rooms, at: l.at }))
    .sort((a, b) => (a.payout < b.payout ? 1 : a.payout > b.payout ? -1 : 0))

  const exec = useCallback(
    async (label: string, write: () => Promise<Hash>): Promise<boolean> => {
      if (!publicClient) return false
      try {
        setTx({ status: 'signing', label })
        if (walletChainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
        const hash = await write()
        setTx({ status: 'confirming', label, hash })
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error('Transaction reverted')
        setTx({ status: 'success', label, hash })
        await queryClient.invalidateQueries()
        return true
      } catch (error) {
        if (isUserRejection(error)) {
          setTx(IDLE)
        } else {
          setTx({ status: 'error', label, error: parseGameError(error) })
        }
        return false
      }
    },
    [publicClient, queryClient, switchChainAsync, walletChainId],
  )

  const approve = useCallback(
    (amount: bigint = ALLOWANCE_STEP) =>
      exec('Allowing USDC', () =>
        writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [GAME_ADDRESS, amount], chainId: CHAIN_ID }),
      ),
    [exec, writeContractAsync],
  )
  const enter = useCallback(
    (stake: bigint) => exec('Entering the dungeon', () => writeContractAsync({ ...game, functionName: 'enter', args: [stake] })),
    [exec, writeContractAsync],
  )
  const pick = useCallback(
    (door: number) => exec(`Opening door ${door}`, () => writeContractAsync({ ...game, functionName: 'pick', args: [door] })),
    [exec, writeContractAsync],
  )
  const cashOut = useCallback(
    () => exec('Cashing out', () => writeContractAsync({ ...game, functionName: 'cashOut' })),
    [exec, writeContractAsync],
  )
  const lockIn = useCallback(
    () => exec('Locking in your room', () => writeContractAsync({ ...game, functionName: 'settle', args: [player] })),
    [exec, writeContractAsync, player],
  )
  const fundVault = useCallback(
    (amount: bigint) => exec('Topping up the vault', () => writeContractAsync({ ...game, functionName: 'fundVault', args: [amount] })),
    [exec, writeContractAsync],
  )
  const dismissTx = useCallback(() => setTx(IDLE), [])

  const projected = run?.active ? run.cleared + (pending?.status === 2 ? 1 : 0) : 0

  return {
    address,
    isConnected,
    projected,
    onWrongChain: isConnected && walletChainId !== CHAIN_ID,
    switchToArc: () => switchChainAsync({ chainId: CHAIN_ID }),
    usdcBalance,
    allowance,
    vault,
    multipliers,
    run,
    pending,
    stats,
    legends,
    block,
    loading: vaultReads.isLoading || (isConnected && playerReads.isLoading),
    tx,
    actions: { approve, enter, pick, cashOut, lockIn, fundVault, dismissTx },
  }
}

export type GameState = ReturnType<typeof useGame>
