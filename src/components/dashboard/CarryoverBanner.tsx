import { formatARS } from '@/lib/formatters'

export function CarryoverBanner({ amount }: { amount: number }) {
  if (Math.abs(amount) < 1) return null
  const positive = amount > 0
  return (
    <div
      className={`rounded-xl p-3.5 text-[13px] ${
        positive
          ? 'bg-emerald-500/[0.06] text-emerald-700'
          : 'bg-red-500/[0.06] text-red-700'
      }`}
    >
      {positive ? 'Saldo a favor de meses anteriores' : 'Deuda arrastrada de meses anteriores'}:{' '}
      <span className="font-semibold tabular-nums">{formatARS(Math.abs(amount))}</span>
    </div>
  )
}
