import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { usePeriods } from '@/hooks/usePeriods'
import { formatARS, formatMonth } from '@/lib/formatters'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export default function HistoryPage() {
  const { data: periods, isLoading } = usePeriods()

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-[-0.02em]">Histórico</h1>
      <Card>
        <CardHeader>
          <CardTitle>Períodos</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {isLoading && <div className="text-[13px] text-muted-foreground">Cargando…</div>}
          {(periods ?? []).map((p) => (
            <Link
              key={p.id}
              to={`/periodo/${p.id}`}
              className="flex items-center justify-between py-3 border-b border-border/40 last:border-0 hover:bg-secondary/50 -mx-2 px-2 rounded-lg transition-colors"
            >
              <div>
                <div className="font-medium text-[14px]">{formatMonth(p.year, p.month)}</div>
                <div className="text-[12px] text-muted-foreground">Alquiler {formatARS(p.total_rent)}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={p.status === 'open' ? 'muted' : 'success'}>
                  {p.status === 'open' ? 'Abierto' : 'Cerrado'}
                </Badge>
                <ChevronRight className="h-4 w-4 text-muted-foreground/40" />
              </div>
            </Link>
          ))}
          {!isLoading && !periods?.length && (
            <div className="text-[13px] text-muted-foreground py-2">No hay períodos.</div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
