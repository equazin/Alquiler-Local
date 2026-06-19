import { Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Business, BusinessCharge, MonthlyPeriod, Payment } from '@/types/database'
import { formatARS } from '@/lib/formatters'

interface Props {
  businesses: Business[]
  periods: MonthlyPeriod[]
  charges: BusinessCharge[]
  payments: Payment[]
  currentPeriodId: string
}

export default function AdminDashboardCharts({ businesses, periods, charges, payments, currentPeriodId }: Props) {
  const distribution = businesses.map((business) => ({
    name: business.name,
    value: Number(charges.find((charge) => charge.period_id === currentPeriodId && charge.business_id === business.id)?.total_due ?? 0),
    color: business.color,
  }))
  const trend = [...periods]
    .sort((a, b) => a.year === b.year ? a.month - b.month : a.year - b.year)
    .slice(-12)
    .map((period) => {
      const due = charges.filter((charge) => charge.period_id === period.id).reduce((sum, charge) => sum + Number(charge.total_due), 0)
      const paid = payments.filter((payment) => payment.period_id === period.id).reduce((sum, payment) => sum + Number(payment.amount), 0)
      return { month: `${String(period.month).padStart(2, '0')}/${String(period.year).slice(-2)}`, coverage: due > 0 ? Math.round((paid / due) * 100) : 0 }
    })

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-xl border bg-card p-4">
        <h2 className="mb-2 text-sm font-medium">Distribución del mes</h2>
        <div className="h-52">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={distribution} dataKey="value" nameKey="name" innerRadius={45} outerRadius={72}>
                {distribution.map((item) => <Cell key={item.name} fill={item.color} />)}
              </Pie>
              <Tooltip formatter={(value: number) => formatARS(value)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="rounded-xl border bg-card p-4">
        <h2 className="mb-2 text-sm font-medium">Cobranza · últimos 12 meses</h2>
        <div className="h-52">
          <ResponsiveContainer>
            <LineChart data={trend} margin={{ left: -20, right: 8 }}>
              <XAxis dataKey="month" tick={{ fontSize: 10 }} />
              <YAxis unit="%" tick={{ fontSize: 10 }} />
              <Tooltip formatter={(value: number) => `${value}%`} />
              <Line type="monotone" dataKey="coverage" stroke="#1F4D2E" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
