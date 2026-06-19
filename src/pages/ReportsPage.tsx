import { useMemo } from 'react'
import { FileSpreadsheet, FileText } from 'lucide-react'
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  BarChart, Bar,
} from 'recharts'
import { useBusinesses } from '@/hooks/usePeriods'
import { useAllHistory } from '@/hooks/useAllHistory'
import { computeBalancesByBusiness, finalAccumulated } from '@/lib/balances'
import { formatARS, formatMonth } from '@/lib/formatters'
import { exportToExcel, exportToPDF } from '@/lib/exports'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

const CHART_COLORS = ['#18181b', '#71717a', '#a1a1aa', '#d4d4d8']

export default function ReportsPage() {
  const { data: businesses } = useBusinesses()
  const { data: history, isLoading } = useAllHistory()

  const lastPeriod = useMemo(() => {
    if (!history?.periods.length) return null
    const sorted = [...history.periods].sort((a, b) =>
      b.year === a.year ? b.month - a.month : b.year - a.year,
    )
    return sorted[0]
  }, [history])

  const pieData = useMemo(() => {
    if (!businesses || !history || !lastPeriod) return []
    return businesses.map((b, i) => {
      const c = history.charges.find((x) => x.business_id === b.id && x.period_id === lastPeriod.id)
      return { name: b.name, value: Number(c?.total_due ?? 0), color: CHART_COLORS[i % CHART_COLORS.length] }
    })
  }, [businesses, history, lastPeriod])

  const collectionTrend = useMemo(() => {
    if (!history?.periods.length) return []
    const sorted = [...history.periods].sort((a, b) =>
      a.year === b.year ? a.month - b.month : a.year - b.year,
    )
    return sorted.slice(-12).map((p) => {
      const due = history.charges
        .filter((c) => c.period_id === p.id)
        .reduce((acc, c) => acc + Number(c.total_due), 0)
      const paid = history.payments
        .filter((pay) => pay.period_id === p.id)
        .reduce((acc, pay) => acc + Number(pay.amount), 0)
      return {
        month: `${String(p.month).padStart(2, '0')}/${String(p.year).slice(2)}`,
        coverage: due > 0 ? Math.round((paid / due) * 100) : 0,
      }
    })
  }, [history])

  const accumulatedByBiz = useMemo(() => {
    if (!businesses || !history) return []
    const recentPeriods = [...history.periods]
      .sort((a, b) => a.year === b.year ? a.month - b.month : a.year - b.year)
      .slice(-12)
    const periodIds = new Set(recentPeriods.map((period) => period.id))
    return businesses.map((b, i) => ({
      name: b.name,
      color: CHART_COLORS[i % CHART_COLORS.length],
      value: finalAccumulated(
        b.id,
        recentPeriods,
        history.charges.filter((charge) => periodIds.has(charge.period_id)),
        history.payments.filter((payment) => periodIds.has(payment.period_id)),
      ),
    }))
  }, [businesses, history])

  const bartezTrend = useMemo(() => {
    if (!businesses || !history) return []
    const bartez = businesses.find((b) => b.name.toLowerCase().includes('bartez'))
    if (!bartez) return []
    return computeBalancesByBusiness(bartez.id, history.periods, history.charges, history.payments)
      .slice(-12)
      .map((b) => ({
        month: `${String(b.month).padStart(2, '0')}/${String(b.year).slice(2)}`,
        cumulative: b.cumulativeBalance,
      }))
  }, [businesses, history])

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />

  if (!history?.periods.length) {
    return (
      <div className="max-w-md mx-auto pt-8 text-center space-y-2">
        <h1 className="text-xl font-semibold tracking-[-0.02em]">Sin datos</h1>
        <p className="text-[13px] text-muted-foreground">Cargá un período para ver reportes.</p>
      </div>
    )
  }

  async function handleExcel() {
    if (!history || !businesses) return
    await exportToExcel({ ...history, businesses })
  }

  function handlePDF() {
    if (!history || !businesses) return
    exportToPDF({ ...history, businesses })
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-[-0.02em]">Reportes</h1>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={handleExcel}>
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
          </Button>
          <Button size="sm" variant="outline" onClick={handlePDF}>
            <FileText className="h-3.5 w-3.5" /> PDF
          </Button>
        </div>
      </div>

      {/* Pie */}
      {lastPeriod && (
        <Card>
          <CardHeader>
            <CardTitle>Distribución {formatMonth(lastPeriod.year, lastPeriod.month)}</CardTitle>
          </CardHeader>
          <CardContent>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={pieData} dataKey="value" nameKey="name"
                    outerRadius={85} innerRadius={50}
                    strokeWidth={1} stroke="#fafafa"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {pieData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatARS(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Collection trend */}
      <Card>
        <CardHeader>
          <CardTitle>Cobranza mensual</CardTitle>
          <CardDescription>% cobrado por mes (últimos 12)</CardDescription>
        </CardHeader>
        <CardContent>
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer>
              <LineChart data={collectionTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#f4f4f5" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis unit="%" tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => `${v}%`} />
                <Line type="monotone" dataKey="coverage" stroke="#18181b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Accumulated */}
      <Card>
        <CardHeader>
          <CardTitle>Balance acumulado</CardTitle>
          <CardDescription>Diferencia histórica por negocio</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2.5 mb-4">
            {accumulatedByBiz.map((b) => (
              <div key={b.name} className="flex items-center justify-between text-[13px]">
                <span className="font-medium">{b.name}</span>
                <span className={`font-semibold tabular-nums ${
                  b.value > 0 ? 'text-emerald-600' : b.value < 0 ? 'text-red-600' : 'text-muted-foreground'
                }`}>
                  {b.value > 0 ? '+' : ''}{formatARS(b.value)}
                </span>
              </div>
            ))}
          </div>
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer>
              <BarChart data={accumulatedByBiz} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatARS(v)} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {accumulatedByBiz.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Bartez trend */}
      {bartezTrend.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Bartez — saldo acumulado</CardTitle>
            <CardDescription>Evolución mes a mes</CardDescription>
          </CardHeader>
          <CardContent>
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer>
                <LineChart data={bartezTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#f4f4f5" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => formatARS(v)} />
                  <Line type="monotone" dataKey="cumulative" stroke="#18181b" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
