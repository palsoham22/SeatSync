'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { apiClient, Booking, Payment } from '@/lib/api-client';
import { useAuth } from '@/context/auth-context';
import { TicketView } from '@/components/bookings/ticket-view';
import { CancelBookingModal } from '@/components/bookings/cancel-booking-modal';
import { StatusBadge } from '@/components/ui/badge';
import { formatDate, formatTime, formatCurrency } from '@/lib/utils';

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = params.id as string;

  const { token, isAuthenticated, isLoading: authLoading } = useAuth();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Auth protection
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push(`/login?redirect=/bookings/${bookingId}`);
    }
  }, [authLoading, isAuthenticated, router, bookingId]);

  // Load booking and payments
  const loadBookingDetails = useCallback(async () => {
    if (!token || !bookingId) return;
    try {
      setLoading(true);
      setError(null);
      const [bookingData, paymentsData] = await Promise.all([
        apiClient.bookings.get(bookingId, token),
        apiClient.payments.getBookingPayments(bookingId, token).catch(() => []),
      ]);
      setBooking(bookingData);
      setPayments(Array.isArray(paymentsData) ? paymentsData : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve booking information');
    } finally {
      setLoading(false);
    }
  }, [bookingId, token]);

  useEffect(() => {
    if (token) {
      loadBookingDetails();
    }
  }, [token, loadBookingDetails]);

  // Handle cancellation
  async function handleConfirmCancel() {
    if (!token || !booking) return;
    try {
      setCancelling(true);
      const updated = await apiClient.bookings.cancel(booking.id, token);
      setBooking(updated);
      setCancelModalOpen(false);
      setSuccessMsg('Booking cancelled successfully and seats released back to available inventory.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to cancel booking');
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 animate-pulse space-y-6">
        <div className="h-8 w-40 bg-slate-900 rounded-xl" />
        <div className="h-96 bg-slate-900 rounded-3xl" />
      </div>
    );
  }

  if (error && !booking) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <div className="text-3xl">⚠️</div>
        <h2 className="text-xl font-bold text-white">Booking Record Unavailable</h2>
        <p className="text-xs text-slate-400">{error}</p>
        <Link
          href="/bookings"
          className="inline-block px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
        >
          Back to Bookings
        </Link>
      </div>
    );
  }

  if (!booking) return null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Breadcrumb Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4 print:hidden">
        <Link
          href="/bookings"
          className="text-xs text-slate-400 hover:text-white flex items-center gap-1.5 transition-colors"
        >
          <span>←</span>
          <span>Back to My Bookings</span>
        </Link>

        {booking.status === 'PENDING' && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCancelModalOpen(true)}
              className="px-3.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 text-xs font-medium transition-colors"
            >
              Cancel Booking
            </button>
            <Link
              href={`/checkout/${booking.id}`}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition-all hover:scale-105"
            >
              Complete Payment →
            </Link>
          </div>
        )}
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs">
          {successMsg}
        </div>
      )}

      {/* Cinema Pass Ticket Card */}
      <TicketView booking={booking} />

      {/* Payment History Section */}
      {payments.length > 0 && (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/40 p-6 space-y-4 print:hidden">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Payment Transactions &amp; Audit Trail
          </h3>

          <div className="space-y-2">
            {payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={p.status} />
                    <span className="font-semibold text-white">{p.method} via {p.provider}</span>
                  </div>
                  {p.providerTransactionId && (
                    <div className="text-[11px] text-slate-400 font-mono">
                      Ref: {p.providerTransactionId}
                    </div>
                  )}
                  {p.errorMessage && (
                    <div className="text-[11px] text-rose-400">
                      Error: {p.errorMessage}
                    </div>
                  )}
                </div>

                <div className="sm:text-right space-y-0.5">
                  <div className="font-bold text-white font-mono">{formatCurrency(p.amount)}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatDate(p.createdAt)} {formatTime(p.createdAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cancellation Modal */}
      <CancelBookingModal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        onConfirm={handleConfirmCancel}
        loading={cancelling}
        booking={booking}
      />
    </div>
  );
}
