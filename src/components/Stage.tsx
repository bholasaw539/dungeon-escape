import { motion } from 'framer-motion'
import { Chamber } from './Chamber'
import { Hero } from './Hero'
import { Lobby } from './Lobby'
import { TxBanner } from './TxBanner'
import type { GameState } from '@/hooks/useGame'
import { CHAIN_NAME, PENDING } from '@/lib/game'

interface StageProps {
  game: GameState
  stake: bigint
  onStake: (stake: bigint) => void
  onOpenVault: () => void
}

const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.24, ease: [0.25, 0.1, 0.25, 1.0] as [number, number, number, number] },
}

export function Stage({ game, stake, onStake, onOpenVault }: StageProps) {
  const { isConnected, onWrongChain, run, pending, loading } = game

  if (!isConnected) {
    return (
      <motion.div {...fadeUp}>
        <Hero game={game} />
      </motion.div>
    )
  }

  if (onWrongChain) {
    return (
      <motion.section {...fadeUp} className="glass-card rounded-3xl p-6 text-center">
        <h2 className="display text-2xl font-bold" style={{ color: 'var(--ink)' }}>Switch to {CHAIN_NAME}</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          The dungeon lives on {CHAIN_NAME}. Switch networks in your wallet to continue.
        </p>
        <button
          type="button"
          onClick={() => void game.switchToArc()}
          className="mt-4 min-h-12 rounded-2xl px-6 text-sm font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98]"
          style={{ background: 'var(--accent)' }}
        >
          Switch to {CHAIN_NAME}
        </button>
      </motion.section>
    )
  }

  if (!run) {
    return (
      <div className="space-y-4" aria-busy={loading}>
        <div className="skeleton h-[420px] rounded-[28px]" />
        <div className="skeleton h-64 rounded-3xl" />
      </div>
    )
  }

  const lost = run.active && (pending?.status === PENDING.trap || pending?.status === PENDING.expired)

  return (
    <motion.div {...fadeUp} className="space-y-4">
      {run.active && <Chamber game={game} />}
      {(!run.active || lost) && <Lobby game={game} stake={stake} onStake={onStake} onOpenVault={onOpenVault} retry={lost} />}
      <TxBanner game={game} />
    </motion.div>
  )
}
