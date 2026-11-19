'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { apiClient, Booking, Payment } from '@/lib/api-client';
import { useAuth } from '@/context/auth-context';
import { CountdownTimer } from '@/components/ui/countdown-timer';
import { SeatTypeBadge, StatusBadge } from '@/components/ui/badge';
import { formatDate, formatTime, formatCurrency, generateUUID } from '@/lib/utils';

export default function CheckoutPage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = params.bookingId as string;

  const { token, isAuthenticated, isLoading: authLoading } = useAuth();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payment states
  const [method, setMethod] = useState<'UPI' | 'CARD' | 'WALLET'>('UPI');
  const [scenario, setScenario] = useState<'SUCCESS' | 'FAILED' | 'PENDING' | 'TIMEOUT'>('SUCCESS');
  const [paying, setPaying] = useState(false);
  const [paymentResult, setPaymentResult] = useState<Payment | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  // Stable idempotency key for this checkout attempt
  const idempotencyKeyRef = useRef<string>(generateUUID());

  // Protect route
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push(`/login?redirect=/checkout/${bookingId}`);
    }
  }, [authLoading, isAuthenticated, router, bookingId]);

  // Load booking
  const loadBooking = useCallback(async () => {
    if (!token || !bookingId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.bookings.get(bookingId, token);
      setBooking(data);

      if (data.status === 'CONFIRMED') {
        // Already confirmed
        setPaymentResult({
          id: 'existing',
          bookingId: data.id,
          amount: data.totalAmount,
          status: 'SUCCESS',
          method: 'UPI',
          provider: 'MOCK_GATEWAY',
          createdAt: data.updatedAt,
          updatedAt: data.updatedAt,
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve booking');
    } finally {
      setLoading(false);
    }
  }, [bookingId, token]);

  useEffect(() => {
    if (token) {
      loadBooking();
    }
  }, [loadBooking, token]);

  // Handle Payment Initiation
  async function handlePayment() {
    if (!token || !booking) return;

    setPaying(true);
    setPaymentError(null);

    try {
      const res = await apiClient.payments.initiate(
        booking.id,
        {
          method,
          simulationScenario: scenario,
        },
        token,
        idempotencyKeyRef.current,
      );

      setPaymentResult(res);

      if (res.status === 'SUCCESS') {
        // Reload booking to get confirmed status
        await loadBooking();
      } else if (res.status === 'FAILED') {
        setPaymentError(res.errorMessage || 'Payment was declined by payment simulator.');
        // Generate new idempotency key for next attempt
        idempotencyKeyRef.current = generateUUID();
      } else if (res.status === 'PENDING') {
        // Start polling
        startPolling();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payment initiation encountered an error.';
      setPaymentError(msg);
      idempotencyKeyRef.current = generateUUID();
    } finally {
      setPaying(false);
    }
  }

  // Poll for pending payment resolution
  const startPolling = useCallback(() => {
    if (!token || !bookingId) return;
    setIsPolling(true);

    let attempts = 0;
    const maxAttempts = 10;

    const interval = setInterval(async () => {
      attempts++;
      try {
        const payments = await apiClient.payments.getBookingPayments(bookingId, token);
        const latest = payments[0];
        if (latest && latest.status !== 'PENDING') {
          clearInterval(interval);
          setIsPolling(false);
          setPaymentResult(latest);
          if (latest.status === 'SUCCESS') {
            await loadBooking();
          } else {
            setPaymentError(latest.errorMessage || 'Payment did not complete.');
          }
        }
      } catch {
        // Ignore polling error, keep trying
      }

      if (attempts >= maxAttempts) {
        clearInterval(interval);
        setIsPolling(false);
        setPaymentError('Payment confirmation timed out. Please check your booking status.');
      }
    }, 3000);
  }, [bookingId, token, loadBooking]);

  // Cancel booking / Abandon checkout
  async function handleAbandon() {
    if (!token || !booking) return;
    try {
      if (booking.status === 'PENDING') {
        await apiClient.bookings.cancel(booking.id, token);
      }
      router.push('/movies');
    } catch {
      router.push('/movies');
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 animate-pulse space-y-6">
        <div className="h-12 bg-slate-900 rounded-2xl" />
        <div className="h-72 bg-slate-900 rounded-3xl" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <div className="text-3xl">⚠️</div>
        <h2 className="text-xl font-bold text-white">Booking Unavailable</h2>
        <p className="text-xs text-slate-400">{error || 'Could not locate this booking record.'}</p>
        <Link
          href="/movies"
          className="inline-block px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
        >
          Explore Movies
        </Link>
      </div>
    );
  }

  // Payment Success Screen View
  if (paymentResult?.status === 'SUCCESS' || booking.status === 'CONFIRMED') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 space-y-8 animate-in fade-in duration-300">
        <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-emerald-950/30 via-slate-900 to-slate-950 p-8 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto text-2xl shadow-lg shadow-emerald-500/20">
            ✓
          </div>

          <div className="space-y-1">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
              Payment Successful • Tickets Confirmed
            </span>
            <h1 className="text-3xl font-extrabold text-white tracking-tight">
              You&apos;re Going to the Movies!
            </h1>
            <p className="text-xs text-slate-400">
              Your seats have been permanently confirmed in inventory.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-left text-xs space-y-2.5 font-mono">
            <div className="flex justify-between">
              <span className="text-slate-500">Booking ID:</span>
              <span className="text-indigo-300 font-bold">{booking.id}</span>
            </div>
            {paymentResult?.providerTransactionId && (
              <div className="flex justify-between">
                <span className="text-slate-500">Transaction Ref:</span>
                <span className="text-slate-300">{paymentResult.providerTransactionId}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Amount Paid:</span>
              <span className="text-emerald-400 font-bold">{formatCurrency(booking.totalAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Movie &amp; Cinema:</span>
              <span className="text-slate-200">{booking.movie?.title} ({booking.theatre?.name})</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Seats:</span>
              <span className="text-slate-200">
                {booking.items?.map((i) => `${i.row}-${i.seatNumber}`).join(', ')}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              href={`/bookings/${booking.id}`}
              className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-lg shadow-indigo-600/30 transition-all hover:scale-105"
            >
              View Full Cinema Pass &amp; QR →
            </Link>
            <Link
              href="/bookings"
              className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium border border-slate-700 transition-colors"
            >
              Go to My Bookings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Top Banner with Expiration Timer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border border-slate-800 bg-slate-900/60 backdrop-blur-md">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <StatusBadge status={booking.status} />
            <span className="text-xs text-slate-400 font-mono">Ref: {booking.id.slice(0, 8)}...</span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">Checkout &amp; Payment</h1>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">Seat Hold Leased:</span>
          <CountdownTimer
            initialSeconds={300}
            onExpire={() => {
              // Timer expired
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Left Side: Payment Method & Simulation Controls */}
        <div className="md:col-span-7 space-y-6">
          {/* Method Selection */}
          <div className="rounded-3xl border border-slate-800 bg-slate-900/40 p-6 space-y-4">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              1. Select Payment Method
            </h2>

            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  { id: 'UPI', label: 'UPI / QR', icon: '📱', desc: 'GPay, PhonePe, Paytm' },
                  { id: 'CARD', label: 'Card', icon: '💳', desc: 'Debit / Credit Card' },
                  { id: 'WALLET', label: 'Wallet', icon: '👛', desc: 'Paytm, NetBanking' },
                ] as const
              ).map((m) => {
                const isSelected = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`p-3.5 rounded-2xl border flex flex-col items-center text-center transition-all ${
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md shadow-indigo-600/20'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <span className="text-2xl mb-1">{m.icon}</span>
                    <span className="text-xs font-bold">{m.label}</span>
                    <span className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{m.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Simulation Scenario Controls */}
          <div className="rounded-3xl border border-slate-800 bg-slate-900/30 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Simulated Gateway Scenarios
              </h2>
              <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-mono">
                CQRS Simulator
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Choose an execution scenario to test microservice resiliency, idempotency safeguards, and error recovery:
            </p>

            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value as 'SUCCESS' | 'FAILED' | 'PENDING' | 'TIMEOUT')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-indigo-500 font-mono"
            >
              <option value="SUCCESS">SUCCESS — Instant payment confirmation &amp; ticket emission</option>
              <option value="FAILED">FAILED — Payment simulator failure / card decline</option>
              <option value="PENDING">PENDING — Asynchronous processing / background confirmation</option>
              <option value="TIMEOUT">TIMEOUT — Gateway delay with retry resilience</option>
            </select>
          </div>

          {/* Payment Status Notifications */}
          {paymentError && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-start gap-3">
              <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div className="space-y-1">
                <p className="font-bold">Payment Attempt Unsuccessful</p>
                <p>{paymentError}</p>
                <p className="text-[11px] text-rose-300/80">You can safely retry with another method.</p>
              </div>
            </div>
          )}

          {isPolling && (
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs flex items-center gap-3">
              <svg className="w-5 h-5 animate-spin text-indigo-400 shrink-0" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <div>
                <p className="font-bold text-white">Processing Simulated Payment...</p>
                <p className="text-[11px] text-slate-400">Verifying transaction status with CQRS service...</p>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3 pt-2">
            <button
              onClick={handlePayment}
              disabled={paying || isPolling || booking.status === 'CANCELLED' || booking.status === 'EXPIRED'}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold text-sm shadow-xl shadow-emerald-600/30 transition-all hover:scale-[1.01] disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {paying ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <span>Processing {formatCurrency(booking.totalAmount)}...</span>
                </>
              ) : (
                <span>Pay {formatCurrency(booking.totalAmount)} &amp; Confirm Ticket</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleAbandon}
              disabled={paying}
              className="w-full py-2.5 rounded-xl border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-900 text-xs transition-colors"
            >
              Abandon Checkout &amp; Release Seats
            </button>
          </div>
        </div>

        {/* Right Side: Order Summary Card */}
        <div className="md:col-span-5 rounded-3xl border border-slate-800 bg-slate-900/60 p-6 space-y-6">
          <div className="border-b border-slate-800 pb-4">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              2. Order Summary
            </h2>
            <p className="text-xs text-slate-400 mt-1">Review your screening and seat reservation.</p>
          </div>

          {/* Screening Metadata */}
          <div className="space-y-3 text-xs">
            <div>
              <span className="text-slate-500 text-[11px] block">Movie</span>
              <span className="text-base font-bold text-white">{booking.movie?.title}</span>
            </div>

            <div>
              <span className="text-slate-500 text-[11px] block">Cinema &amp; Screen</span>
              <span className="font-semibold text-slate-200">
                {booking.theatre?.name} • {booking.screen?.name}
              </span>
              <span className="text-slate-400 block text-[11px]">{booking.theatre?.city}</span>
            </div>

            <div>
              <span className="text-slate-500 text-[11px] block">Showtime</span>
              <span className="font-semibold text-slate-200">
                {booking.show?.startTime ? formatDate(booking.show.startTime) : ''}
              </span>
              <span className="text-indigo-400 font-semibold block">
                {booking.show?.startTime ? formatTime(booking.show.startTime) : ''}
              </span>
            </div>
          </div>

          {/* Reserved Seats List */}
          <div className="border-t border-slate-800 pt-4 space-y-2">
            <span className="text-slate-500 text-[11px] block">Reserved Seats ({booking.items?.length || 0})</span>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {booking.items?.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-2 rounded-xl bg-slate-950/60 border border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-white">{item.row}-{item.seatNumber}</span>
                    <SeatTypeBadge type={item.seatType} />
                  </div>
                  <span className="font-semibold text-slate-300 font-mono">
                    {formatCurrency(item.price)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Total Breakdown */}
          <div className="border-t border-slate-800 pt-4 space-y-2 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Subtotal:</span>
              <span className="font-mono">{formatCurrency(booking.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Convenience Fee:</span>
              <span className="text-emerald-400 font-semibold font-mono">₹0 (Waived)</span>
            </div>
            <div className="border-t border-slate-800 pt-2 flex justify-between text-base font-extrabold text-white">
              <span>Total Payable:</span>
              <span className="text-emerald-400 font-mono">{formatCurrency(booking.totalAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
