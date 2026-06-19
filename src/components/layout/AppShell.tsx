import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LogOut, Home, Wallet, Settings as Cog, History, BarChart3 } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

const navItems = [
  { to: '/', label: 'Inicio', icon: Home },
  { to: '/pagos', label: 'Pagos', icon: Wallet },
  { to: '/historico', label: 'Histórico', icon: History },
  { to: '/reportes', label: 'Reportes', icon: BarChart3, adminOnly: true },
  { to: '/config', label: 'Config', icon: Cog, adminOnly: true },
]

export default function AppShell() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const visibleItems = navItems.filter((i) => !i.adminOnly || user?.role === 'admin')

  async function handleLogout() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-card/80 backdrop-blur-xl">
        <div className="container flex items-center justify-between h-12">
          <div className="flex items-center gap-2.5">
            <div className="text-[15px] font-semibold tracking-[-0.02em]">Costos del Local</div>
            <span className="text-[11px] text-muted-foreground font-medium bg-foreground/5 rounded-full px-2 py-0.5">
              {user?.role === 'admin' ? 'Admin' : user?.full_name}
            </span>
          </div>
          <Button variant="ghost" size="icon" className="text-muted-foreground" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="flex-1 container py-5 pb-24">
        <Outlet />
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-border/60 bg-card/80 backdrop-blur-xl">
        <div
          className="container grid max-w-md mx-auto"
          style={{ gridTemplateColumns: `repeat(${visibleItems.length}, minmax(0, 1fr))` }}
        >
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors',
                  isActive ? 'text-foreground' : 'text-muted-foreground/60',
                )
              }
            >
              <item.icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
