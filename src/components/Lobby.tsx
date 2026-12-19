import { useMemo } from 'react'
import { Loader2, ShieldCheck, Swords } from 'lucide-react'
import { clsx } from 'clsx'
import { Door } from './Door'
import type { GameState } from '@/hooks/useGame'
import { DOORS, ROOMS, STAKE_CHIPS, fmtUsdc, multiplierLabel, payout } from '@/lib/game'

interface LobbyProps {
  game: GameState
  stake: bigint
  onStake: (stake: bigint) => void
  onOpenVault: () => void
  /** True when a lost run is still on the books; entering closes it in the same transaction. */
  retry?: boolean
}

export function Lobby({ game, stake, onStake, onOpenVault, retry }: LobbyProps) {
  const { vault, multipliers, usdcBalance, allowance, tx, actions } = game
  const busy = tx.status === 'signing' || tx.status === 'confirming'
  const topBps = multipliers?.[ROOMS - 1]

  const chips = useMemo(
    () => (vault ? STAKE_CHIPS.filter((s) => s >= vault.minStake && s <= vault.maxStake) : STAKE_CHIPS),
    [vault],
  )
  const vaultNeeds = (s: bigint) => (topBps !== undefined ? payout(s, topBps) - s : undefined)
  const vaultCovers = (s: bigint) => {
    const need = vaultNeeds(s)
    return vault !== undefined && need !== undefined && vault.free >= need
  }
  const selected = chips.includes(stake) ? stake : (chips[0] ?? stake)
  const topPrize = topBps !== undefined ? payout(selected, topBps) : undefined

  let cta: { label: string; disabled: boolean; run: () => void; hint?: string }
  if (!vault || topBps === undefined) {
    cta = { label: 'Loading the dungeon...', disabled: true, run: () => undefined }
  } else if (vault.paused) {
    cta = { label: 'The dungeon is closed', disabled: true, run: () => undefined, hint: 'New runs are paused. You can still cash out an open run.' }
  } else if (!vaultCovers(selected)) {
    cta = { label: 'Top up the vault to play', disabled: false, run: onOpenVault, hint: 'The vault must be able to pay the top prize before a run can start.' }
  } else if (usdcBalance !== undefined && usdcBalance < selected) {
    cta = { label: 'Not enough USDC', disabled: true, run: () => undefined, hint: 'Use Get test USDC in the Arc Studio sidebar, then come back.' }
  } else if (allowance !== undefined && allowance < selected) {
    cta = { label: 'Allow USDC to play', disabled: false, run: () => void actions.approve(), hint: 'One-time permission so the dungeon can take your stake. Capped at 50 USDC.' }
  } else {
    cta = { label: `${retry ? 'Descend again' : 'Descend'} for ${fmtUsdc(selected)} USDC`, disabled: false, run: () => void actions.enter(selected) }
  }

  return (
    <div className="space-y-4">
      {!retry && (
        <section className="chamber rounded-[28px] px-4 pb-6 pt-6 sm:px-8">
          <div className="relative z-10 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-200/70">Seven rooms. Three doors each.</p>
            <h2 className="display mt-1 text-3xl font-bold text-white sm:text-4xl text-balance">The dungeon awaits</h2>
          </div>
          <div className="relative z-10 mx-auto mt-5 grid max-w-md grid-cols-3 gap-3 sm:gap-5" aria-hidden>
            {DOORS.map((d) => (
              <Door key={d} index={d} state="idle" disabled onPick={() => undefined} />
            ))}
          </div>
        </section>
      )}

      <section className="glass-card rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>Choose your stake</h3>
          {usdcBalance !== undefined && (
            <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
              Balance: {fmtUsdc(usdcBalance)} USDC
            </span>
          )}
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2">
          {chips.map((s) => {
            const covered = vaultCovers(s)
            const active = s === selected
            return (
              <button
                key={s.toString()}
                type="button"
                onClick={() => onStake(s)}
                disabled={busy}
                className={clsx(
                  'min-h-14 rounded-2xl px-2 py-2 text-center transition active:scale-[0.98] disabled:opacity-50',
                  active ? 'text-white' : 'glass-inner hover:bg-white/80',
                )}
                style={active ? { background: 'var(--accent)' } : { color: 'var(--ink)' }}
              >
                <span className="display block text-base font-bold tabular-nums">{fmtUsdc(s)}</span>
                <span className={clsx('block text-[10px] font-medium', active ? 'text-white/70' : '')} style={active ? undefined : { color: covered ? 'var(--subtle)' : 'var(--danger)' }}>
                  {covered ? 'USDC' : 'Vault low'}
                </span>
              </button>
            )
          })}
        </div>

        <dl className="glass-inner mt-4 space-y-2 rounded-2xl p-4 text-sm">
          <div className="flex justify-between"><dt style={{ color: 'var(--muted)' }}>Survive each room</dt><dd className="font-semibold tabular-nums">2 in 3</dd></div>
          <div className="flex justify-between"><dt style={{ color: 'var(--muted)' }}>First room cleared pays</dt><dd className="font-semibold tabular-nums">{multipliers ? multiplierLabel(multipliers[0]) : '...'}</dd></div>
          <div className="flex justify-between"><dt style={{ color: 'var(--muted)' }}>Top prize (all 7 rooms)</dt><dd className="display font-bold tabular-nums">{topPrize !== undefined ? `${fmtUsdc(topPrize)} USDC` : '...'}</dd></div>
        </dl>

        <button
          type="button"
          disabled={cta.disabled || busy}
          onClick={cta.run}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-white transition hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
          style={{ background: 'var(--accent)' }}
        >
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {tx.status === 'signing' ? 'Confirm in wallet...' : 'Confirming on Arc Testnet...'}
            </>
          ) : (
            <>
              <Swords className="size-4" /> {cta.label}
            </>
          )}
        </button>
        {cta.hint && !busy && <p className="mt-2 text-center text-xs text-pretty" style={{ color: 'var(--muted)' }}>{cta.hint}</p>}

        <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px]" style={{ color: 'var(--subtle)' }}>
          <ShieldCheck className="size-3.5" /> Prizes are paid from a vault nobody can withdraw from.
        </p>
      </section>
    </div>
  )
}
