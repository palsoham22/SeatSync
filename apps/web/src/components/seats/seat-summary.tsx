'use client';

import React from 'react';
import { SeatAvailabilityItem } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { SeatTypeBadge } from '@/components/ui/badge';

interface SeatSummaryProps {
  selectedSeats: SeatAvailabilityItem[];
  onRemoveSeat: (seatId: string) => void;
  onClear: () => void;
  onProceed: () => void;
  loading: boolean;
  error?: string | null;
}

export function SeatSummary({
  selectedSeats,
  onRemoveSeat,
  onClear,
  onProceed,
  loading,
  error,
}: SeatSummaryProps) {
  const totalPrice = selectedSeats.reduce((sum, s) => sum + (Number(s.price) || 0), 0);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur-md space-y-6">
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-base font-bold text-white">Booking Summary</h3>
          <p className="text-xs text-slate-400">
            {selectedSeats.length === 0
              ? 'Select seats on the map'
              : `${selectedSeats.length} seat${selectedSeats.length > 1 ? 's' : ''} chosen`}
          </p>
        </div>
        {selectedSeats.length > 0 && (
          <button
            onClick={onClear}
            className="text-xs text-rose-400 hover:text-rose-300 transition-colors"
          >
            Clear All
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-start gap-2">
          <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div className="leading-relaxed">{error}</div>
        </div>
      )}

      {selectedSeats.length === 0 ? (
        <div className="text-center py-8 text-slate-500 text-xs">
          Click on any available seat in the auditorium to reserve it.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {selectedSeats.map((seat) => (
              <div
                key={seat.seatId}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white px-2 py-0.5 rounded bg-slate-800">
                    {seat.row}-{seat.seatNumber}
                  </span>
                  <SeatTypeBadge type={seat.seatType} />
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-slate-200">
                    {formatCurrency(seat.price)}
                  </span>
                  <button
                    onClick={() => onRemoveSeat(seat.seatId)}
                    className="text-slate-500 hover:text-rose-400 p-1"
                    title="Remove seat"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-800 pt-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Selected Seats:</span>
              <span>{selectedSeats.length}</span>
            </div>
            <div className="flex items-center justify-between text-sm font-bold text-white">
              <span>Provisional Total:</span>
              <span className="text-indigo-400 text-base">{formatCurrency(totalPrice)}</span>
            </div>
            <p className="text-[11px] text-slate-500 italic">
              Seats are held for 5 minutes once you click proceed.
            </p>
          </div>

          <button
            onClick={onProceed}
            disabled={loading || selectedSeats.length === 0}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02] disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span>Holding Seats...</span>
              </>
            ) : (
              <span>Hold &amp; Continue to Checkout →</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
