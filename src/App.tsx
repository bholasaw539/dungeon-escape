import { useState } from 'react'
import { Header } from '@/components/Header'
import { Stage } from '@/components/Stage'
import { Ladder } from '@/components/Ladder'
import { VaultSheet } from '@/components/VaultSheet'
import { ActivityFeed, Fairness, Legends, StatsCard, VaultCard } from '@/components/SideCards'
import { useGame } from '@/hooks/useGame'
import { STAKE_CHIPS } from '@/lib/game'

export default function App() {
  const game = useGame()
  const [stake, setStake] = useState<bigint>(STAKE_CHIPS[0])
  const [vaultOpen, setVaultOpen] = useState(false)

  return (
    <div className="relative min-h-dvh overflow-hidden" style={{ background: 'var(--bg-gradient)' }}>
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        <div style={{ position: 'absolute', top: '6%', left: '4%', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(133,177,237,0.22) 0%, transparent 70%)', filter: 'blur(60px)' }} />
        <div style={{ position: 'absolute', bottom: '6%', right: '6%', width: 280, height: 280, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,205,131,0.24) 0%, transparent 70%)', filter: 'blur(58px)' }} />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-4 pb-24 pt-5 sm:px-6">
        <Header game={game} />

        <main className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <Stage game={game} stake={stake} onStake={setStake} onOpenVault={() => setVaultOpen(true)} />
          </div>
          <aside className="min-w-0 space-y-4">
            <Ladder game={game} stake={stake} />
            <VaultCard game={game} onOpenVault={() => setVaultOpen(true)} />
            <StatsCard game={game} />
            <Legends game={game} />
            <ActivityFeed game={game} />
            <Fairness />
          </aside>
        </main>
      </div>

      <VaultSheet game={game} open={vaultOpen} onClose={() => setVaultOpen(false)} />
    </div>
  )
}
