import { useState } from 'react'
import { toast } from 'sonner'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCreatePeriod } from '@/hooks/usePeriods'

export function CreatePeriodDialog({ defaultRent }: { defaultRent: number }) {
  const [open, setOpen] = useState(false)
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [rent, setRent] = useState<string>(String(defaultRent))
  const { mutate, isPending } = useCreatePeriod()

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const r = Number(rent)
    if (!Number.isFinite(r) || r <= 0) {
      toast.error('Alquiler inválido')
      return
    }
    mutate(
      { year, month, total_rent: r },
      {
        onSuccess: () => { toast.success('Período creado'); setOpen(false) },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Error'),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Crear período</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Crear período mensual</DialogTitle>
          <DialogDescription>Se generan los cargos para los 4 negocios.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="year">Año</Label>
              <Input id="year" type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="month">Mes</Label>
              <Input id="month" type="number" min={1} max={12} value={month}
                onChange={(e) => setMonth(Number(e.target.value))} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rent">Alquiler total</Label>
            <Input id="rent" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} />
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isPending}>{isPending ? 'Creando…' : 'Crear'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
