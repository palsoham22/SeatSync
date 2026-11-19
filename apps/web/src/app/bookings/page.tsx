'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiClient, Booking } from '@/lib/api-client';
import { useAuth } from '@/context/auth-context';
import { StatusBadge } from '@/components/ui/badge';
import { formatDate, formatTime, formatCurrency } from '@/lib/utils';

export default function BookingsPage() {
  const router = useRouter();
  const { token, isAuthenticated, isLoading: authLoading } = useAuth();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'CONFIRMED' | 'PENDING' | 'OTHER'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Authentication check
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login?redirect=/bookings');
    }
  }, [authLoading, isAuthenticated, router]);

  // Load customer bookings
  const loadBookings = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.bookings.getMyBookings(token);
      // Sort newest first
      const sorted = (Array.isArray(data) ? data : []).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setBookings(sorted);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve booking history');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      loadBookings();
    }
  }, [token, loadBookings]);

  // Filter bookings
  const filteredBookings = bookings.filter((b) => {
    if (filter === 'CONFIRMED') return b.status === 'CONFIRMED';
    if (filter === 'PENDING') return b.status === 'PENDING';
    if (filter === 'OTHER') return b.status !== 'CONFIRMED' && b.status !== 'PENDING';
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">My Bookings</h1>
          <p className="text-xs text-slate-400 mt-1">
            Access your cinema passes, active seat holds, and complete pending payments.
          </p>
        </div>
        <Link
          href="/movies"
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all self-start sm:self-auto"
        >
          Book New Tickets
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { label: 'All Bookings', value: 'ALL' },
            { label: 'Confirmed Passes', value: 'CONFIRMED' },
            { label: 'Pending Payment', value: 'PENDING' },
            { label: 'Cancelled / Expired', value: 'OTHER' },
          ] as const
        ).map((tab) => {
          const isActive = filter === tab.value;
          return (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={`px-4 py-2 rounded-full text-xs font-medium transition-all ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20 font-semibold'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Bookings List */}
      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-slate-900/60 border border-slate-800" />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
          {error}
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="text-center py-20 rounded-3xl border border-dashed border-slate-800 p-8 space-y-4">
          <div className="w-16 h-16 rounded-full bg-slate-800/80 text-slate-400 flex items-center justify-center mx-auto text-2xl">
            🎟️
          </div>
          <h3 className="text-lg font-bold text-white">No Bookings Found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            You don&apos;t have any bookings matching this category. Select a movie to reserve seats!
          </p>
          <Link
            href="/movies"
            className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
          >
            Browse Movies
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 hover:border-slate-700 hover:bg-slate-900/80 transition-all shadow-lg shadow-black/20"
            >
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={b.status} />
                  <span className="text-xs text-slate-400 font-mono">
                    Ref: <code className="text-indigo-300">{b.id.slice(0, 8)}...</code>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Booked on {formatDate(b.createdAt)}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-white">{b.movie?.title}</h3>

                <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-slate-400">
                  <span>{b.theatre?.name} ({b.screen?.name})</span>
                  <span>•</span>
                  <span>{b.theatre?.city}</span>
                  <span>•</span>
                  <span className="text-slate-300">
                    {b.show?.startTime ? `${formatDate(b.show.startTime)} at ${formatTime(b.show.startTime)}` : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs text-slate-500">Seats:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {b.items?.map((item) => (
                      <span
                        key={item.id}
                        className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 font-mono text-xs font-semibold text-slate-200"
                      >
                        {item.row}-{item.seatNumber}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Price & Actions */}
              <div className="flex sm:flex-col items-center sm:items-end justify-between w-full md:w-auto gap-4 border-t sm:border-t-0 border-slate-800 pt-4 sm:pt-0">
                <div className="text-left sm:text-right">
                  <span className="text-[11px] text-slate-500 block">Total Amount</span>
                  <span className="text-lg font-extrabold text-emerald-400 font-mono">
                    {formatCurrency(b.totalAmount)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {b.status === 'PENDING' && (
                    <Link
                      href={`/checkout/${b.id}`}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition-all"
                    >
                      Pay Now
                    </Link>
                  )}
                  <Link
                    href={`/bookings/${b.id}`}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
                  >
                    View Details →
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
