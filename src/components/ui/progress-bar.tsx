import { cn } from '@/lib/utils'

interface ProgressBarProps {
  value: number  // 0-100
  className?: string
  barClassName?: string
}

export function ProgressBar({ value, className, barClassName }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <div className={cn('h-1.5 w-full rounded-full bg-foreground/[0.06] overflow-hidden', className)}>
      <div
        className={cn(
          'h-full rounded-full transition-all duration-500 ease-out',
          clamped >= 100 ? 'bg-emerald-500' : clamped > 0 ? 'bg-foreground/70' : 'bg-transparent',
          barClassName,
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}
