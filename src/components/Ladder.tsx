import { clsx } from 'clsx'
import type { GameState } from '@/hooks/useGame'
import { ROOMS, ROOM_NAMES, fmtUsdc, multiplierLabel, payout } from '@/lib/game'

export function Ladder({ game, stake }: { game: GameState; stake: bigint }) {
  const { multipliers, run, projected, pending } = game
  const active = Boolean(run?.active)
  const shownStake = active && run ? run.stake : stake
  const lost = active && (pending?.status === 3 || pending?.status === 4)

  return (
    <section className="glass-card rounded-3xl p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>Prize ladder</h3>
        <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>Stake {fmtUsdc(shownStake)} USDC</span>
      </div>
      <ol className="mt-3 space-y-1.5">
        {Array.from({ length: ROOMS }, (_, i) => ROOMS - i).map((room) => {
          const bps = multipliers?.[room - 1]
          const reached = active && projected >= room
          const current = active && !lost && projected === room
          return (
            <li
              key={room}
              className={clsx('flex items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors', current ? 'font-semibold' : '')}
              style={{
                background: current ? 'var(--accent)' : reached ? 'rgba(26,128,71,0.1)' : 'rgba(255,255,255,0.45)',
                color: current ? 'white' : 'var(--ink)',
                border: current ? '1px solid transparent' : '1px solid rgba(18,45,69,0.06)',
              }}
            >
              <span className="flex items-center gap-2">
                <span className="mono w-4 text-xs tabular-nums opacity-60">{room}</span>
                <span>{ROOM_NAMES[room - 1]}</span>
              </span>
              <span className="flex items-center gap-3 tabular-nums">
                <span className="text-xs opacity-60">{bps !== undefined ? multiplierLabel(bps) : '...'}</span>
                <span className="display w-20 text-right font-bold">{bps !== undefined ? fmtUsdc(payout(shownStake, bps)) : '...'}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
