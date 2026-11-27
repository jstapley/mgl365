import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type AdminRole = 'admin' | 'staff'

/**
 * Returns the role of the currently authenticated user.
 * Defaults to 'admin' for existing users without a role set.
 * Cached per-request via React cache() so multiple server components
 * calling this won't trigger multiple Supabase auth calls.
 */
export const getAdminRole = cache(async (): Promise<AdminRole> => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.user_metadata?.role === 'staff' ? 'staff' : 'admin'
})

/**
 * Throws an error if the current user is not an admin.
 * Call this at the top of any write server action.
 */
export async function requireAdmin(): Promise<void> {
  const role = await getAdminRole()
  if (role !== 'admin') {
    throw new Error('Unauthorized: admin access required')
  }
}
