import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { getServiceSupabase } from '@/lib/supabase'

interface UpcomingService {
  id: string
  service_name: string
  service_date: string
  service_time: string | null
  provider: string | null
  booking: {
    client: { name: string } | null
  } | null
}

function formatDayLabel(dateStr: string, today: string, tomorrow: string): string {
  if (dateStr === today) return 'Today'
  if (dateStr === tomorrow) return 'Tomorrow'
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}

export default async function RemindersPage() {
  const supabase = getServiceSupabase()

  const now = new Date()
  const today = now.toISOString().slice(0, 10)
  const sevenDaysOut = new Date(now)
  sevenDaysOut.setDate(sevenDaysOut.getDate() + 7)
  const endDate = sevenDaysOut.toISOString().slice(0, 10)

  const tomorrowDate = new Date(now)
  tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const tomorrow = tomorrowDate.toISOString().slice(0, 10)

  const { data: services } = await supabase
    .from('booking_services')
    .select('id, service_name, service_date, service_time, provider, booking:bookings(client:clients(name))')
    .gte('service_date', today)
    .lte('service_date', endDate)
    .order('service_date', { ascending: true })
    .order('service_time', { ascending: true, nullsFirst: false })

  const rows = (services ?? []) as unknown as UpcomingService[]

  // Group by date
  const grouped = rows.reduce<Record<string, UpcomingService[]>>((acc, s) => {
    const key = s.service_date
    if (!acc[key]) acc[key] = []
    acc[key].push(s)
    return acc
  }, {})

  const sortedDates = Object.keys(grouped).sort()

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <Link href="/admin/commissions"
          className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <ChevronLeft size={16} /> Back
        </Link>
        <h1 className="text-2xl font-semibold text-gray-900">Upcoming Services</h1>
        <span className="text-sm text-gray-400">— next 7 days</span>
      </div>

      {sortedDates.length === 0 ? (
        <div className="rounded border border-gray-200 bg-white px-6 py-12 text-center text-sm text-gray-400">
          No services scheduled in the next 7 days.
        </div>
      ) : (
        <div className="space-y-6">
          {sortedDates.map(date => (
            <div key={date} className="overflow-hidden rounded border border-gray-200 bg-white">
              <div className="border-b border-gray-100 bg-gray-50 px-4 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {formatDayLabel(date, today, tomorrow)}
                  <span className="ml-2 font-normal normal-case text-gray-400">{date}</span>
                </p>
              </div>
              <table className="w-full text-sm">
                <thead className="border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Time</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Service</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Customer</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Provider</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {grouped[date].map(s => (
                    <tr key={s.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5 text-xs text-gray-500 whitespace-nowrap">
                        {s.service_time ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-gray-800">
                        {s.service_name}
                      </td>
                      <td className="px-4 py-2.5 text-gray-600">
                        {(s.booking?.client as any)?.name ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-gray-500">
                        {s.provider ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
