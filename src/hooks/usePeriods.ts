import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { MonthlyPeriod, BusinessCharge, Business, Payment, ServiceCost } from '@/types/database'

export function useCurrentPeriod() {
  return useQuery({
    queryKey: ['period', 'current'],
    queryFn: async () => {
      const now = new Date()
      const year = now.getFullYear()
      const month = now.getMonth() + 1
      const { data, error } = await supabase
        .from('monthly_periods')
        .select('*')
        .eq('year', year)
        .eq('month', month)
        .maybeSingle()
      if (error) throw error
      return (data as MonthlyPeriod | null) ?? null
    },
  })
}

export function usePeriod(periodId: string | null | undefined) {
  return useQuery({
    enabled: !!periodId,
    queryKey: ['period', periodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('monthly_periods')
        .select('*')
        .eq('id', periodId!)
        .maybeSingle()
      if (error) throw error
      return (data as MonthlyPeriod | null) ?? null
    },
  })
}

export function usePeriods() {
  return useQuery({
    queryKey: ['periods'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('monthly_periods')
        .select('*')
        .order('year', { ascending: false })
        .order('month', { ascending: false })
      if (error) throw error
      return (data ?? []) as MonthlyPeriod[]
    },
  })
}

export function useBusinesses() {
  return useQuery({
    queryKey: ['businesses'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('businesses')
        .select('*')
        .eq('active', true)
        .order('name')
      if (error) throw error
      return (data ?? []) as Business[]
    },
  })
}

export function useAdminBusinesses() {
  return useQuery({
    queryKey: ['businesses', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('businesses').select('*').order('name')
      if (error) throw error
      return (data ?? []) as Business[]
    },
  })
}

export function usePeriodCharges(periodId: string | null | undefined) {
  return useQuery({
    enabled: !!periodId,
    queryKey: ['charges', periodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('business_charges')
        .select('*')
        .eq('period_id', periodId!)
      if (error) throw error
      return (data ?? []) as BusinessCharge[]
    },
  })
}

export function usePeriodPayments(periodId: string | null | undefined) {
  return useQuery({
    enabled: !!periodId,
    queryKey: ['payments', periodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('*')
        .eq('period_id', periodId!)
        .order('payment_date', { ascending: false })
      if (error) throw error
      return (data ?? []) as Payment[]
    },
  })
}

export function usePeriodServices(periodId: string | null | undefined) {
  return useQuery({
    enabled: !!periodId,
    queryKey: ['services', periodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_costs')
        .select('*')
        .eq('period_id', periodId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as ServiceCost[]
    },
  })
}

export function useCreatePeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ year, month, total_rent }: { year: number; month: number; total_rent: number }) => {
      const { data, error } = await supabase
        .from('monthly_periods')
        .insert({ year, month, total_rent })
        .select()
        .single()
      if (error) throw error
      return data as MonthlyPeriod
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['period'] })
      qc.invalidateQueries({ queryKey: ['periods'] })
    },
  })
}

export function useUpdatePeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Pick<MonthlyPeriod, 'total_rent' | 'status'>> }) => {
      const { data, error } = await supabase
        .from('monthly_periods')
        .update(patch)
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data as MonthlyPeriod
    },
    onSuccess: (period) => {
      qc.invalidateQueries({ queryKey: ['period'] })
      qc.invalidateQueries({ queryKey: ['periods'] })
      qc.invalidateQueries({ queryKey: ['charges', period.id] })
      qc.invalidateQueries({ queryKey: ['history'] })
    },
  })
}

export function useDeletePeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('monthly_periods').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['period'] })
      qc.invalidateQueries({ queryKey: ['periods'] })
      qc.invalidateQueries({ queryKey: ['history'] })
    },
  })
}
