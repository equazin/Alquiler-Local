import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Plus, ArrowRight, ChevronRight } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import {
  useBusinesses, useCurrentPeriod, usePeriodCharges, usePeriodPayments, usePeriodServices,
} from '@/hooks/usePeriods'
import { useAllHistory } from '@/hooks/useAllHistory'
import { carryoverBefore } from '@/lib/balances'
import { useSettings } from '@/hooks/useSettings'
import { formatARS, formatMonth, pct } from '@/lib/formatters'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { StatusBadge, calcStatus } from '@/components/dashboard/StatusBadge'
import { CarryoverBanner } from '@/components/dashboard/CarryoverBanner'
import { RegisterPaymentDialog } from '@/components/payments/RegisterPaymentDialog'
import { CreatePeriodDialog } from '@/components/dashboard/CreatePeriodDialog'

const AdminDashboardCharts = lazy(() => import('@/components/dashboard/AdminDashboardCharts'))

export default function DashboardPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  return isAdmin ? <AdminDashboard /> : <BusinessDashboard />
}

function AdminDashboard() {
  const [today] = useState(() => new Date())
  const { data: period, isLoading: lp } = useCurrentPeriod()
  const { data: businesses } = useBusinesses()
  const { data: charges } = usePeriodCharges(period?.id)
  const { data: payments } = usePeriodPayments(period?.id)
  const { data: settings } = useSettings()
  const { data: history } = useAllHistory()

  const summary = useMemo(() => {
    if (!businesses || !charges) return null
    const byBiz = businesses.map((b) => {
      const charge = charges.find((c) => c.business_id === b.id)
      const paid = (payments ?? [])
        .filter((p) => p.business_id === b.id)
        .reduce((a, p) => a + Number(p.amount), 0)
      const due = Number(charge?.total_due ?? 0)
      const carryover = period && history
        ? carryoverBefore(b.id, period, history.periods, history.charges, history.payments)
        : 0
      const adjustedDue = Math.max(0, due - carryover)
      const pending = adjustedDue - paid
      const status = calcStatus(adjustedDue, paid, settings?.payment_due_day ?? 5, period?.year, period?.month)
      const progress = adjustedDue > 0 ? (paid / adjustedDue) * 100 : 0
      return { business: b, due, adjustedDue, carryover, paid, pending, status, progress }
    })
    const totalDue = byBiz.reduce((a, x) => a + x.adjustedDue, 0)
    const totalPaid = byBiz.reduce((a, x) => a + x.paid, 0)
    const totalProgress = totalDue > 0 ? (totalPaid / totalDue) * 100 : 0
    return { byBiz, totalDue, totalPaid, totalProgress }
  }, [businesses, charges, payments, settings, period, history])

  const overdueBusinesses = summary?.byBiz.filter((item) => item.status === 'overdue' && item.pending > 0) ?? []
  const overdueDays = period
    ? Math.max(0, Math.floor((today.getTime() - new Date(period.year, period.month - 1, settings?.payment_due_day ?? 5).getTime()) / 86_400_000))
    : 0

  if (lp) return <DashboardSkeleton />

  if (!period) {
    return (
      <div className="max-w-md mx-auto space-y-6 pt-8 text-center">
        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-[-0.02em]">No hay período activo</h1>
          <p className="text-[13px] text-muted-foreground">
            Creá el período del mes para generar los cargos.
          </p>
        </div>
        <CreatePeriodDialog defaultRent={settings?.current_total_rent ?? 1600000} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em]">
            {formatMonth(period.year, period.month)}
          </h1>
          <p className="text-[13px] text-muted-foreground">
            Alquiler {formatARS(period.total_rent)}
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to={`/periodo/${period.id}`}>Ver detalle <ChevronRight className="h-3.5 w-3.5" /></Link>
        </Button>
      </div>

      {/* Overview card */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[13px] text-muted-foreground">Cobranza del mes</div>
              <div className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                {Math.round(summary?.totalProgress ?? 0)}%
              </div>
            </div>
            <div className="text-right">
              <div className="text-[13px] text-muted-foreground">Cobrado</div>
              <div className="text-lg font-medium tabular-nums">
                {formatARS(summary?.totalPaid ?? 0)}
              </div>
              <div className="text-[12px] text-muted-foreground">
                de {formatARS(summary?.totalDue ?? 0)}
              </div>
            </div>
          </div>
          <ProgressBar value={summary?.totalProgress ?? 0} className="h-2" />
        </CardContent>
      </Card>

      {overdueBusinesses.length > 0 && (
        <Card className="border-red-200 bg-red-50/70">
          <CardContent className="py-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-red-800">
              <AlertTriangle className="h-4 w-4" /> Pagos vencidos · {overdueDays} días
            </div>
            {overdueBusinesses.map((item) => (
              <div key={item.business.id} className="flex justify-between text-[13px]">
                <span>{item.business.name}</span>
                <span className="font-medium">{formatARS(item.pending)} + {formatARS(item.pending * Number(settings?.late_fee_percentage ?? 0))} mora</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {businesses && history && period && (
        <Suspense fallback={<Skeleton className="h-52 w-full rounded-xl" />}>
          <AdminDashboardCharts
            businesses={businesses}
            periods={history.periods}
            charges={history.charges}
            payments={history.payments}
            currentPeriodId={period.id}
          />
        </Suspense>
      )}

      {/* Business list */}
      <div className="space-y-2">
        <h2 className="text-[13px] font-medium text-muted-foreground uppercase tracking-wide px-1">
          Negocios
        </h2>
        {summary?.byBiz.map(({ business, adjustedDue, carryover, paid, pending, status, progress }) => (
          <Card key={business.id}>
            <CardContent className="py-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="font-medium text-[14px] truncate">{business.name}</div>
                  <Badge variant="muted">{pct(business.percentage)}</Badge>
                </div>
                <StatusBadge status={status} />
              </div>

              <ProgressBar value={progress} />

              <div className="flex items-center justify-between">
                <div className="flex gap-4 text-[12px] text-muted-foreground">
                  <span>Debe {formatARS(adjustedDue)}</span>
                  <span>Pagó {formatARS(paid)}</span>
                  {carryover !== 0 && <span>Arrastre {formatARS(carryover)}</span>}
                </div>
                <div className="flex items-center gap-2">
                  {pending > 0 && (
                    <span className="text-[12px] font-medium text-red-600 tabular-nums">
                      -{formatARS(pending)}
                    </span>
                  )}
                  <RegisterPaymentDialog
                    periodId={period.id}
                    businessId={business.id}
                    pending={pending}
                    disabled={period.status === 'closed'}
                    trigger={
                      <Button size="icon" variant="ghost" className="h-7 w-7" disabled={period.status === 'closed'}>
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick action */}
      {summary && summary.totalPaid < summary.totalDue && (
        <Card className="bg-foreground/[0.02]">
          <CardContent className="py-4 flex items-center justify-between">
            <div className="text-[13px]">
              <span className="text-muted-foreground">Pendiente total </span>
              <span className="font-semibold tabular-nums">{formatARS(summary.totalDue - summary.totalPaid)}</span>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link to="/reportes">Reportes <ArrowRight className="h-3.5 w-3.5" /></Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function BusinessDashboard() {
  const { user } = useAuth()
  const businessId = user?.business_id
  const { data: period, isLoading: lp } = useCurrentPeriod()
  const { data: charges } = usePeriodCharges(period?.id)
  const { data: payments } = usePeriodPayments(period?.id)
  const { data: services } = usePeriodServices(period?.id)
  const { data: settings } = useSettings()
  const { data: history } = useAllHistory()

  const carryover = useMemo(() => {
    if (!user?.business_id || !period || !history) return 0
    return carryoverBefore(user.business_id, period, history.periods, history.charges, history.payments)
  }, [user, period, history])

  const mine = useMemo(() => {
    if (!user?.business_id || !charges) return null
    const charge = charges.find((c) => c.business_id === user.business_id)
    const paid = (payments ?? [])
      .filter((p) => p.business_id === user.business_id)
      .reduce((a, p) => a + Number(p.amount), 0)
    const due = Number(charge?.total_due ?? 0)
    const adjustedDue = Math.max(0, due - carryover)
    const status = calcStatus(adjustedDue, paid, settings?.payment_due_day ?? 5, period?.year, period?.month)
    const progress = adjustedDue > 0 ? (paid / adjustedDue) * 100 : 0
    return { charge, due: adjustedDue, paid, pending: adjustedDue - paid, status, progress }
  }, [user, charges, payments, settings, carryover, period])

  const recentPeriods = useMemo(() => {
    if (!businessId || !history) return []
    return [...history.periods]
      .sort((a, b) => b.year === a.year ? b.month - a.month : b.year - a.year)
      .slice(0, 6)
      .map((item) => {
        const charge = history.charges.find((c) => c.period_id === item.id && c.business_id === businessId)
        const paid = history.payments
          .filter((payment) => payment.period_id === item.id && payment.business_id === businessId)
          .reduce((sum, payment) => sum + Number(payment.amount), 0)
        const previous = carryoverBefore(businessId, item, history.periods, history.charges, history.payments)
        const due = Math.max(0, Number(charge?.total_due ?? 0) - previous)
        return { ...item, due, paid, status: calcStatus(due, paid, settings?.payment_due_day ?? 5, item.year, item.month) }
      })
  }, [businessId, history, settings?.payment_due_day])

  if (lp) return <DashboardSkeleton />

  if (!period) {
    return (
      <div className="max-w-md mx-auto pt-8 text-center space-y-2">
        <h1 className="text-xl font-semibold tracking-[-0.02em]">Sin período activo</h1>
        <p className="text-[13px] text-muted-foreground">El admin todavía no creó el mes actual.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.02em]">{formatMonth(period.year, period.month)}</h1>
        <p className="text-[13px] text-muted-foreground">Tu resumen del mes</p>
      </div>

      <CarryoverBanner amount={carryover} />

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-[13px] text-muted-foreground">Pendiente</div>
            <StatusBadge status={mine?.status ?? 'unpaid'} />
          </div>
          <div className="text-4xl font-semibold tracking-[-0.04em] tabular-nums">
            {formatARS(mine?.pending ?? 0)}
          </div>
          {mine?.status === 'overdue' && mine.pending > 0 && (
            <div className="text-[12px] text-red-600">
              Recargo estimado por mora: {formatARS(mine.pending * Number(settings?.late_fee_percentage ?? 0))}
            </div>
          )}
          <ProgressBar value={mine?.progress ?? 0} className="h-2" />
          <div className="flex gap-4 text-[12px] text-muted-foreground">
            <span>Total {formatARS(mine?.due ?? 0)}</span>
            <span>Pagado {formatARS(mine?.paid ?? 0)}</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="pt-4 pb-4 space-y-0.5">
            <div className="text-[12px] text-muted-foreground">Alquiler</div>
            <div className="text-lg font-medium tabular-nums">{formatARS(mine?.charge?.rent_amount ?? 0)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 space-y-0.5">
            <div className="text-[12px] text-muted-foreground">Servicios</div>
            <div className="text-lg font-medium tabular-nums">{formatARS(mine?.charge?.services_amount ?? 0)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="text-[13px] font-medium">Servicios del mes</div>
          {(services ?? []).map((service) => (
            <div key={service.id} className="flex justify-between border-b border-border/40 pb-2 text-[13px] last:border-0">
              <span className="capitalize">{service.service_type}{service.description ? ` · ${service.description}` : ''}</span>
              <span className="tabular-nums">{formatARS(service.total_amount)}</span>
            </div>
          ))}
          {!services?.length && <p className="text-[13px] text-muted-foreground">Aún no se cargaron servicios.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="text-[13px] font-medium">Mis pagos del mes</div>
          {(payments ?? []).map((payment) => (
            <div key={payment.id} className="flex justify-between border-b border-border/40 pb-2 text-[13px] last:border-0">
              <span>{payment.payment_date.split('-').reverse().join('/')} · {payment.payment_method}</span>
              <span className="font-medium tabular-nums">{formatARS(payment.amount)}</span>
            </div>
          ))}
          {!payments?.length && <p className="text-[13px] text-muted-foreground">Aún no registraste pagos este mes.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="text-[13px] font-medium">Últimos 6 meses</div>
          {recentPeriods.map((item) => (
            <Link key={item.id} to={`/periodo/${item.id}`} className="flex items-center justify-between border-b border-border/40 pb-2 text-[13px] last:border-0">
              <span>{formatMonth(item.year, item.month)}</span>
              <div className="flex items-center gap-2"><span className="tabular-nums">{formatARS(item.due - item.paid)}</span><StatusBadge status={item.status} /></div>
            </Link>
          ))}
        </CardContent>
      </Card>

      <div className="space-y-2">
        {user?.business_id && (
          <RegisterPaymentDialog
            periodId={period.id}
            businessId={user.business_id}
            pending={mine?.pending}
            disabled={period.status === 'closed'}
            trigger={
              <Button className="w-full" size="lg" disabled={period.status === 'closed'}>
                Registrar pago
              </Button>
            }
          />
        )}
        <Button asChild variant="outline" className="w-full">
          <Link to={`/periodo/${period.id}`}>Ver detalle del mes</Link>
        </Button>
      </div>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-6 w-36" />
      <Skeleton className="h-28 w-full rounded-xl" />
      <div className="space-y-2">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    </div>
  )
}
