import { useState } from 'react'
import { ExternalLink, Landmark, ScrollText, Trophy } from 'lucide-react'
import { clsx } from 'clsx'
import type { GameState } from '@/hooks/useGame'
import { useActivity } from '@/hooks/useActivity'
import { CHAIN_ID, GAME_ADDRESS, OUTCOME_LABEL, ROOMS, fmtUsdc, shortAddress } from '@/lib/game'
import { buildAddressExplorerUrl, buildTxExplorerUrl } from '@/onchain-facts'

export function VaultCard({ game, onOpenVault }: { game: GameState; onOpenVault: () => void }) {
  const { vault } = game
  const total = vault ? vault.free + vault.reserved : 0n
  const freePct = vault && total > 0n ? Number((vault.free * 100n) / total) : 0

  return (
    <section className="glass-card rounded-3xl p-5">
      <div className="flex items-center gap-2">
        <Landmark className="size-4" style={{ color: 'var(--muted)' }} />
        <h3 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>The vault</h3>
      </div>
      {vault ? (
        <>
          <p className="mt-3 display text-3xl font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
            {fmtUsdc(vault.free)} <span className="text-base font-medium" style={{ color: 'var(--subtle)' }}>USDC free</span>
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full" style={{ background: 'rgba(18,45,69,0.08)' }} role="img" aria-label={`${freePct}% of the vault is unreserved`}>
            <div className="h-full rounded-full" style={{ width: `${freePct}%`, background: 'var(--success)' }} />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><dt style={{ color: 'var(--subtle)' }}>Reserved</dt><dd className="mt-0.5 font-semibold tabular-nums">{fmtUsdc(vault.reserved)}</dd></div>
            <div><dt style={{ color: 'var(--subtle)' }}>Paid out</dt><dd className="mt-0.5 font-semibold tabular-nums">{fmtUsdc(vault.totalPaidOut)}</dd></div>
            <div><dt style={{ color: 'var(--subtle)' }}>Escapes</dt><dd className="mt-0.5 font-semibold tabular-nums">{vault.totalEscapes.toString()}</dd></div>
          </dl>
        </>
      ) : (
        <div className="skeleton mt-3 h-16" />
      )}
      <button
        type="button"
        onClick={onOpenVault}
        className="glass-inner mt-4 min-h-11 w-full rounded-2xl text-sm font-semibold transition hover:bg-white/80 active:scale-[0.99]"
        style={{ color: 'var(--ink)' }}
      >
        Top up the vault
      </button>
      <p className="mt-2 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
        Every open run reserves its top prize, so winners can always be paid. Nobody can withdraw from the vault.
      </p>
    </section>
  )
}

export function StatsCard({ game }: { game: GameState }) {
  const { stats, isConnected } = game
  if (!isConnected) return null
  const net = stats ? stats.won - stats.wagered : 0n
  const netLabel = `${net >= 0n ? '+' : '-'}${fmtUsdc(net >= 0n ? net : -net)}`

  return (
    <section className="glass-card rounded-3xl p-5">
      <h3 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>Your expeditions</h3>
      {stats ? (
        <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
          {[
            ['Runs', stats.runs.toString()],
            ['Escapes', stats.escapes.toString()],
            ['Deepest', `${stats.deepest}/${ROOMS}`],
            ['Net USDC', netLabel],
          ].map(([label, value]) => (
            <div key={label} className="glass-inner rounded-2xl px-1 py-3">
              <dd className="display text-base font-bold tabular-nums" style={{ color: label === 'Net USDC' ? (net >= 0n ? 'var(--success)' : 'var(--danger)') : 'var(--ink)' }}>{value}</dd>
              <dt className="mt-0.5 text-[10px] font-medium" style={{ color: 'var(--subtle)' }}>{label}</dt>
            </div>
          ))}
        </dl>
      ) : (
        <div className="skeleton mt-3 h-16" />
      )}
    </section>
  )
}

