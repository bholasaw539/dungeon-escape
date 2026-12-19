import { useState } from 'react'
import { Coins, Flame, Loader2, Timer, Trophy } from 'lucide-react'
import { clsx } from 'clsx'
import { Door, type DoorState } from './Door'
import type { GameState } from '@/hooks/useGame'
import { DOORS, PENDING, ROOMS, ROOM_NAMES, fmtUsdc, multiplierLabel, payout } from '@/lib/game'

function Torch({ side }: { side: 'left' | 'right' }) {
  return (
    <div className={clsx('absolute top-5 hidden sm:block', side === 'left' ? 'left-5' : 'right-5')} aria-hidden>
      <div className="absolute -inset-6 rounded-full bg-amber-300/20 blur-2xl" />
      <Flame className="torch-flame relative size-8 text-amber-300" strokeWidth={1.6} />
      <div className="mx-auto mt-0.5 h-8 w-1.5 rounded-full bg-stone-600" />
    </div>
  )
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function Progress({ cleared, current }: { cleared: number; current: number }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`${cleared} of ${ROOMS} rooms cleared`}>
      {Array.from({ length: ROOMS }, (_, i) => (
        <span
          key={i}
          className={clsx('h-1.5 w-7 rounded-full transition-colors', i < cleared ? 'bg-amber-300' : i === current ? 'bg-amber-300/40' : 'bg-white/15')}
        />
      ))}
    </div>
  )
}

