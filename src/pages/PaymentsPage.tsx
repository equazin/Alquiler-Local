import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useAllHistory } from '@/hooks/useAllHistory'
import { useBusinesses, useCurrentPeriod, usePeriods } from '@/hooks/usePeriods'
import { formatARS, formatDate, formatMonth } from '@/lib/formatters'
import { carryoverBefore } from '@/lib/balances'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { RegisterPaymentDialog } from '@/components/payments/RegisterPaymentDialog'
import { ReceiptLink } from '@/components/payments/ReceiptLink'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export default function PaymentsPage() {
  const { user } = useAuth()
  const { data: currentPeriod } = useCurrentPeriod()
  const { data: periods } = usePeriods()
  const { data: businesses } = useBusinesses()
  const { data: history } = useAllHistory()
  const isAdmin = user?.role === 'admin'
  const [periodFilter, setPeriodFilter] = useState('all')
  const [businessFilter, setBusinessFilter] = useState('all')
  const [registerBusiness, setRegisterBusiness] = useState('')

  const visiblePayments = useMemo(() => {
    return (history?.payments ?? []).filter((payment) =>
      (periodFilter === 'all' || payment.period_id === periodFilter)
      && (businessFilter === 'all' || payment.business_id === businessFilter),
    )
  }, [businessFilter, history?.payments, periodFilter])
  const total = visiblePayments.reduce((sum, payment) => sum + Number(payment.amount), 0)
  const selectedBusiness = isAdmin ? registerBusiness : user?.business_id ?? ''
  const registerPending = useMemo(() => {
    if (!selectedBusiness || !currentPeriod || !history) return undefined
    const charge = history.charges.find((item) => item.period_id === currentPeriod.id && item.business_id === selectedBusiness)
    const paid = history.payments
      .filter((item) => item.period_id === currentPeriod.id && item.business_id === selectedBusiness)
      .reduce((sum, item) => sum + Number(item.amount), 0)
    const carryover = carryoverBefore(selectedBusiness, currentPeriod, history.periods, history.charges, history.payments)
    return Math.max(0, Number(charge?.total_due ?? 0) - carryover - paid)
  }, [currentPeriod, history, selectedBusiness])

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em]">Histórico de pagos</h1>
          <p className="text-[13px] text-muted-foreground">Consultá y filtrá todos los movimientos.</p>
        </div>
        {!isAdmin && currentPeriod?.status === 'open' && selectedBusiness && (
          <RegisterPaymentDialog
            periodId={currentPeriod.id}
            businessId={selectedBusiness}
            pending={registerPending}
            trigger={<Button size="sm"><Plus className="h-3.5 w-3.5" /> Pago</Button>}
          />
        )}
      </div>

      {isAdmin && currentPeriod?.status === 'open' && (
        <Card>
          <CardHeader><CardTitle>Registrar pago del mes actual</CardTitle></CardHeader>
          <CardContent className="flex gap-2">
            <Select value={registerBusiness} onValueChange={setRegisterBusiness}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Elegí un negocio" /></SelectTrigger>
              <SelectContent>{(businesses ?? []).map((business) => <SelectItem key={business.id} value={business.id}>{business.name}</SelectItem>)}</SelectContent>
            </Select>
            {selectedBusiness && (
              <RegisterPaymentDialog
                periodId={currentPeriod.id}
                businessId={selectedBusiness}
                pending={registerPending}
                trigger={<Button><Plus className="h-3.5 w-3.5" /> Registrar</Button>}
              />
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <Select value={periodFilter} onValueChange={setPeriodFilter}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los períodos</SelectItem>
            {(periods ?? []).map((period) => <SelectItem key={period.id} value={period.id}>{formatMonth(period.year, period.month)}</SelectItem>)}
          </SelectContent>
        </Select>
        {isAdmin && (
          <Select value={businessFilter} onValueChange={setBusinessFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los negocios</SelectItem>
              {(businesses ?? []).map((business) => <SelectItem key={business.id} value={business.id}>{business.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between"><CardTitle>Movimientos</CardTitle><span className="text-[13px] font-medium tabular-nums">{formatARS(total)}</span></div>
        </CardHeader>
        <CardContent className="space-y-1">
          {visiblePayments.map((payment) => {
            const business = businesses?.find((item) => item.id === payment.business_id)
            const period = periods?.find((item) => item.id === payment.period_id)
            return (
              <div key={payment.id} className="flex items-center justify-between gap-3 border-b border-border/40 py-2.5 text-[13px] last:border-0">
                <div className="min-w-0">
                  <div className="font-medium">{business?.name ?? 'Mi negocio'}</div>
                  <div className="text-[12px] text-muted-foreground">
                    {period ? formatMonth(period.year, period.month) : 'Período'} · {formatDate(payment.payment_date)} · {payment.payment_method}
                    {payment.notes ? ` · ${payment.notes}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={`font-medium tabular-nums ${Number(payment.amount) < 0 ? 'text-red-600' : ''}`}>{formatARS(payment.amount)}</span>
                  <ReceiptLink path={payment.receipt_url} />
                </div>
              </div>
            )
          })}
          {!visiblePayments.length && <div className="py-3 text-[13px] text-muted-foreground">No hay pagos para estos filtros.</div>}
        </CardContent>
      </Card>
    </div>
  )
}
