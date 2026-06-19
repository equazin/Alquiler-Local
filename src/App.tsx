import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import { AuthProvider } from '@/hooks/useAuth'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import AppShell from '@/components/layout/AppShell'
import LoginPage from '@/pages/LoginPage'
import DashboardPage from '@/pages/DashboardPage'
import PeriodDetailPage from '@/pages/PeriodDetailPage'
import PaymentsPage from '@/pages/PaymentsPage'
import HistoryPage from '@/pages/HistoryPage'
import { Skeleton } from '@/components/ui/skeleton'

const ReportsPage = lazy(() => import('@/pages/ReportsPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<DashboardPage />} />
          <Route path="/periodo/:id" element={<PeriodDetailPage />} />
          <Route path="/pagos" element={<PaymentsPage />} />
          <Route path="/historico" element={<HistoryPage />} />
          <Route
            path="/reportes"
            element={
              <ProtectedRoute adminOnly>
                <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><ReportsPage /></Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/config"
            element={
              <ProtectedRoute adminOnly>
                <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><SettingsPage /></Suspense>
              </ProtectedRoute>
            }
          />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
