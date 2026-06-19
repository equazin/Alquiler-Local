import { Badge } from '@/components/ui/badge'

export type PaymentStatus = 'paid' | 'partial' | 'unpaid'

export function StatusBadge({ status }: { status: PaymentStatus }) {
  switch (status) {
    case 'paid':
      return <Badge variant="success">Al día</Badge>
    case 'partial':
      return <Badge variant="warning">Parcial</Badge>
    default:
      return <Badge variant="muted">Pendiente</Badge>
  }
}

export function calcStatus(due: number, paid: number): PaymentStatus {
  if (due <= 0) return 'paid'
  if (paid >= due) return 'paid'
  if (paid > 0 && paid < due) return 'partial'
  return 'unpaid'
}
