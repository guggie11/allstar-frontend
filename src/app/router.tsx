import { createBrowserRouter, Navigate } from 'react-router-dom'
import { useAuthStore } from '@/features/auth/store'
import { usePermission } from '@/features/auth/usePermission'
import { AppLayout } from '@/shared/ui/AppLayout'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isLoading = useAuthStore((s) => s.isLoading)

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

function PermissionRoute({
  children,
  permission,
}: {
  children: React.ReactNode
  permission: string
}) {
  const allowed = usePermission(permission)
  if (!allowed) return <Navigate to="/forbidden" replace />
  return <>{children}</>
}

function WithLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  )
}

export const router = createBrowserRouter([
  {
    path: '/',
    lazy: async () => {
      const { LandingPage } = await import('../pages/landing')
      return { Component: LandingPage }
    },
  },
  {
    path: '/login',
    lazy: async () => {
      const { LoginPage } = await import('../pages/login')
      return { Component: LoginPage }
    },
  },
  // Pendaftaran mandiri (desain v4 papan 09). Publik: tidak perlu login untuk
  // langkah pertama.
  {
    path: '/daftar',
    lazy: async () => {
      const { DaftarPage } = await import('../pages/daftar')
      return { Component: DaftarPage }
    },
  },
  // Tautan lama ke /register dibawa ke halaman Daftar yang baru.
  { path: '/register', element: <Navigate to="/daftar" replace /> },
  // Terima undangan ayah/ibu kedua (publik, desain v6 papan 2.3).
  {
    path: '/terima-undangan',
    lazy: async () => {
      const { TerimaUndanganPage } = await import('../pages/terima-undangan')
      return { Component: TerimaUndanganPage }
    },
  },
  // Beranda atlet/orang tua, Tahap A (kontrak beranda-atlet.md, desain v8
  // AtletHome.dc.html). Sama kerangka (sidebar atlet) dengan /profil-anak
  // dkk. Login redirect TIDAK diubah (lihat usePermission.ts): orang tua/
  // atlet tetap mendarat di /daftar sampai pendaftaran selesai — Beranda
  // dijangkau lewat sidebar begitu status anak aktif (kontrak §deviation).
  {
    path: '/beranda',
    lazy: async () => {
      const { BerandaPage } = await import('../pages/beranda')
      return {
        Component: () => (
          <ProtectedRoute>
            <BerandaPage />
          </ProtectedRoute>
        ),
      }
    },
  },
  // Profil anak (orang tua), Tahap 1 (desain v6 papan 3.8). Halaman ini
  // punya kerangka sendiri (sidebar atlet), bukan AppLayout admin.
  {
    path: '/profil-anak',
    lazy: async () => {
      const { ProfilAnakPage } = await import('../pages/profil-anak')
      return {
        Component: () => (
          <ProtectedRoute>
            <ProfilAnakPage />
          </ProtectedRoute>
        ),
      }
    },
  },
  // Riwayat lomba (orang tua), Tahap papan 3.6 (desain v6). Sama kerangka
  // (sidebar atlet) dengan /profil-anak, bukan AppLayout admin.
  {
    path: '/riwayat-lomba',
    lazy: async () => {
      const { RiwayatLombaPage } = await import('../pages/riwayat-lomba')
      return {
        Component: () => (
          <ProtectedRoute>
            <RiwayatLombaPage />
          </ProtectedRoute>
        ),
      }
    },
  },
  // Komposisi tubuh (orang tua), papan 3.5 (desain v6). Sama kerangka
  // (sidebar atlet) dengan /profil-anak dan /riwayat-lomba.
  {
    path: '/komposisi-tubuh',
    lazy: async () => {
      const { KomposisiTubuhPage } = await import('../pages/komposisi-tubuh')
      return {
        Component: () => (
          <ProtectedRoute>
            <KomposisiTubuhPage />
          </ProtectedRoute>
        ),
      }
    },
  },
  // Pembayaran (orang tua), kontrak pembayaran.md, desain Pembayaran.dc.html.
  // Sama kerangka (sidebar atlet) dengan /profil-anak dkk.
  {
    path: '/pembayaran',
    lazy: async () => {
      const { PembayaranPage } = await import('../pages/pembayaran')
      return {
        Component: () => (
          <ProtectedRoute>
            <PembayaranPage />
          </ProtectedRoute>
        ),
      }
    },
  },
  // Jadwal latihan (orang tua/atlet), papan 3.2 (kontrak jadwal-latihan.md,
  // desain v6). Sama kerangka (sidebar atlet) dengan /profil-anak dkk.
  {
    path: '/jadwal-latihan',
    lazy: async () => {
      const { JadwalLatihanPage } = await import('../pages/jadwal-latihan')
      return {
        Component: () => (
          <ProtectedRoute>
            <JadwalLatihanPage />
          </ProtectedRoute>
        ),
      }
    },
  },
  {
    path: '/forgot-password',
    lazy: async () => {
      const { ForgotPasswordPage } = await import('../pages/forgot-password')
      return { Component: ForgotPasswordPage }
    },
  },
  {
    path: '/reset-password',
    lazy: async () => {
      const { ResetPasswordPage } = await import('../pages/reset-password')
      return { Component: ResetPasswordPage }
    },
  },
  {
    path: '/verify-email',
    lazy: async () => {
      const { VerifyEmailPage } = await import('../pages/verify-email')
      return { Component: VerifyEmailPage }
    },
  },
  {
    path: '/accept-invitation',
    lazy: async () => {
      const { AcceptInvitationPage } = await import('../pages/accept-invitation')
      return { Component: AcceptInvitationPage }
    },
  },
  {
    path: '/oauth/callback',
    lazy: async () => {
      const { OAuthCallbackPage } = await import('../pages/oauth-callback')
      return { Component: OAuthCallbackPage }
    },
  },
  {
    path: '/oauth/error',
    lazy: async () => {
      const { OAuthErrorPage } = await import('../pages/oauth-error')
      return { Component: OAuthErrorPage }
    },
  },
  {
    path: '/forbidden',
    lazy: async () => {
      const { ForbiddenPage } = await import('../pages/forbidden')
      return { Component: ForbiddenPage }
    },
  },
  {
    path: '/dashboard',
    lazy: async () => {
      const { DashboardPage } = await import('../pages/dashboard')
      return {
        Component: () => (
          <WithLayout>
            <DashboardPage />
          </WithLayout>
        ),
      }
    },
  },
  {
    // The four admin areas now live as tabs inside one console.
    path: '/administration',
    lazy: async () => {
      const { AdministrationPage } = await import('../pages/administration')
      return {
        Component: () => (
          <WithLayout>
            <AdministrationPage />
          </WithLayout>
        ),
      }
    },
  },
  {
    // Proses pendaftaran (Tahap A, design papan 5.2). Admin/head-coach only.
    path: '/pendaftaran',
    lazy: async () => {
      const { PendaftaranPage } = await import('../pages/pendaftaran')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="registration.review">
              <PendaftaranPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Reference data other features point at.
    path: '/categories',
    lazy: async () => {
      const { CategoriesPage } = await import('../pages/categories')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="category.read">
              <CategoriesPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  // The curriculum lives inside Kelola pelatihan; old links land there.
  { path: '/curriculum', element: <Navigate to="/training?tab=kurikulum" replace /> },
  { path: '/curriculum/categories', element: <Navigate to="/training?tab=kurikulum" replace /> },
  {
    // Kelola pelatihan (design v3 board 09). Management only.
    path: '/training',
    lazy: async () => {
      const { TrainingPage } = await import('../pages/training')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="training.read">
              <TrainingPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Pelatihan studio (design v3 board 12): monthly plans per class level.
    path: '/studio',
    lazy: async () => {
      const { StudioPage } = await import('../pages/studio')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="training.read">
              <StudioPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Dashboard coach (design v6 papan 4.1). Coach / head-coach only.
    path: '/coach',
    lazy: async () => {
      const { CoachDashboardPage } = await import('../pages/coach-dashboard')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="sessions.read">
              <CoachDashboardPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Sesi latihan (design v6 papan 4.4). Coach / head-coach only.
    path: '/sesi-latihan',
    lazy: async () => {
      const { SesiLatihanPage } = await import('../pages/sesi-latihan')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="sessions.read">
              <SesiLatihanPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Anggota (design v6 AnggotaManagement.dc.html). Management only.
    path: '/anggota',
    lazy: async () => {
      const { AnggotaPage } = await import('../pages/anggota')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="members.read">
              <AnggotaPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Manajemen coach (design v3 board 10). Management only.
    path: '/coaches',
    lazy: async () => {
      const { CoachesPage } = await import('../pages/coaches')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="training.read">
              <CoachesPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Keuangan · Iuran anggota (kontrak kelola-iuran.md, design
    // IuranManagement.dc.html). Read-only without finance.update.
    path: '/keuangan/iuran',
    lazy: async () => {
      const { IuranPage } = await import('../pages/iuran')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="finance.read">
              <IuranPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Keuangan · Tarif (kontrak tarif.md, design v4 papan 5-manajemen).
    // Read-only without finance.update (the page itself gates editing).
    path: '/keuangan/tarif',
    lazy: async () => {
      const { TarifPage } = await import('../pages/tarif')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="finance.read">
              <TarifPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Keuangan · Honor & gaji Tahap 1 (kontrak honor-tahap1.md, design
    // HonorManagement.dc.html). Gated on payroll.read — intentionally not
    // finance.read, so a coach/head-coach holding only payroll.read (and
    // not finance.read) can still reach the contract/cycle settings.
    path: '/keuangan/honor',
    lazy: async () => {
      const { HonorPage } = await import('../pages/honor')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="payroll.read">
              <HonorPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Honor & pengajuan (Tahap 3, kontrak honor-tahap3.md, design
    // HonorSaya.dc.html). Gated on dashboard.read, not payroll.read — this
    // is the person's OWN slip, not the admin console: staff and coach/
    // head-coach accounts all hold dashboard.read (usePermission.ts
    // postAuthDestination), while parent/athlete registrants never do, so
    // this one permission cleanly matches "coaches and linked staff see
    // it, parents/members don't" without needing a payroll-specific grant.
    // The backend (hs-backend) additionally 404s PAYROLL_NOT_LINKED for
    // anyone without a CoachProfile/StaffMember link.
    path: '/honor-saya',
    lazy: async () => {
      const { HonorSayaPage } = await import('../pages/honor-saya')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="dashboard.read">
              <HonorSayaPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  {
    // Pengaturan · data acuan (PRD v1.4 F-31). Management only.
    path: '/master-data',
    lazy: async () => {
      const { MasterDataPage } = await import('../pages/master-data')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="training.read">
              <MasterDataPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  // Pre-console routes stay alive as redirects so old bookmarks and links
  // do not break.
  { path: '/users', element: <Navigate to="/administration?tab=users" replace /> },
  { path: '/roles', element: <Navigate to="/administration?tab=roles" replace /> },
  { path: '/menus', element: <Navigate to="/administration?tab=menus" replace /> },
  {
    path: '/profile',
    lazy: async () => {
      const { ProfilePage } = await import('../pages/profile')
      return {
        Component: () => (
          <WithLayout>
            <ProfilePage />
          </WithLayout>
        ),
      }
    },
  },
  {
    path: '/audit-logs',
    lazy: async () => {
      const { AuditLogsPage } = await import('../pages/audit-logs')
      return {
        Component: () => (
          <WithLayout>
            <PermissionRoute permission="audit.read">
              <AuditLogsPage />
            </PermissionRoute>
          </WithLayout>
        ),
      }
    },
  },
  { path: '/settings', element: <Navigate to="/administration?tab=settings" replace /> },
  { path: '/appearance', element: <Navigate to="/administration?tab=appearance" replace /> },
  {
    path: '*',
    lazy: async () => {
      const { NotFoundPage } = await import('../pages/not-found')
      return { Component: NotFoundPage }
    },
  },
])
