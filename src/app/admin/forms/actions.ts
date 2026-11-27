'use server'

import { revalidatePath } from 'next/cache'
import { getServiceSupabase } from '@/lib/supabase'
import { requireAdmin } from '@/lib/auth'

export async function saveLiabilityForm(villaId: string, _prev: string | null, formData: FormData): Promise<string> {
  await requireAdmin()
  const supabase = getServiceSupabase()
  const content = formData.get('content') as string

  const { data: existing } = await supabase
    .from('liability_forms')
    .select('id')
    .eq('villa_id', villaId)
    .maybeSingle()

  let error
  if (existing) {
    ;({ error } = await supabase
      .from('liability_forms')
      .update({ content, updated_at: new Date().toISOString() })
      .eq('villa_id', villaId))
  } else {
    ;({ error } = await supabase
      .from('liability_forms')
      .insert({ villa_id: villaId, content, updated_at: new Date().toISOString() }))
  }

  if (error) return error.message

  revalidatePath('/admin/forms/liability')
  return 'ok'
}
