import ExcelJS from 'exceljs'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatARS, formatDate, formatMonth } from '@/lib/formatters'
import type { Business, BusinessCharge, MonthlyPeriod, Payment } from '@/types/database'

interface ExportData {
  periods: MonthlyPeriod[]
  businesses: Business[]
  charges: BusinessCharge[]
  payments: Payment[]
}

function buildRows({ periods, businesses, charges, payments }: ExportData) {
  const rows: Record<string, string | number>[] = []
  const sorted = [...periods].sort((a, b) =>
    a.year === b.year ? a.month - b.month : a.year - b.year,
  )
  for (const p of sorted) {
    for (const b of businesses) {
      const c = charges.find((x) => x.period_id === p.id && x.business_id === b.id)
      const paid = payments
        .filter((x) => x.period_id === p.id && x.business_id === b.id)
        .reduce((acc, x) => acc + Number(x.amount), 0)
      rows.push({
        Período: formatMonth(p.year, p.month),
        Negocio: b.name,
        Alquiler: Number(c?.rent_amount ?? 0),
        Servicios: Number(c?.services_amount ?? 0),
        Total: Number(c?.total_due ?? 0),
        Pagado: paid,
        Pendiente: Number(c?.total_due ?? 0) - paid,
      })
    }
  }
  return rows
}

function downloadBuffer(buffer: ExcelJS.Buffer, filename: string) {
  const blob = new Blob([buffer as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export async function exportToExcel(data: ExportData) {
  const rows = buildRows(data)
  const workbook = new ExcelJS.Workbook()
  const summary = workbook.addWorksheet('Resumen')
  const summaryHeaders = Object.keys(rows[0] ?? { Período: '', Negocio: '', Alquiler: 0, Servicios: 0, Total: 0, Pagado: 0, Pendiente: 0 })
  summary.columns = summaryHeaders.map((header) => ({ header, key: header, width: 20 }))
  summary.addRows(rows)
  summary.getRow(1).font = { bold: true }

  // Hoja de pagos
  const paymentRows = data.payments.map((p) => {
    const b = data.businesses.find((x) => x.id === p.business_id)
    const period = data.periods.find((x) => x.id === p.period_id)
    return {
      Fecha: formatDate(p.payment_date),
      Período: period ? formatMonth(period.year, period.month) : '',
      Negocio: b?.name ?? '',
      Monto: Number(p.amount),
      Método: p.payment_method,
      Notas: p.notes ?? '',
    }
  })
  const paymentSheet = workbook.addWorksheet('Pagos')
  const paymentHeaders = Object.keys(paymentRows[0] ?? { Fecha: '', Período: '', Negocio: '', Monto: 0, Método: '', Notas: '' })
  paymentSheet.columns = paymentHeaders.map((header) => ({ header, key: header, width: 20 }))
  paymentSheet.addRows(paymentRows)
  paymentSheet.getRow(1).font = { bold: true }
  const buffer = await workbook.xlsx.writeBuffer()
  downloadBuffer(buffer, `costos-local-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export function exportToPDF(data: ExportData) {
  const doc = new jsPDF()
  doc.setFontSize(14)
  doc.text('Costos del Local — Resumen', 14, 16)
  doc.setFontSize(9)
  doc.text(`Generado: ${formatDate(new Date())}`, 14, 22)

  const rows = buildRows(data).map((r) => [
    r.Período, r.Negocio,
    formatARS(Number(r.Alquiler)),
    formatARS(Number(r.Servicios)),
    formatARS(Number(r.Total)),
    formatARS(Number(r.Pagado)),
    formatARS(Number(r.Pendiente)),
  ])

  autoTable(doc, {
    startY: 28,
    head: [['Período', 'Negocio', 'Alquiler', 'Servicios', 'Total', 'Pagado', 'Pendiente']],
    body: rows,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [31, 77, 46] },
  })

  doc.save(`costos-local-${new Date().toISOString().slice(0, 10)}.pdf`)
}

export function exportPeriodToPDF(data: ExportData, periodId: string, businessId?: string) {
  const period = data.periods.find((item) => item.id === periodId)
  if (!period) return
  const businesses = businessId ? data.businesses.filter((item) => item.id === businessId) : data.businesses
  const scoped = {
    periods: [period],
    businesses,
    charges: data.charges.filter((item) => item.period_id === periodId),
    payments: data.payments.filter((item) => item.period_id === periodId),
  }
  const doc = new jsPDF()
  doc.setFontSize(14)
  doc.text(`Detalle · ${formatMonth(period.year, period.month)}`, 14, 16)
  doc.setFontSize(9)
  doc.text(`Generado: ${formatDate(new Date())}`, 14, 22)
  const rows = buildRows(scoped).map((row) => [
    row.Negocio,
    formatARS(Number(row.Alquiler)),
    formatARS(Number(row.Servicios)),
    formatARS(Number(row.Total)),
    formatARS(Number(row.Pagado)),
    formatARS(Number(row.Pendiente)),
  ])
  autoTable(doc, {
    startY: 28,
    head: [['Negocio', 'Alquiler', 'Servicios', 'Total', 'Pagado', 'Pendiente']],
    body: rows,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [31, 77, 46] },
  })
  doc.save(`detalle-${period.year}-${String(period.month).padStart(2, '0')}.pdf`)
}
