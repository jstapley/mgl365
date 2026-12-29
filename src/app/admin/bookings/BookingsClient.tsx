'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import type { Booking, BookingStatus } from '@/types'

const STATUS_STYLES: Record<BookingStatus, string> = {
  pending:   'bg-yellow-100 text-yellow-700',
  confirmed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-600',
  completed: 'bg-gray-100 text-gray-600',
  imported:  'bg-blue-100 text-blue-600',
}

function formatDate(dateStr: string) {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

function formatDateShort(dateStr: string) {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric',
  })
}

function sortBookings(list: Booking[], tab: 'active' | 'archive'): Booking[] {
  const today = new Date().toISOString().slice(0, 10)
  if (tab === 'active') {
    return [...list].sort((a, b) => {
      // In-house (checked in, not yet out) → top, sorted by check_out ascending
      const aInHouse = a.check_in <= today
      const bInHouse = b.check_in <= today
      if (aInHouse && !bInHouse) return -1
      if (!aInHouse && bInHouse) return 1
      if (aInHouse && bInHouse) return a.check_out.localeCompare(b.check_out)
      // Both upcoming → sort by check_in ascending
      return a.check_in.localeCompare(b.check_in)
    })
  }
  // Archive: most recent first
  return [...list].sort((a, b) => b.check_out.localeCompare(a.check_out))
}

const PAGE_SIZE = 20

export default function BookingsClient({ bookings }: { bookings: Booking[] }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState<'active' | 'archive'>('active')

  const today = new Date().toISOString().slice(0, 10)
  const tabBookings = bookings.filter(b =>
    tab === 'active' ? b.check_out >= today : b.check_out < today
  )

  const q = query.trim().toLowerCase()
  const filtered = sortBookings(
    q
      ? tabBookings.filter(b =>
          b.client?.name.toLowerCase().includes(q) ||
          b.villa?.name.toLowerCase().includes(q) ||
          b.check_in.includes(q) ||
          b.check_out.includes(q)
        )
      : tabBookings,
    tab
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function handleSearch(value: string) {
    setQuery(value)
    setPage(1)
  }

  function handleTab(value: 'active' | 'archive') {
    setTab(value)
    setQuery('')
    setPage(1)
  }

  return (
    <>
      <div className="mb-4 flex gap-1 border-b border-gray-200">
        {(['active', 'archive'] as const).map(t => (
          <button
            key={t}
            onClick={() => handleTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize border-b-2 -mb-px transition-colors ${
              tab === t
                ? 'border-[#1f5772] text-[#1f5772]'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mb-4 relative max-w-sm">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          value={query}
          onChange={e => handleSearch(e.target.value)}
          placeholder="Search by guest, villa or date…"
          className="w-full rounded border border-gray-300 pl-9 pr-3 py-2 text-sm outline-none focus:border-[#1f5772]"
        />
      </div>

      {/* Desktop table */}
      <div className="hidden md:block overflow-hidden rounded border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Guest</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Villa</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Check-in</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Check-out</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                    {query ? `No bookings matching "${query}".` : 'No bookings yet.'}
                  </td>
                </tr>
              )}
              {paginated.map((b) => (
                <tr key={b.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{b.client?.name ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-600">{b.villa?.name ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(b.check_in)}</td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(b.check_out)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLES[b.status]}`}>
                      {b.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/admin/bookings/${b.id}`} className="text-[#1f5772] hover:underline">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-2">
        {filtered.length === 0 && (
          <p className="py-8 text-center text-sm text-gray-400">
            {query ? `No bookings matching "${query}".` : 'No bookings yet.'}
          </p>
        )}
        {paginated.map((b) => (
          <Link key={b.id} href={`/admin/bookings/${b.id}`}
            className="block rounded border border-gray-200 bg-white px-4 py-3 hover:bg-gray-50">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium text-gray-900">{b.client?.name ?? '—'}</p>
                  <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLES[b.status]}`}>
                    {b.status}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-gray-500">{b.villa?.name ?? '—'}</p>
                <p className="mt-0.5 text-xs text-gray-400">
                  {formatDateShort(b.check_in)} → {formatDateShort(b.check_out)}
                </p>
              </div>
              <span className="shrink-0 text-sm text-[#1f5772]">View →</span>
            </div>
          </Link>
        ))}
      </div>

      {/* Pagination */}
      {filtered.length > 0 && (
        <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
          <p>
            {((currentPage - 1) * PAGE_SIZE) + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length} booking{filtered.length !== 1 ? 's' : ''}
            {query ? ` matching "${query}"` : ''}
          </p>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="rounded border border-gray-200 px-2.5 py-1 hover:bg-gray-50 disabled:opacity-40"
              >
                ←
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`rounded border px-2.5 py-1 ${
                    p === currentPage
                      ? 'border-[#1f5772] bg-[#1f5772] text-white'
                      : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="rounded border border-gray-200 px-2.5 py-1 hover:bg-gray-50 disabled:opacity-40"
              >
                →
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
