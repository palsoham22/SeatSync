'use client';

import React from 'react';
import { Modal } from '@/components/ui/modal';
import { Booking } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

interface CancelBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
  booking: Booking | null;
}

export function CancelBookingModal({
  isOpen,
  onClose,
  onConfirm,
  loading,
  booking,
}: CancelBookingModalProps) {
  if (!booking) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cancel Pending Booking?"
      description="This will release your reserved seats back to the public pool and mark this booking as CANCELLED."
    >
      <div className="space-y-4 pt-2">
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs space-y-2">
          <div className="flex justify-between text-slate-300">
            <span className="text-slate-500">Movie:</span>
            <span className="font-semibold">{booking.movie?.title}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span className="text-slate-500">Seats:</span>
            <span className="font-mono">
              {booking.items?.map((i) => `${i.row}-${i.seatNumber}`).join(', ')}
            </span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span className="text-slate-500">Amount:</span>
            <span className="font-bold text-white">{formatCurrency(booking.totalAmount)}</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700 transition-colors"
          >
            Keep Booking
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/30 transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {loading ? (
              <>
                <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span>Cancelling...</span>
              </>
            ) : (
              <span>Yes, Cancel Booking</span>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
