// Tipado manual del schema. Si más adelante usás `supabase gen types`,
// podés reemplazar este archivo con el output.

export type UserRole = 'admin' | 'business'
export type PeriodStatus = 'open' | 'closed'
export type ServiceType =
  | 'luz' | 'agua' | 'gas' | 'internet'
  | 'expensas' | 'abl' | 'tgi' | 'api' | 'otro'
export type PaymentMethod = 'transferencia' | 'efectivo' | 'cheque' | 'otro'

export interface Business {
  id: string
  name: string
  responsible_name: string
  percentage: number
  color: string
  active: boolean
  created_at: string
}

export interface AppUser {
  id: string
  business_id: string | null
  role: UserRole
  full_name: string
  email: string
  created_at: string
}

export interface MonthlyPeriod {
  id: string
  year: number
  month: number
  total_rent: number
  status: PeriodStatus
  created_at: string
  closed_at: string | null
}

export interface ServiceCost {
  id: string
  period_id: string
  service_type: ServiceType
  description: string | null
  total_amount: number
  created_by: string | null
  created_at: string
}

export interface BusinessCharge {
  id: string
  period_id: string
  business_id: string
  percentage_applied: number
  rent_amount: number
  services_amount: number
  total_due: number
  generated_at: string
}

export interface Payment {
  id: string
  period_id: string
  business_id: string
  amount: number
  payment_date: string
  payment_method: PaymentMethod
  notes: string | null
  receipt_url: string | null
  registered_by: string | null
  reversal_of: string | null
  created_at: string
}

export interface Settings {
  id: number
  current_total_rent: number
  payment_due_day: number
  late_fee_percentage: number
  notification_emails: string[]
}

type TableDef<R> = { Row: R; Insert: Partial<R>; Update: Partial<R> }

export interface Database {
  public: {
    Tables: {
      businesses: TableDef<Business>
      users: TableDef<AppUser>
      monthly_periods: TableDef<MonthlyPeriod>
      service_costs: TableDef<ServiceCost>
      business_charges: TableDef<BusinessCharge>
      payments: TableDef<Payment>
      settings: TableDef<Settings>
    }
    Views: Record<string, never>
    Functions: {
      reverse_payment: {
        Args: { p_payment_id: string; p_reason: string }
        Returns: Payment
      }
      update_business_percentages: {
        Args: { p_percentages: Record<string, number> }
        Returns: undefined
      }
      set_business_active: {
        Args: { p_business_id: string; p_active: boolean }
        Returns: undefined
      }
    }
    Enums: {
      user_role: UserRole
      period_status: PeriodStatus
      service_type: ServiceType
    }
  }
}
