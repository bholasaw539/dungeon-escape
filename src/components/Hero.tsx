import { ConnectKitButton } from 'connectkit'
import { DoorOpen, Skull, Wallet, Trophy } from 'lucide-react'
import { Door } from './Door'
import type { GameState } from '@/hooks/useGame'
import { DOORS, ROOMS, multiplierLabel } from '@/lib/game'

const STEPS = [
  { icon: DoorOpen, title: 'Pick a door', body: 'Every room has three doors. One hides a trap.' },
  { icon: Trophy, title: 'Press on or cash out', body: 'Each cleared room raises your prize. Leave any time.' },
  { icon: Skull, title: 'Hit a trap, lose the stake', body: 'Clear all seven rooms for the top prize.' },
]

export function Hero({ game }: { game: GameState }) {
  const top = game.multipliers?.[ROOMS - 1]

  return (
    <section className="chamber rounded-[28px] px-5 pb-7 pt-8 sm:px-10">
      <div className="relative z-10 mx-auto max-w-lg text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-200/70">Onchain adventure on Arc Testnet</p>
        <h2 className="display mt-2 text-4xl font-bold text-white sm:text-5xl text-balance">Escape the dungeon with a bigger bag</h2>
        <p className="mx-auto mt-3 max-w-md text-sm text-slate-300 text-pretty">
          Stake USDC, cross seven rooms, and decide when to walk out. {top !== undefined ? `The deepest room pays ${multiplierLabel(top)} your stake.` : ''}
        </p>
      </div>

      <div className="relative z-10 mx-auto mt-6 grid max-w-sm grid-cols-3 gap-3" aria-hidden>
        {DOORS.map((d) => (
          <Door key={d} index={d} state="idle" disabled onPick={() => undefined} />
        ))}
      </div>

      <div className="relative z-10 mx-auto mt-7 max-w-sm">
        <ConnectKitButton.Custom>
          {({ show }) => (
            <button
              type="button"
              onClick={show}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-200 text-sm font-bold text-stone-900 transition hover:scale-[1.02] active:scale-[0.98]"
            >
              <Wallet className="size-4" /> Connect wallet to enter
            </button>
          )}
        </ConnectKitButton.Custom>
      </div>

      <ul className="relative z-10 mx-auto mt-7 grid max-w-2xl gap-3 sm:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, body }) => (
          <li key={title} className="rounded-2xl p-4" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <Icon className="size-5 text-amber-200" strokeWidth={1.8} />
            <p className="display mt-2 text-sm font-bold text-white">{title}</p>
            <p className="mt-1 text-xs text-slate-300 text-pretty">{body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
