import { Check } from 'lucide-react'
import type { Phase } from '@/lib/types'
import { cn } from '@/lib/utils'

export function PhaseProgress({ phases }: { phases: Phase[] }) {
  return (
    <div className="flex items-start justify-between gap-2">
      {phases.map((phase, i) => {
        const done = phase.progress === 100
        const active = phase.progress > 0 && phase.progress < 100
        return (
          <div key={phase.key} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex w-full items-center">
              <span className="h-1 flex-1 rounded-full bg-transparent" />
              <div
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold',
                  done && 'border-accent bg-accent text-accent-foreground',
                  active && 'border-primary bg-primary text-primary-foreground',
                  !done && !active && 'border-border bg-card text-muted-foreground',
                )}
              >
                {done ? <Check className="size-4" /> : i + 1}
              </div>
              <span
                className={cn(
                  'h-1 flex-1 rounded-full',
                  i < phases.length - 1 && phases[i + 1].progress > 0
                    ? 'bg-accent/50'
                    : 'bg-border',
                  i === phases.length - 1 && 'bg-transparent',
                )}
              />
            </div>
            <span
              className={cn(
                'text-center text-xs font-medium',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              {phase.label}
            </span>
          </div>
        )
      })}
    </div>
  )
}
