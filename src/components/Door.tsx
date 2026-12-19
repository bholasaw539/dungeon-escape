import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { Skull, Sparkles } from 'lucide-react'

export type DoorState = 'idle' | 'committed' | 'safe' | 'trap' | 'dim'

interface DoorProps {
  index: number
  state: DoorState
  disabled: boolean
  onPick: () => void
}

const arch = 'rounded-t-[999px] rounded-b-[6px]'

export function Door({ index, state, disabled, onPick }: DoorProps) {
  const open = state === 'safe' || state === 'trap'
  const interactive = !disabled && state === 'idle'

  return (
    <div style={{ perspective: 900 }} className="w-full">
      <motion.button
        type="button"
        disabled={!interactive}
        onClick={onPick}
        aria-label={`Open door ${index}`}
        whileHover={interactive ? { y: -5 } : undefined}
        whileTap={interactive ? { scale: 0.98 } : undefined}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className={clsx(
          'relative block aspect-[3/4.4] w-full cursor-pointer p-[5%] outline-offset-4 transition-opacity disabled:cursor-default',
          arch,
          state === 'committed' && 'door-glow-pulse',
          state === 'dim' && 'opacity-40',
        )}
        style={{
          background: 'linear-gradient(180deg, #2b3548 0%, #1a2233 100%)',
          boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.08), 0 14px 30px rgba(0,0,0,0.45)',
        }}
      >
        {/* What lies behind the door */}
        <div
          className={clsx('absolute inset-[5%] flex items-center justify-center overflow-hidden', arch)}
          style={{
            background:
              state === 'trap'
                ? 'radial-gradient(70% 60% at 50% 70%, #8f1f3a 0%, #2a0a14 100%)'
                : 'radial-gradient(70% 60% at 50% 65%, #fff1cf 0%, #ffcd83 38%, #6a4a1f 100%)',
          }}
        >
          {state === 'trap' && <Skull className="size-9 text-rose-200" strokeWidth={1.6} />}
          {state === 'safe' && <Sparkles className="size-9 text-amber-900/70" strokeWidth={1.6} />}
        </div>

        {/* The door panel */}
        <motion.div
          className={clsx('door-wood absolute inset-[5%]', arch)}
          style={{ transformOrigin: 'left center', boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.35), inset 0 12px 24px rgba(255,255,255,0.05)' }}
          animate={{ rotateY: open ? -74 : 0, opacity: open ? 0.85 : 1 }}
          transition={{ type: 'spring', stiffness: 140, damping: 20 }}
        >
          <span className="door-iron absolute inset-x-0 top-[34%] h-[7px]" />
          <span className="door-iron absolute inset-x-0 top-[66%] h-[7px]" />
          <span
            className="absolute left-1/2 top-[18%] flex size-8 -translate-x-1/2 items-center justify-center rounded-full text-sm font-bold display"
            style={{ background: 'rgba(13,22,38,0.7)', color: 'var(--torch)', border: '1px solid rgba(255,205,131,0.5)' }}
          >
            {index}
          </span>
          <span
            className="absolute right-[14%] top-[50%] size-4 rounded-full"
            style={{ border: '3px solid #9aa4b8', background: 'transparent', boxShadow: '0 1px 2px rgba(0,0,0,0.6)' }}
          />
        </motion.div>
      </motion.button>
    </div>
  )
}