export function Legends({ game }: { game: GameState }) {
  const { legends, address } = game
  return (
    <section className="glass-card rounded-3xl p-5">
      <div className="flex items-center gap-2">
        <Trophy className="size-4" style={{ color: 'var(--muted)' }} />
        <h3 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>Hall of Legends</h3>
      </div>
      {legends.length === 0 ? (
        <p className="mt-3 text-sm text-pretty" style={{ color: 'var(--muted)' }}>No legends yet. The first profitable cash out takes the top spot.</p>
      ) : (
        <ol className="mt-3 space-y-1.5">
          {legends.slice(0, 5).map((l, i) => {
            const you = address?.toLowerCase() === l.player.toLowerCase()
            return (
              <li key={`${l.player}-${l.at}-${i}`} className={clsx('flex items-center justify-between rounded-xl px-3 py-2 text-sm', you && 'font-semibold')} style={{ background: you ? 'rgba(133,177,237,0.2)' : 'rgba(255,255,255,0.45)' }}>
                <span className="flex items-center gap-2">
                  <span className="mono w-4 text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>{i + 1}</span>
                  <span className="mono text-xs">{shortAddress(l.player)}</span>
                  <span className="text-[11px]" style={{ color: 'var(--subtle)' }}>{l.rooms}/{ROOMS}</span>
                </span>
                <span className="display font-bold tabular-nums">{fmtUsdc(l.payout)}</span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

export function ActivityFeed({ game }: { game: GameState }) {
  const { address } = game
  const [tab, setTab] = useState<'mine' | 'all' | null>(null)
  // Show your own history first once a wallet is connected.
  const mine = Boolean(address) && (tab ? tab === 'mine' : true)
  const { data, isLoading } = useActivity(mine ? address : undefined, mine ? 15 : 8)
  // A trapped run only reaches the history once it is closed onchain (when you start a new run), so show it here meanwhile.
  const lostRun =
    mine && game.run?.active && (game.pending?.status === 3 || game.pending?.status === 4) ? game.run : undefined

  return (
    <section className="glass-card rounded-3xl p-5">
      <div className="flex items-center justify-between">
        <h3 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>{mine ? 'Your history' : 'Recent expeditions'}</h3>
        {address && (
          <div className="glass-inner flex rounded-full p-0.5 text-[11px] font-semibold">
            {[false, true].map((m) => (
              <button
                key={String(m)}
                type="button"
                onClick={() => setTab(m ? 'mine' : 'all')}
                className={clsx('min-h-8 rounded-full px-3 transition', mine === m ? 'text-white' : '')}
                style={mine === m ? { background: 'var(--accent)' } : { color: 'var(--muted)' }}
              >
                {m ? 'You' : 'Everyone'}
              </button>
            ))}
          </div>
        )}
      </div>
      {isLoading ? (
        <div className="skeleton mt-3 h-24" />
      ) : (!data || data.length === 0) && !lostRun ? (
        <p className="mt-3 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          {mine ? 'No finished runs found in the last few hours.' : 'No finished runs in the recent blocks yet.'}
        </p>
      ) : (
        <ul className="mt-3 max-h-96 space-y-1.5 overflow-y-auto pr-1">
          {lostRun && (
            <li className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs" style={{ background: 'rgba(186,43,76,0.08)' }}>
              <span className="min-w-0">
                <span className="block font-semibold" style={{ color: 'var(--ink)' }}>Trapped · room {lostRun.cleared + 1}</span>
                <span className="mt-0.5 block tabular-nums" style={{ color: 'var(--subtle)' }}>
                  Stake {fmtUsdc(lostRun.stake)} USDC · saved to history when you start a new run
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums" style={{ color: 'var(--danger)' }}>-{fmtUsdc(lostRun.stake)}</span>
            </li>
          )}
          {(data ?? []).map((a) => {
            const net = a.stake !== undefined ? a.payout - a.stake : undefined
            const positive = net !== undefined ? net > 0n : a.payout > 0n
            const neutral = net === 0n
            const amount =
              net === undefined
                ? a.payout > 0n ? `+${fmtUsdc(a.payout)}` : 'Lost'
                : net > 0n ? `+${fmtUsdc(net)}` : net === 0n ? '0.00' : `-${fmtUsdc(-net)}`
            const when = a.timestamp
              ? new Date(a.timestamp * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
              : undefined
            return (
              <li key={`${a.txHash}-${a.runId}`} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs" style={{ background: 'rgba(255,255,255,0.45)' }}>
                <span className="min-w-0">
                  <span className="block font-semibold" style={{ color: 'var(--ink)' }}>
                    {!mine && <span className="mono mr-2 font-normal">{shortAddress(a.player)}</span>}
                    {OUTCOME_LABEL[a.outcome] ?? 'Finished'} · {a.outcome === 0 ? `room ${a.roomsCleared + 1}` : `${a.roomsCleared}/${ROOMS} rooms`}
                  </span>
                  <span className="mt-0.5 block tabular-nums" style={{ color: 'var(--subtle)' }}>
                    {a.stake !== undefined ? `Stake ${fmtUsdc(a.stake)} USDC` : 'Stake n/a'}
                    {a.outcome !== 0 && a.payout > 0n ? ` · Paid ${fmtUsdc(a.payout)}` : ''}
                    {when ? ` · ${when}` : ''}
                  </span>
                </span>
                <a href={buildTxExplorerUrl(CHAIN_ID, a.txHash)} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 font-semibold tabular-nums hover:underline" style={{ color: neutral ? 'var(--muted)' : positive ? 'var(--success)' : 'var(--danger)' }}>
                  {amount}
                  <ExternalLink className="size-3 opacity-60" />
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function Fairness() {
  return (
    <details className="glass-card group rounded-3xl p-5">
      <summary className="flex cursor-pointer list-none items-center gap-2">
        <ScrollText className="size-4" style={{ color: 'var(--muted)' }} />
        <h3 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>Rules and fairness</h3>
      </summary>
      <div className="mt-3 space-y-2 text-sm text-pretty" style={{ color: 'var(--ink-2)' }}>
        <p>Each room has three doors and exactly one trap. Cash out after any cleared room, or clear all seven for the top prize.</p>
        <p>Your door is committed in one block. The trap is then set by the hash of that block, which nobody knows when you choose. The result is locked in by your next pick, a cash out, or the Lock in button, within 240 blocks.</p>
        <p>A run left idle for 24 hours can be closed by anyone and pays you what you earned.</p>
        <p className="rounded-xl p-3 text-xs" style={{ background: 'rgba(255,205,131,0.25)' }}>
          Testnet notice: block-hash randomness is fine for play money, but block producers could influence it. A mainnet version should use a verifiable random function and an independent audit.
        </p>
        <a href={buildAddressExplorerUrl(CHAIN_ID, GAME_ADDRESS)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold hover:underline" style={{ color: 'var(--accent-hover)' }}>
          View the contract <ExternalLink className="size-3" />
        </a>
      </div>
    </details>
  )
}
