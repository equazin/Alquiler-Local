import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Ban, Download, Lock, LockOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import {
  useBusinesses, useDeletePeriod, usePeriod, usePeriodCharges, usePeriodPayments, usePeriodServices, useUpdatePeriod,
} from '@/hooks/usePeriods'
import { useAllHistory } from '@/hooks/useAllHistory'
import { useAuth } from '@/hooks/useAuth'
import { formatARS, formatDate, formatMonth } from '@/lib/formatters'
import type { ServiceType } from '@/types/database'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { ReceiptLink } from '@/components/payments/ReceiptLink'

const SERVICE_TYPES: { value: ServiceType; label: string }[] = [
  { value: 'luz', label: 'Luz' },
  { value: 'agua', label: 'Agua' },
  { value: 'gas', label: 'Gas' },
  { value: 'internet', label: 'Internet' },
  { value: 'expensas', label: 'Expensas' },
  { value: 'abl', label: 'ABL' },
  { value: 'tgi', label: 'TGI' },
  { value: 'api', label: 'API' },
  { value: 'otro', label: 'Otro' },
]

export default function PeriodDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const qc = useQueryClient()

  const periodQ = usePeriod(id)
  const updatePeriod = useUpdatePeriod()
  const deletePeriod = useDeletePeriod()
  const { data: history } = useAllHistory()

  const { data: businesses } = useBusinesses()
  const { data: charges } = usePeriodCharges(id)
  const { data: services } = usePeriodServices(id)
  const { data: payments } = usePeriodPayments(id)

  const period = periodQ.data
  const visibleBusinesses = isAdmin ? (businesses ?? []) : (businesses ?? []).filter((b) => b.id === user?.business_id)

  if (periodQ.isLoading) return <Skeleton className="h-40 w-full rounded-xl" />
  if (!period) return <Card><CardContent className="py-6 text-[13px] text-muted-foreground">Período no encontrado.</CardContent></Card>

  async function reversePayment(pid: string) {
    const reason = window.prompt('Motivo de la anulación')?.trim()
    if (!reason) return
    const { error } = await supabase.rpc('reverse_payment', { p_payment_id: pid, p_reason: reason })
    if (error) { toast.error(error.message); return }
    toast.success('Pago anulado')
    qc.invalidateQueries({ queryKey: ['payments'] })
    qc.invalidateQueries({ queryKey: ['history'] })
  }

  async function deleteService(sid: string) {
    if (!confirm('¿Eliminar este servicio?')) return
    const { error } = await supabase.from('service_costs').delete().eq('id', sid)
    if (error) { toast.error(error.message); return }
    toast.success('Servicio eliminado')
    qc.invalidateQueries({ queryKey: ['services'] })
  }

  async function changeRent() {
    if (!period) return
    const value = window.prompt('Nuevo alquiler total', String(period.total_rent))
    if (value === null) return
    const amount = Number(value)
    if (!Number.isFinite(amount) || amount <= 0) { toast.error('Monto inválido'); return }
    try {
      await updatePeriod.mutateAsync({ id: period.id, patch: { total_rent: amount } })
      toast.success('Alquiler actualizado')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'No se pudo actualizar') }
  }

  async function toggleStatus() {
    if (!period) return
    const next = period.status === 'open' ? 'closed' : 'open'
    const message = next === 'closed'
      ? 'Al cerrar el período no se podrán registrar pagos ni servicios. ¿Continuar?'
      : '¿Reabrir el período para permitir correcciones?'
    if (!window.confirm(message)) return
    try {
      await updatePeriod.mutateAsync({ id: period.id, patch: { status: next } })
      toast.success(next === 'closed' ? 'Período cerrado' : 'Período reabierto')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el estado') }
  }

  async function removePeriod() {
    if (!period || !window.confirm('¿Eliminar este período y todos sus datos? Esta acción no se puede deshacer.')) return
    try {
      await deletePeriod.mutateAsync(period.id)
      window.location.assign('/historico')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'No se pudo eliminar') }
  }

  async function downloadDetail() {
    if (!history || !businesses || !period) return
    const { exportPeriodToPDF } = await import('@/lib/exports')
    exportPeriodToPDF({ ...history, businesses }, period.id, isAdmin ? undefined : user?.business_id ?? undefined)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em]">{formatMonth(period.year, period.month)}</h1>
          <p className="text-[13px] text-muted-foreground">
            Alquiler {formatARS(period.total_rent)} ·{' '}
            <Badge variant={period.status === 'open' ? 'muted' : 'success'} className="ml-1">
              {period.status === 'open' ? 'Abierto' : 'Cerrado'}
            </Badge>
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={downloadDetail}><Download className="h-3.5 w-3.5" /> PDF</Button>
      </div>

      {isAdmin && (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button size="sm" variant="outline" onClick={changeRent} disabled={period.status === 'closed'}>
            <Pencil className="h-3.5 w-3.5" /> Editar alquiler
          </Button>
          <Button size="sm" variant="outline" onClick={toggleStatus}>
            {period.status === 'open' ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
            {period.status === 'open' ? 'Cerrar' : 'Reabrir'}
          </Button>
          <Button size="sm" variant="destructive" onClick={removePeriod} disabled={period.status === 'closed'}>
            <Trash2 className="h-3.5 w-3.5" /> Eliminar
          </Button>
        </div>
      )}

      {/* Services */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Servicios</CardTitle>
            <span className="text-[13px] font-medium tabular-nums">
              {formatARS((services ?? []).reduce((a, s) => a + Number(s.total_amount), 0))}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {(services ?? []).map((s) => (
            <div key={s.id} className="flex items-center justify-between py-2 border-b border-border/40 last:border-0 text-[13px]">
              <div>
                <span className="font-medium capitalize">{s.service_type}</span>
                {s.description && <span className="text-muted-foreground ml-1.5">· {s.description}</span>}
              </div>
              <div className="flex items-center gap-2">
                <span className="tabular-nums">{formatARS(s.total_amount)}</span>
                {isAdmin && period.status === 'open' && (
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => deleteService(s.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                )}
              </div>
            </div>
          ))}
          {!services?.length && (
            <div className="text-[13px] text-muted-foreground py-2">Sin servicios cargados.</div>
          )}
          {isAdmin && period.status === 'open' && <AddServiceForm periodId={period.id} />}
        </CardContent>
      </Card>

      {/* Charges per business */}
      <div className="space-y-2">
        <h2 className="text-[13px] font-medium text-muted-foreground uppercase tracking-wide px-1">
          Cargos por negocio
        </h2>
        {visibleBusinesses.map((b) => {
          const c = charges?.find((x) => x.business_id === b.id)
          const paid = (payments ?? []).filter((p) => p.business_id === b.id).reduce((a, p) => a + Number(p.amount), 0)
          const due = Number(c?.total_due ?? 0)
          const progress = due > 0 ? (paid / due) * 100 : 0
          return (
            <Card key={b.id}>
              <CardContent className="py-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="font-medium text-[14px]">{b.name}</div>
                  <span className="text-[13px] font-medium tabular-nums">{formatARS(due)}</span>
                </div>
                <ProgressBar value={progress} />
                <div className="grid grid-cols-3 gap-2 text-[12px] text-muted-foreground">
                  <div>Alquiler<br/><span className="text-foreground tabular-nums">{formatARS(c?.rent_amount ?? 0)}</span></div>
                  <div>Servicios<br/><span className="text-foreground tabular-nums">{formatARS(c?.services_amount ?? 0)}</span></div>
                  <div>Pagado<br/><span className="text-foreground tabular-nums">{formatARS(paid)}</span></div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Payments */}
      <Card>
        <CardHeader>
          <CardTitle>Pagos registrados</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {(payments ?? []).map((p) => {
            const b = businesses?.find((x) => x.id === p.business_id)
            return (
              <div key={p.id} className="flex items-center justify-between py-2.5 border-b border-border/40 last:border-0 text-[13px]">
                <div>
                  <div className="font-medium">{b?.name ?? '—'}</div>
                  <div className="text-[12px] text-muted-foreground">
                    {formatDate(p.payment_date)} · {p.payment_method}
                    {p.notes ? ` · ${p.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`tabular-nums font-medium ${Number(p.amount) < 0 ? 'text-red-600' : ''}`}>
                    {formatARS(p.amount)}
                  </span>
                  <ReceiptLink path={p.receipt_url} />
                  {isAdmin && period.status === 'open' && Number(p.amount) > 0 && !payments?.some((item) => item.reversal_of === p.id) && (
                    <Button title="Anular pago" size="icon" variant="ghost" className="h-7 w-7" onClick={() => reversePayment(p.id)}>
                      <Ban className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
          {!payments?.length && (
            <div className="text-[13px] text-muted-foreground py-2">Sin pagos registrados.</div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function AddServiceForm({ periodId }: { periodId: string }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [type, setType] = useState<ServiceType>('luz')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [loading, setLoading] = useState(false)

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const amt = Number(amount)
    if (!Number.isFinite(amt) || amt <= 0) { toast.error('Monto inválido'); return }
    setLoading(true)
    const { error } = await supabase.from('service_costs').insert({
      period_id: periodId,
      service_type: type,
      total_amount: amt,
      description: desc || null,
      created_by: user?.id,
    })
    setLoading(false)
    if (error) { toast.error(error.message); return }
    toast.success('Servicio agregado')
    setAmount(''); setDesc('')
    qc.invalidateQueries({ queryKey: ['services'] })
    qc.invalidateQueries({ queryKey: ['charges'] })
  }

  return (
    <form onSubmit={add} className="grid grid-cols-2 gap-2 pt-3 border-t border-border/40">
      <div className="col-span-2">
        <Label className="text-[12px] text-muted-foreground">Tipo</Label>
        <Select value={type} onValueChange={(v) => setType(v as ServiceType)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {SERVICE_TYPES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label className="text-[12px] text-muted-foreground">Monto</Label>
        <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div>
        <Label className="text-[12px] text-muted-foreground">Detalle</Label>
        <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="opcional" />
      </div>
      <Button className="col-span-2" type="submit" size="sm" disabled={loading}>
        <Plus className="h-3.5 w-3.5" />{loading ? 'Agregando…' : 'Agregar servicio'}
      </Button>
    </form>
  )
}
