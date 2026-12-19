import { AlertTriangle, Check, ExternalLink, Loader2, X } from 'lucide-react'
import type { GameState } from '@/hooks/useGame'
import { CHAIN_ID } from '@/lib/game'
import { buildTxExplorerUrl } from '@/onchain-facts'

export function TxBanner({ game }: { game: GameState }) {
  const { tx, actions } = game
  if (tx.status === 'idle') return null
  const url = tx.hash ? buildTxExplorerUrl(CHAIN_ID, tx.hash) : undefined

  const tone =
    tx.status === 'error'
      ? { bg: 'rgba(186,43,76,0.08)', border: 'rgba(186,43,76,0.28)', color: 'var(--danger)' }
      : tx.status === 'success'
        ? { bg: 'rgba(26,128,71,0.08)', border: 'rgba(26,128,71,0.25)', color: 'var(--success)' }
        : { bg: 'rgba(255,255,255,0.6)', border: 'var(--border)', color: 'var(--ink)' }

  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl px-4 py-3 text-sm" style={{ background: tone.bg, border: `1px solid ${tone.border}`, color: tone.color }}>
      <span className="mt-0.5 shrink-0">
        {(tx.status === 'signing' || tx.status === 'confirming') && <Loader2 className="size-4 animate-spin" />}
        {tx.status === 'success' && <Check className="size-4" />}
        {tx.status === 'error' && <AlertTriangle className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {tx.status === 'signing' && `${tx.label}: confirm in your wallet`}
          {tx.status === 'confirming' && `${tx.label}: confirming on Arc Testnet`}
          {tx.status === 'success' && `${tx.label}: confirmed`}
          {tx.status === 'error' && `${tx.label} failed`}
        </p>
        {tx.status === 'error' && <p className="mt-0.5 text-xs text-pretty">{tx.error}</p>}
        {url && tx.status !== 'error' && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium underline-offset-2 hover:underline" style={{ color: 'var(--accent-hover)' }}>
            View on explorer <ExternalLink className="size-3" />
          </a>
        )}
      </div>
      {(tx.status === 'success' || tx.status === 'error') && (
        <button type="button" onClick={actions.dismissTx} aria-label="Dismiss" className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5">
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}
