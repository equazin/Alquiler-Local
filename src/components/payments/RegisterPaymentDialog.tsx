import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Paperclip } from 'lucide-react'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { supabase } from '@/lib/supabase'
import { deleteReceipt, uploadReceipt } from '@/lib/storage'
import { useAuth } from '@/hooks/useAuth'
import type { PaymentMethod } from '@/types/database'

interface Props {
  periodId: string
  businessId: string
  trigger?: React.ReactNode
  pending?: number
  disabled?: boolean
}

const paymentSchema = z.object({
  amount: z.string().min(1, 'Ingresá un monto').refine((value) => Number.isFinite(Number(value)) && Number(value) > 0, 'Monto inválido'),
  date: z.string().min(1, 'Ingresá la fecha'),
  method: z.enum(['transferencia', 'efectivo', 'cheque', 'otro']),
  notes: z.string().max(300, 'Máximo 300 caracteres'),
})

type PaymentForm = z.infer<typeof paymentSchema>

export function RegisterPaymentDialog({ periodId, businessId, trigger, pending, disabled = false }: Props) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('transferencia')
  const { register, handleSubmit, reset: resetForm, setValue, formState: { errors } } = useForm<PaymentForm>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().slice(0, 10),
      method: 'transferencia',
      notes: '',
    },
  })

  function reset() {
    setFile(null)
    setSelectedMethod('transferencia')
    resetForm({ amount: '', date: new Date().toISOString().slice(0, 10), method: 'transferencia', notes: '' })
  }

  async function onSubmit(values: PaymentForm) {
    const amt = Number(values.amount)
    if (pending !== undefined && pending > 0 && amt > pending) {
      const accepted = window.confirm(
        `El pago supera el pendiente por ${new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(amt - pending)}. ¿Registrar como saldo a favor?`,
      )
      if (!accepted) return
    }
    setLoading(true)
    try {
      let receiptUrl: string | null = null
      if (file) {
        try {
          receiptUrl = await uploadReceipt(businessId, file)
        } catch (err) {
          toast.error('No pude subir el comprobante: ' + (err instanceof Error ? err.message : ''))
          setLoading(false)
          return
        }
      }
      const { error } = await supabase.from('payments').insert({
        period_id: periodId,
        business_id: businessId,
        amount: amt,
        payment_date: values.date,
        payment_method: values.method,
        notes: values.notes || null,
        receipt_url: receiptUrl,
        registered_by: user?.id,
      })
      if (error) {
        if (receiptUrl) await deleteReceipt(receiptUrl).catch(() => undefined)
        toast.error(error.message)
        return
      }
      toast.success('Pago registrado')
      setOpen(false)
      reset()
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['history'] })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button disabled={disabled}>Registrar pago</Button>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar pago</DialogTitle>
          <DialogDescription>Cargá el monto que pagaste en este período.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="amount">Monto</Label>
            <Input id="amount" inputMode="decimal" placeholder="0" {...register('amount')} />
            {errors.amount && <p className="text-xs text-red-600">{errors.amount.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="date">Fecha</Label>
            <Input id="date" type="date" {...register('date')} />
          </div>
          <div className="space-y-1.5">
            <Label>Método</Label>
            <Select value={selectedMethod} onValueChange={(v) => {
              setSelectedMethod(v as PaymentMethod)
              setValue('method', v as PaymentMethod, { shouldValidate: true })
            }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="transferencia">Transferencia</SelectItem>
                <SelectItem value="efectivo">Efectivo</SelectItem>
                <SelectItem value="cheque">Cheque</SelectItem>
                <SelectItem value="otro">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notes">Notas</Label>
            <Textarea id="notes" placeholder="Motivo, referencia o aclaración" {...register('notes')} />
            {errors.notes && <p className="text-xs text-red-600">{errors.notes.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="receipt" className="flex items-center gap-1">
              <Paperclip className="h-3.5 w-3.5" /> Comprobante (opcional)
            </Label>
            <Input
              id="receipt"
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file && (
              <div className="text-xs text-muted-foreground">{file.name} · máximo 10 MB</div>
            )}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Guardar'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
