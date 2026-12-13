// TEMP preview harness (tidak di-commit)
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './app/index.css'
import { AppLayout } from '@/shared/ui/AppLayout'
import { DashboardPage } from '@/pages/dashboard'
import { useAuthStore } from '@/features/auth/store'

useAuthStore.setState({ user: { id: '1', name: 'Medina Putri', email: 'medina@example.com', status: 'active', roles: [{ name: 'Member', slug: 'member' }] } as never, isAuthenticated: true, isLoading: false, accessToken: 'x' })
const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={qc}>
    <MemoryRouter initialEntries={['/dashboard']}>
      <AppLayout><DashboardPage /></AppLayout>
    </MemoryRouter>
  </QueryClientProvider>,
)
