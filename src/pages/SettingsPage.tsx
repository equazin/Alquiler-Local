import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { useAdminBusinesses } from '@/hooks/usePeriods'
import { useSettings, useUpdateSettings } from '@/hooks/useSettings'
import { supabase } from '@/lib/supabase'
import { formatARS, pct } from '@/lib/formatters'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'

export default function SettingsPage() {
  const { data: settings } = useSettings()
  const { data: businesses } = useAdminBusinesses()
  const updateSettings = useUpdateSettings()
  const qc = useQueryClient()

  const [rent, setRent] = useState('')
  const [dueDay, setDueDay] = useState('')
  const [lateFee, setLateFee] = useState('')
  const [businessDrafts, setBusinessDrafts] = useState<Record<string, { name: string; responsible_name: string; color: string }>>({})

  useEffect(() => {
    if (settings) {
      setRent(String(settings.current_total_rent))
      setDueDay(String(settings.payment_due_day))
      setLateFee(String(settings.late_fee_percentage * 100))
    }
  }, [settings])

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    await updateSettings.mutateAsync({
      current_total_rent: Number(rent),
      payment_due_day: Number(dueDay),
      late_fee_percentage: Number(lateFee) / 100,
    })
    toast.success('Guardado')
  }

  const [pcts, setPcts] = useState<Record<string, string>>({})
  useEffect(() => {
    if (businesses) {
      setPcts(Object.fromEntries(businesses.map((b) => [b.id, String(b.percentage * 100)])))
      setBusinessDrafts(Object.fromEntries(businesses.map((b) => [b.id, {
        name: b.name,
        responsible_name: b.responsible_name,
        color: b.color,
      }])))
    }
  }, [businesses])

  async function savePercentages() {
    const values = (businesses ?? []).filter((business) => business.active).map((business) => Number(pcts[business.id]))
    const sum = values.reduce((a, x) => a + x, 0)
    if (Math.abs(sum - 100) > 0.01) {
      toast.error(`Los porcentajes deben sumar 100% (actual: ${sum.toFixed(1)}%)`)
      return
    }
    const percentages = Object.fromEntries((businesses ?? []).filter((b) => b.active).map((b) => [b.id, Number(pcts[b.id]) / 100]))
    const { error } = await supabase.rpc('update_business_percentages', { p_percentages: percentages })
    if (error) { toast.error(error.message); return }
    toast.success('Porcentajes actualizados')
    qc.invalidateQueries({ queryKey: ['businesses'] })
  }

  async function saveBusiness(id: string) {
    const draft = businessDrafts[id]
    if (!draft?.name.trim() || !draft.responsible_name.trim() || !/^#[0-9a-f]{6}$/i.test(draft.color)) {
      toast.error('Revisá nombre, responsable y color hexadecimal')
      return
    }
    const { error } = await supabase.from('businesses').update({
      name: draft.name.trim(),
      responsible_name: draft.responsible_name.trim(),
      color: draft.color,
    }).eq('id', id)
    if (error) { toast.error(error.message); return }
    toast.success('Negocio actualizado')
    qc.invalidateQueries({ queryKey: ['businesses'] })
  }

  async function toggleBusiness(id: string, active: boolean) {
    const action = active ? 'desactivar' : 'reactivar'
    if (!window.confirm(`¿Querés ${action} este negocio? El reparto futuro se normalizará automáticamente.`)) return
    const { error } = await supabase.rpc('set_business_active', { p_business_id: id, p_active: !active })
    if (error) { toast.error(error.message); return }
    toast.success(active ? 'Negocio desactivado' : 'Negocio reactivado')
    qc.invalidateQueries({ queryKey: ['businesses'] })
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-[-0.02em]">Configuración</h1>

      <Card>
        <CardHeader>
          <CardTitle>Parámetros</CardTitle>
          <CardDescription>Aplican a los próximos períodos.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveSettings} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="rent" className="text-[13px]">Alquiler total</Label>
              <Input id="rent" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} />
              <div className="text-[12px] text-muted-foreground">Actual: {formatARS(settings?.current_total_rent ?? 0)}</div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="late-fee" className="text-[13px]">Recargo por mora</Label>
              <div className="flex items-center gap-2">
                <Input id="late-fee" type="number" min={0} max={100} step="0.1" value={lateFee} onChange={(e) => setLateFee(e.target.value)} />
                <span className="text-sm text-muted-foreground">%</span>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="due" className="text-[13px]">Día de vencimiento</Label>
              <Input id="due" type="number" min={1} max={28} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
            </div>
            <Button type="submit" size="sm" disabled={updateSettings.isPending}>Guardar</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Negocios</CardTitle>
          <CardDescription>Nombre, responsable y color usado en gráficos.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {(businesses ?? []).map((business) => {
            const draft = businessDrafts[business.id]
            if (!draft) return null
            return (
              <div key={business.id} className={`space-y-2 border-b border-border/50 pb-4 last:border-0 ${business.active ? '' : 'opacity-60'}`}>
                <Input aria-label={`Nombre de ${business.name}`} value={draft.name} onChange={(e) => setBusinessDrafts((current) => ({ ...current, [business.id]: { ...draft, name: e.target.value } }))} />
                <div className="grid grid-cols-[1fr_5rem] gap-2">
                  <Input aria-label={`Responsable de ${business.name}`} value={draft.responsible_name} onChange={(e) => setBusinessDrafts((current) => ({ ...current, [business.id]: { ...draft, responsible_name: e.target.value } }))} />
                  <Input aria-label={`Color de ${business.name}`} type="color" value={draft.color} onChange={(e) => setBusinessDrafts((current) => ({ ...current, [business.id]: { ...draft, color: e.target.value } }))} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => saveBusiness(business.id)}>Guardar negocio</Button>
                  <Button size="sm" variant={business.active ? 'destructive' : 'outline'} onClick={() => toggleBusiness(business.id, business.active)}>
                    {business.active ? 'Desactivar' : 'Reactivar'}
                  </Button>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reparto</CardTitle>
          <CardDescription>La suma debe ser 100%.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(businesses ?? []).filter((b) => b.active).map((b) => (
            <div key={b.id} className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-medium truncate">{b.name}</div>
                <div className="text-[12px] text-muted-foreground">Actual: {pct(b.percentage)}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  className="w-20 text-right tabular-nums"
                  inputMode="decimal"
                  value={pcts[b.id] ?? ''}
                  onChange={(e) => setPcts((p) => ({ ...p, [b.id]: e.target.value }))}
                />
                <span className="text-[13px] text-muted-foreground">%</span>
              </div>
            </div>
          ))}
          <Button onClick={savePercentages} size="sm" className="w-full">Guardar reparto</Button>
        </CardContent>
      </Card>
    </div>
  )
}
