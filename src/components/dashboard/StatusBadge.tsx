import { Badge } from '@/components/ui/badge'

export type PaymentStatus = 'paid' | 'partial' | 'unpaid' | 'overdue'

export function StatusBadge({ status }: { status: PaymentStatus }) {
  switch (status) {
    case 'paid':
      return <Badge variant="success">Al día</Badge>
    case 'partial':
      return <Badge variant="warning">Parcial</Badge>
    case 'overdue':
      return <Badge variant="danger">Vencido</Badge>
    default:
      return <Badge variant="muted">Pendiente</Badge>
  }
}

export function calcStatus(
  due: number,
  paid: number,
  dueDay: number,
  year = new Date().getFullYear(),
  month = new Date().getMonth() + 1,
): PaymentStatus {
  if (due <= 0) return 'paid'
  if (paid >= due) return 'paid'
  const dueDate = new Date(year, month - 1, dueDay, 23, 59, 59)
  const overdue = new Date() > dueDate
  if (paid > 0 && paid < due) return overdue ? 'overdue' : 'partial'
  return overdue ? 'overdue' : 'unpaid'
}
