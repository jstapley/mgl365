import AdminShell from '@/components/admin/AdminShell'
import { getAdminRole } from '@/lib/auth'

export const revalidate = 0

export const metadata = {
  title: 'MGL 365 Admin',
  manifest: '/admin-manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'MGL 365 Admin',
    statusBarStyle: 'black-translucent' as const,
  },
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const role = await getAdminRole()
  return <AdminShell role={role}>{children}</AdminShell>
}
