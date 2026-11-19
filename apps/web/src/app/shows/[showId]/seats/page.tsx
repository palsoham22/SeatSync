'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { apiClient, SeatAvailabilityResponse, SeatAvailabilityItem } from '@/lib/api-client';
import { useAuth } from '@/context/auth-context';
import { SeatMap } from '@/components/seats/seat-map';
import { SeatLegend } from '@/components/seats/seat-legend';
import { SeatSummary } from '@/components/seats/seat-summary';
import { formatDate, formatTime, generateUUID } from '@/lib/utils';

export default function ShowSeatsPage() {
  const params = useParams();
  const router = useRouter();
  const showId = params.showId as string;

  const { token, isAuthenticated } = useAuth();

  const [availability, setAvailability] = useState<SeatAvailabilityResponse | null>(null);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<SeatAvailabilityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [holding, setHolding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch real-time seat availability
  const loadSeatMap = useCallback(async () => {
    if (!showId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.shows.getSeats(showId);
      setAvailability(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load auditorium seating');
    } finally {
      setLoading(false);
    }
  }, [showId]);

  useEffect(() => {
    loadSeatMap();
  }, [loadSeatMap]);

  // Toggle seat selection
  function handleToggleSeat(seat: SeatAvailabilityItem) {
    setError(null);
    if (selectedSeatIds.includes(seat.seatId)) {
      setSelectedSeatIds((prev) => prev.filter((id) => id !== seat.seatId));
      setSelectedSeats((prev) => prev.filter((s) => s.seatId !== seat.seatId));
    } else {
      if (selectedSeatIds.length >= 10) {
        setError('Maximum 10 seats can be selected per booking.');
        return;
      }
      setSelectedSeatIds((prev) => [...prev, seat.seatId]);
      setSelectedSeats((prev) => [...prev, seat]);
    }
  }

  function handleRemoveSeat(seatId: string) {
    setSelectedSeatIds((prev) => prev.filter((id) => id !== seatId));
    setSelectedSeats((prev) => prev.filter((s) => s.seatId !== seatId));
  }

  function handleClearAll() {
    setSelectedSeatIds([]);
    setSelectedSeats([]);
    setError(null);
  }

  // Reserve Hold and Create Booking
  async function handleProceed() {
    if (selectedSeatIds.length === 0) {
      setError('Please select at least one seat to proceed.');
      return;
    }

    if (!isAuthenticated || !token) {
      // Redirect to login preserving the show seats destination
      router.push(`/login?redirect=/shows/${showId}/seats`);
      return;
    }

    setHolding(true);
    setError(null);

    try {
      // 1. Acquire seat hold via Pessimistic Locking
      const holdKey = generateUUID();
      const hold = await apiClient.holds.create(
        showId,
        selectedSeatIds,
        token,
        'PESSIMISTIC',
        holdKey,
      );

      // 2. Create PENDING booking from the acquired hold
      const bookingKey = generateUUID();
      const booking = await apiClient.bookings.create(
        {
          holdId: hold.holdId,
          showId,
          seatIds: selectedSeatIds,
        },
        token,
        bookingKey,
      );

      // 3. Navigate to checkout page
      router.push(`/checkout/${booking.id}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reserve seats';
      const status = typeof err === 'object' && err !== null && 'status' in err ? (err as { status: number }).status : 0;
      // If 409 conflict, reload seat map
      if (status === 409 || msg.toLowerCase().includes('already') || msg.toLowerCase().includes('conflict')) {
        setError('One or more of your chosen seats were just reserved by another user. Seat map has been refreshed.');
        await loadSeatMap();
        setSelectedSeatIds([]);
        setSelectedSeats([]);
      } else {
        setError(msg);
      }
    } finally {
      setHolding(false);
    }
  }

  if (loading && !availability) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 animate-pulse space-y-8">
        <div className="h-20 bg-slate-900 rounded-2xl" />
        <div className="h-96 bg-slate-900 rounded-3xl" />
      </div>
    );
  }

  if (error && !availability) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="text-3xl">⚠️</div>
        <h2 className="text-xl font-bold text-white">Auditorium Unavailable</h2>
        <p className="text-slate-400 text-sm">{error}</p>
        <Link
          href="/movies"
          className="inline-block px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
        >
          Back to Movies
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
      {/* Show Header Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl border border-slate-800 bg-slate-900/60 backdrop-blur-md">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-indigo-400 font-semibold uppercase tracking-wider">
            <Link href={`/movies/${availability?.movie?.id}`} className="hover:underline">
              ← {availability?.movie?.title}
            </Link>
            <span>•</span>
            <span>{availability?.movie?.genre}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {availability?.movie?.title}
          </h1>
          <p className="text-xs text-slate-400">
            {availability?.theatre?.name} • {availability?.screen?.name} ({availability?.theatre?.city})
          </p>
        </div>

        <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-6">
          <div className="text-right space-y-0.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase block">Showtime</span>
            <span className="text-sm font-bold text-white block">
              {availability?.startTime ? formatDate(availability.startTime) : ''}
            </span>
            <span className="text-xs font-semibold text-indigo-400 block">
              {availability?.startTime ? formatTime(availability.startTime) : ''}
            </span>
          </div>
          <button
            onClick={() => loadSeatMap()}
            className="p-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            title="Refresh availability"
          >
            <svg className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Seat Map & Summary Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Side: Seat Map & Legend */}
        <div className="lg:col-span-8 rounded-3xl border border-slate-800 bg-slate-900/30 p-6 space-y-6">
          <SeatLegend />

          {availability && (
            <SeatMap
              rows={availability.rows}
              selectedSeatIds={selectedSeatIds}
              onToggleSeat={handleToggleSeat}
              maxSeats={10}
            />
          )}
        </div>

        {/* Right Side: Order Summary & Hold Engine */}
        <div className="lg:col-span-4 sticky top-24">
          <SeatSummary
            selectedSeats={selectedSeats}
            onRemoveSeat={handleRemoveSeat}
            onClear={handleClearAll}
            onProceed={handleProceed}
            loading={holding}
            error={error}
          />
        </div>
      </div>
    </div>
  );
}
