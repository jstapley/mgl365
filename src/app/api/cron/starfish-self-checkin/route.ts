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

const STARFISH_VILLAS = ['starfish house lower', 'starfish house upper']

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = getServiceSupabase()
  const today = antiguaToday()
  const targetCheckIn = addDays(today, 7)

  // Fetch the template
  const { data: tmpl, error: tmplError } = await supabase
    .from('email_templates')
    .select('*')
    .eq('trigger', 'starfish_self_checkin')
    .eq('active', true)
    .single()

  if (tmplError || !tmpl) {
    console.log('[starfish-self-checkin] Template not found or inactive')
    return NextResponse.json({ error: 'Template not found or inactive' }, { status: 500 })
  }

  // Find confirmed bookings checking in exactly 7 days from now, not yet sent
  const { data: bookings, error: bookingsError } = await supabase
    .from('bookings')
    .select('id, check_in, check_out, villas(name), clients(name, email)')
    .eq('check_in', targetCheckIn)
    .eq('status', 'confirmed')
    .is('self_checkin_sent_at', null)

  if (bookingsError) {
    console.error('[starfish-self-checkin] DB error:', bookingsError.message)
    return NextResponse.json({ error: bookingsError.message }, { status: 500 })
  }

  // Filter to Starfish House villas only
  const starfishBookings = (bookings ?? []).filter(b => {
    const villaName = ((b as any).villas?.name ?? '').toLowerCase()
    return STARFISH_VILLAS.some(v => villaName.includes(v))
  })

  if (starfishBookings.length === 0) {
    console.log('[starfish-self-checkin] No Starfish check-ins in 7 days:', targetCheckIn)
    return NextResponse.json({ sent: 0, date: today, target_check_in: targetCheckIn })
  }

  const results: { id: string; status: string }[] = []

  for (const booking of starfishBookings) {
    const client = (booking as any).clients
    const villaName = (booking as any).villas?.name ?? 'your villa'

    if (!client?.email) {
      results.push({ id: booking.id, status: 'skipped: no email' })
      continue
    }

    const checkInFmt = booking.check_in ? formatDate(booking.check_in) : ''
    const checkOutFmt = booking.check_out ? formatDate(booking.check_out) : ''
    const nights = booking.check_in && booking.check_out
      ? Math.round((new Date(booking.check_out).getTime() - new Date(booking.check_in).getTime()) / (1000 * 60 * 60 * 24))
      : null

    const vars: Record<string, string> = {
      guest_name: client.name ?? '',
      guest_first_name: (client.name ?? '').split(' ')[0],
      villa_name: villaName,
      check_in: checkInFmt,
      check_out: checkOutFmt,
      nights: nights ? String(nights) : '',
    }

    const subject = applyTemplate(tmpl.subject, vars)
    const bodyText = applyTemplate(tmpl.body, vars)

    const bodyHtml = `
      <div style="font-family: sans-serif; max-width: 600px; color: #333;">
        <div style="background: #1c4f6a; padding: 24px 32px; margin-bottom: 24px;">
          <p style="color: white; margin: 0; font-size: 18px; font-weight: 600;">MGL 365 Management</p>
          <p style="color: rgba(255,255,255,0.7); margin: 4px 0 0; font-size: 13px;">${villaName}</p>
        </div>
        <div style="padding: 0 32px 32px;">
          ${bodyText
            .split(/\n\n+/)
            .map(p => `<p style="margin: 0 0 14px 0; font-size: 14px; line-height: 1.8;">${p.replace(/\n/g, '<br>')}</p>`)
            .join('')}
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
      console.error('[starfish-self-checkin] Resend error for booking', booking.id, emailError)
      results.push({ id: booking.id, status: `email error: ${JSON.stringify(emailError)}` })
      continue
    }

    // Mark as sent so it won't fire again
    await supabase
      .from('bookings')
      .update({ self_checkin_sent_at: new Date().toISOString() })
      .eq('id', booking.id)

    results.push({ id: booking.id, status: 'sent' })
    console.log('[starfish-self-checkin] Sent self check-in email for booking', booking.id)
  }

  console.log('[starfish-self-checkin]', JSON.stringify({ date: today, target_check_in: targetCheckIn, results }))
  return NextResponse.json({ date: today, target_check_in: targetCheckIn, results })
}
