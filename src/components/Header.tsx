import { ConnectKitButton } from 'connectkit'
import { TokenUSDC } from '@web3icons/react'
import { Flame, Wallet } from 'lucide-react'
import type { GameState } from '@/hooks/useGame'
import { CHAIN_NAME, fmtUsdc } from '@/lib/game'

export function Header({ game }: { game: GameState }) {
  const { block, usdcBalance, onWrongChain, isConnected } = game

  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-2xl" style={{ background: 'var(--stone-900)', boxShadow: '0 6px 18px rgba(13,22,38,0.3)' }}>
          <Flame className="torch-flame size-6" style={{ color: 'var(--torch)' }} strokeWidth={1.8} />
        </div>
        <div>
          <h1 className="display text-xl font-bold leading-none" style={{ color: 'var(--ink)' }}>Dungeon Escape</h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>Stake USDC. Pick a door. Cash out in time.</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="glass-pill hidden items-center gap-2 rounded-full px-3 py-2 text-xs font-medium sm:flex" style={{ color: onWrongChain ? 'var(--danger)' : 'var(--ink-2)' }}>
          <span className="size-2 rounded-full" style={{ background: onWrongChain ? 'var(--danger)' : block.number !== undefined ? 'var(--success)' : 'var(--subtle)' }} />
          {onWrongChain ? 'Wrong network' : CHAIN_NAME}
          {block.number !== undefined && !onWrongChain && <span className="mono tabular-nums" style={{ color: 'var(--subtle)' }}>#{block.number.toString()}</span>}
        </span>

        {isConnected && usdcBalance !== undefined && (
          <span className="glass-pill flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>
            <TokenUSDC variant="branded" size={16} />
            {fmtUsdc(usdcBalance)}
          </span>
        )}

        <ConnectKitButton.Custom>
          {({ isConnected: connected, show, truncatedAddress }) => (
            <button
              type="button"
              onClick={show}
              className="flex min-h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98]"
              style={{ background: 'var(--accent)' }}
            >
              <Wallet className="size-4" />
              {connected ? truncatedAddress : 'Connect wallet'}
            </button>
          )}
        </ConnectKitButton.Custom>
      </div>
    </header>
  )
}
