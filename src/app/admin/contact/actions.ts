'use server'

import { revalidatePath } from 'next/cache'
import { getServiceSupabase } from '@/lib/supabase'
import { requireAdmin } from '@/lib/auth'
import type { ContactStatus } from '@/types'

export async function updateContactStatus(id: string, status: ContactStatus) {
  await requireAdmin()
  const supabase = getServiceSupabase()
  const { error } = await supabase
    .from('contact_submissions')
    .update({ status })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/admin/contact')
}
