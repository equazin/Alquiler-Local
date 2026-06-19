import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { BusinessCharge, MonthlyPeriod, Payment } from '@/types/database'

/**
 * Trae TODOS los períodos + sus cargos + sus pagos en 3 queries.
 * Usado por Reportes y para cálculos de saldo arrastrado.
 */
export function useAllHistory() {
  return useQuery({
    queryKey: ['history', 'all'],
    queryFn: async () => {
      const [periodsRes, chargesRes, paymentsRes] = await Promise.all([
        supabase.from('monthly_periods').select('*').order('year').order('month'),
        supabase.from('business_charges').select('*'),
        supabase.from('payments').select('*'),
      ])
      if (periodsRes.error) throw periodsRes.error
      if (chargesRes.error) throw chargesRes.error
      if (paymentsRes.error) throw paymentsRes.error
      return {
        periods: (periodsRes.data ?? []) as MonthlyPeriod[],
        charges: (chargesRes.data ?? []) as BusinessCharge[],
        payments: (paymentsRes.data ?? []) as Payment[],
      }
    },
  })
}