export function Chamber({ game }: { game: GameState }) {
  const { run, pending, multipliers, tx, block, actions } = game
  const [pickedDoor, setSelected] = useState<number | null>(null)
  const busy = tx.status === 'signing' || tx.status === 'confirming'
  // The pressed door only matters while its transaction is in flight.
  const selected = busy ? pickedDoor : null

  if (!run?.active) return null

  const status = pending?.status ?? PENDING.none
  const over = status === PENDING.trap || status === PENDING.expired
  const waiting = status === PENDING.waiting
  const safe = status === PENDING.safe
  const projected = run.cleared + (safe ? 1 : 0)
  const claimable = safe && projected === ROOMS
  const canPick = !over && !waiting && !claimable && !busy
  const roomNumber = over ? run.cleared + 1 : claimable ? ROOMS : projected + 1
  const roomName = ROOM_NAMES[Math.min(roomNumber, ROOMS) - 1]

  const cashNow = multipliers && projected > 0 ? payout(run.stake, multipliers[projected - 1]) : undefined
  const nextBps = multipliers && projected < ROOMS ? multipliers[projected] : undefined
  const nextPrize = nextBps !== undefined ? payout(run.stake, nextBps) : undefined

  const doorState = (d: number): DoorState => {
    if (over) return status === PENDING.trap && d === run.pendingDoor ? 'trap' : 'dim'
    if (waiting) return d === run.pendingDoor ? 'committed' : 'dim'
    if (selected !== null) return d === selected ? 'committed' : 'dim'
    if (claimable) return 'dim'
    return 'idle'
  }

  const blocksLeft = pending ? Number(pending.blocksLeft) : 0
  const secondsLeft = block.msPerBlock ? (blocksLeft * block.msPerBlock) / 1000 : undefined
  const urgent = safe && blocksLeft > 0 && blocksLeft < 60

  let headline = 'Pick a door. One of the three hides a trap.'
  if (over) headline = status === PENDING.expired ? 'The room sealed before you locked it in.' : 'The trap snaps shut.'
  else if (waiting) headline = 'Reading the torchlight...'
  else if (selected !== null && tx.status === 'signing') headline = 'Confirm in your wallet...'
  else if (selected !== null) headline = 'Sealing your choice on Arc Testnet...'
  else if (claimable) headline = 'You made it out. The top prize is yours.'
  else if (safe) headline = `Room ${projected} cleared. The trap was behind door ${pending?.trapDoor}.`
  else if (projected > 0) headline = 'Press on, or take your prize.'

  return (
    <section className="chamber rounded-[28px] px-4 pb-5 pt-5 sm:px-8 sm:pb-7 sm:pt-7" aria-live="polite">
      <Torch side="left" />
      <Torch side="right" />
      <div className="relative z-10 flex flex-col items-center text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-200/70">
          Room {Math.min(roomNumber, ROOMS)} of {ROOMS}
        </p>
        <h2 className="display mt-1 text-3xl font-bold text-white sm:text-4xl">{roomName}</h2>
        <div className="mt-3">
          <Progress cleared={projected} current={roomNumber - 1} />
        </div>
      </div>

      <div className="relative z-10 mx-auto mt-6 grid max-w-xl grid-cols-3 gap-3 sm:gap-6">
        {DOORS.map((d) => (
          <Door key={d} index={d} state={doorState(d)} disabled={!canPick} onPick={() => { setSelected(d); void actions.pick(d) }} />
        ))}
      </div>

      <p className="relative z-10 mt-5 min-h-6 text-center text-sm font-medium text-amber-50/90 text-pretty">
        {(waiting || busy) && <Loader2 className="mr-1.5 inline size-4 animate-spin align-[-3px]" />}
        {headline}
      </p>

      {safe && !claimable && (
        <div className={clsx('relative z-10 mx-auto mt-3 flex max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs', urgent ? 'urgent-pulse bg-rose-500/15 text-rose-100' : 'bg-white/8 text-slate-200')} style={{ background: urgent ? undefined : 'rgba(255,255,255,0.07)' }}>
          <span className="flex items-center gap-2">
            <Timer className="size-4 shrink-0" />
            <span className="text-pretty">
              {urgent ? 'Lock this room in now or it seals.' : 'Your next door or a cash out locks this room in.'}{' '}
              <span className="mono tabular-nums">{secondsLeft !== undefined ? formatClock(secondsLeft) : `${blocksLeft} blocks`}</span> left.
            </span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void actions.lockIn()}
            className="min-h-11 shrink-0 rounded-full border border-white/25 px-4 text-xs font-semibold text-white transition hover:bg-white/10 disabled:opacity-40"
          >
            Lock in
          </button>
        </div>
      )}

      {!over && (
        <div className="relative z-10 mx-auto mt-5 grid max-w-xl grid-cols-2 gap-3">
          <div className="rounded-2xl px-4 py-3" style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-300">Cash out now</p>
            <p className="display mt-0.5 text-2xl font-bold tabular-nums text-white">
              {cashNow !== undefined ? fmtUsdc(cashNow) : '0.00'} <span className="text-sm font-medium text-slate-300">USDC</span>
            </p>
          </div>
          <div className="rounded-2xl px-4 py-3" style={{ background: 'rgba(255,205,131,0.1)', border: '1px solid rgba(255,205,131,0.25)' }}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-200">{claimable ? 'Top prize' : 'Next room pays'}</p>
            <p className="display mt-0.5 text-2xl font-bold tabular-nums text-amber-100">
              {claimable && cashNow !== undefined ? fmtUsdc(cashNow) : nextPrize !== undefined ? fmtUsdc(nextPrize) : '...'}{' '}
              <span className="text-sm font-medium text-amber-200/80">{nextBps !== undefined && !claimable ? multiplierLabel(nextBps) : 'USDC'}</span>
            </p>
          </div>
        </div>
      )}

      {!over && (
        <div className="relative z-10 mx-auto mt-4 max-w-xl">
          {claimable ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void actions.cashOut()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-200 px-5 text-sm font-bold text-stone-900 transition hover:scale-[1.01] active:scale-[0.99] disabled:opacity-40"
            >
              <Trophy className="size-4" /> Claim the top prize
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || waiting || projected === 0}
              onClick={() => void actions.cashOut()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/20 px-5 text-sm font-semibold text-white transition hover:bg-white/10 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Coins className="size-4" />
              {projected === 0 ? 'Clear one room to unlock cash out' : `Cash out ${cashNow !== undefined ? fmtUsdc(cashNow) : ''} USDC`}
            </button>
          )}
        </div>
      )}

      {over && (
        <div className="relative z-10 mx-auto mt-4 max-w-md rounded-2xl px-4 py-4 text-center" style={{ background: 'rgba(186,43,76,0.16)', border: '1px solid rgba(186,43,76,0.4)' }}>
          <p className="display text-lg font-bold text-rose-100">
            {status === PENDING.expired ? 'Run lost' : `Trapped in room ${run.cleared + 1}`}
          </p>
          <p className="mt-1 text-xs text-rose-100/80 text-pretty">
            Your {fmtUsdc(run.stake)} USDC stake stays in the vault. Start a new run below.
          </p>
        </div>
      )}
    </section>
  )
}
