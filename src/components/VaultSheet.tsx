import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, X } from 'lucide-react'
import { clsx } from 'clsx'
import { TxBanner } from './TxBanner'
import type { GameState } from '@/hooks/useGame'
import { VAULT_CHIPS, fmtUsdc } from '@/lib/game'
import { parseUsdc } from '@/onchain-money'

function parseAmount(value: string): bigint | undefined {
  if (!/^\d*\.?\d{0,6}$/.test(value) || value === '' || value === '.') return undefined
  try {
    const raw = parseUsdc(value)
    return raw > 0n ? raw : undefined
  } catch {
    return undefined
  }
}

export function VaultSheet({ game, open, onClose }: { game: GameState; open: boolean; onClose: () => void }) {
  const { usdcBalance, allowance, tx, actions, isConnected } = game
  const [value, setValue] = useState('5')
  const amount = parseAmount(value)
  const busy = tx.status === 'signing' || tx.status === 'confirming'

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  let label = 'Enter an amount'
  let disabled = true
  let run: () => void = () => undefined
  if (!isConnected) {
    label = 'Connect your wallet first'
  } else if (amount !== undefined) {
    if (usdcBalance !== undefined && usdcBalance < amount) {
      label = 'Not enough USDC'
    } else if (allowance !== undefined && allowance < amount) {
      label = `Allow ${fmtUsdc(amount)} USDC`
      disabled = false
      run = () => void actions.approve(amount)
    } else {
      label = `Add ${fmtUsdc(amount)} USDC to the vault`
      disabled = false
      run = () => void actions.fundVault(amount)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Top up the vault"
            className="relative w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl"
            style={{ background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(40px) saturate(200%)', WebkitBackdropFilter: 'blur(40px) saturate(200%)' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1" style={{ background: 'var(--spectral)' }} />
            <div className="px-5 pb-6 pt-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="display text-xl font-bold" style={{ color: 'var(--ink)' }}>Top up the vault</h3>
                  <p className="mt-1 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
                    The vault pays every prize. Donations stay in the vault and nobody can withdraw them.
                  </p>
                </div>
                <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-full hover:bg-black/5">
                  <X className="size-5" />
                </button>
              </div>

              <div className="glass-inner mt-4 rounded-2xl p-4">
                <input
                  inputMode="decimal"
                  value={value}
                  onChange={(e) => {
                    const next = e.target.value.replace(/[^0-9.]/g, '')
                    if (/^\d*\.?\d*$/.test(next)) setValue(next)
                  }}
                  placeholder="0.00"
                  aria-label="Amount in USDC"
                  className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:text-slate-300"
                  style={{ color: 'var(--ink)' }}
                />
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--subtle)' }}>USDC</span>
                  <button
                    type="button"
                    disabled={usdcBalance === undefined}
                    onClick={() => usdcBalance !== undefined && setValue(fmtUsdc(usdcBalance))}
                    className="text-xs font-semibold disabled:opacity-40"
                    style={{ color: 'var(--accent-hover)' }}
                  >
                    {usdcBalance !== undefined ? `Balance: ${fmtUsdc(usdcBalance)} · Max` : 'Balance unavailable'}
                  </button>
                </div>
              </div>

              <div className="mt-3 flex gap-2">
                {VAULT_CHIPS.map((c) => (
                  <button
                    key={c.toString()}
                    type="button"
                    onClick={() => setValue(fmtUsdc(c).replace(/\.00$/, ''))}
                    className={clsx('glass-pill min-h-11 flex-1 rounded-full text-sm font-semibold tabular-nums transition active:scale-[0.98]')}
                    style={{ color: 'var(--ink)' }}
                  >
                    {fmtUsdc(c).replace(/\.00$/, '')}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={disabled || busy}
                onClick={run}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-white transition hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                style={{ background: 'var(--accent)' }}
              >
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> {tx.status === 'signing' ? 'Confirm in wallet...' : 'Confirming on Arc Testnet...'}
                  </>
                ) : (
                  label
                )}
              </button>
              <div className="mt-3">
                <TxBanner game={game} />
              </div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
