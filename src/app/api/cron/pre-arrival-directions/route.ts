import { NextRequest, NextResponse } from 'next/server'
import { getServiceSupabase } from '@/lib/supabase'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

function applyTemplate(template: string, vars: Record<string, string>) {
  return Object.entries(vars).reduce(
    (str, [key, val]) => str.replaceAll(`{{${key}}}`, val),
    template
  )
}

function antiguaToday(): string {
  const now = new Date()
  const antiguaOffset = -4 * 60
  const antiguaDate = new Date(now.getTime() + (antiguaOffset - now.getTimezoneOffset()) * 60000)
  return antiguaDate.toISOString().slice(0, 10)
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'short', month: 'long', day: 'numeric', year: 'numeric',
  })
}

// Villas that receive driving directions email
const DIRECTIONS_VILLAS = ['Water Edge', 'Cool House']

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = getServiceSupabase()
  const today = antiguaToday()
  const in7Days = addDays(today, 7)

  // Fetch the template
  const { data: tmpl, error: tmplError } = await supabase
    .from('email_templates')
    .select('*')
    .eq('trigger', 'pre_arrival_directions')
    .eq('active', true)
    .single()

  if (tmplError || !tmpl) {
    console.error('[pre-arrival-directions] Template not found:', tmplError?.message)
    return NextResponse.json({ error: 'Template not found or inactive' }, { status: 500 })
  }

  // Get the villa IDs for Water Edge and Cool House
  const { data: targetVillas } = await supabase
    .from('villas')
    .select('id')
    .in('name', DIRECTIONS_VILLAS)

  const villaIds = (targetVillas ?? []).map((v: any) => v.id)

  if (villaIds.length === 0) {
    console.warn('[pre-arrival-directions] No matching villas found for:', DIRECTIONS_VILLAS)
    return NextResponse.json({ date: today, results: [] })
  }

  // Find confirmed bookings for these villas checking in exactly 7 days from now
  const { data: bookings, error: bookingsError } = await supabase
    .from('bookings')
    .select('id, check_in, check_out, villas(name), clients(name, email)')
    .eq('check_in', in7Days)
    .eq('status', 'confirmed')
    .is('pre_arrival_directions_sent_at', null)
    .in('villa_id', villaIds)

  if (bookingsError) {
    console.error('[pre-arrival-directions] DB error:', bookingsError.message)
    return NextResponse.json({ error: bookingsError.message }, { status: 500 })
  }

  const results: { id: string; status: string }[] = []

  for (const booking of bookings ?? []) {
    const client = (booking as any).clients
    const villaName = (booking as any).villas?.name ?? 'your villa'

    if (!client?.email) {
      results.push({ id: booking.id, status: 'skipped: no client email' })
      continue
    }

    const checkInFmt = booking.check_in ? formatDate(booking.check_in) : ''
    const checkOutFmt = booking.check_out ? formatDate(booking.check_out) : ''

    const vars: Record<string, string> = {
      guest_name: client.name ?? '',
      guest_first_name: (client.name ?? '').split(' ')[0],
      villa_name: villaName,
      check_in: checkInFmt,
      check_out: checkOutFmt,
    }

    const subject = applyTemplate(tmpl.subject, vars)
    const bodyText = applyTemplate(tmpl.body, vars)

    const bodyHtmlContent = bodyText
      .split(/\n\n+/)
      .map(para => para.trim())
      .filter(Boolean)
      .map(para => `<p style="margin: 0 0 14px 0; font-size: 14px; line-height: 1.8;">${para.replace(/\n/g, '<br>')}</p>`)
      .join('')

    const bodyHtml = `
      <div style="font-family: sans-serif; max-width: 600px; color: #333;">
        <div style="background: #1c4f6a; padding: 24px 32px; margin-bottom: 24px;">
          <p style="color: white; margin: 0; font-size: 18px; font-weight: 600;">MGL 365 Management</p>
          <p style="color: rgba(255,255,255,0.7); margin: 4px 0 0; font-size: 13px;">${villaName}</p>
        </div>
        <div style="padding: 0 32px 32px;">
          ${bodyHtmlContent}
        </div>
      </div>
    `

    const { error: emailError } = await resend.emails.send({
      from: 'MGL 365 Management <info@mgl365antigua.com>',
      to: client.email,
      cc: 'mgl365management@gmail.com',
      replyTo: 'mgl365management@gmail.com',
      subject,
      html: bodyHtml,
    })

    if (emailError) {
      console.error('[pre-arrival-directions] Resend error for booking', booking.id, emailError)
      results.push({ id: booking.id, status: `email error: ${JSON.stringify(emailError)}` })
      continue
    }

    await supabase
      .from('bookings')
      .update({ pre_arrival_directions_sent_at: new Date().toISOString() })
      .eq('id', booking.id)

    results.push({ id: booking.id, status: 'sent' })
    console.log('[pre-arrival-directions] Sent directions email for booking', booking.id)
  }

  console.log('[pre-arrival-directions]', JSON.stringify({ date: today, target_check_in: in7Days, results }))
  return NextResponse.json({ date: today, target_check_in: in7Days, results })
}
