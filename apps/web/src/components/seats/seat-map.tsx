'use client';

import React from 'react';
import { SeatAvailabilityItem } from '@/lib/api-client';

interface SeatMapProps {
  rows: Record<string, SeatAvailabilityItem[]>;
  selectedSeatIds: string[];
  onToggleSeat: (seat: SeatAvailabilityItem) => void;
  maxSeats?: number;
}

export function SeatMap({
  rows,
  selectedSeatIds,
  onToggleSeat,
  maxSeats = 10,
}: SeatMapProps) {
  const rowKeys = Object.keys(rows).sort();

  return (
    <div className="w-full flex flex-col items-center select-none py-6 overflow-x-auto">
      {/* Screen Curved Indicator */}
      <div className="w-full max-w-2xl mb-12 flex flex-col items-center">
        <div className="w-4/5 h-2 rounded-t-full bg-gradient-to-r from-transparent via-indigo-500 to-transparent opacity-80 shadow-[0_4px_25px_rgba(99,102,241,0.6)]" />
        <div className="w-full h-8 bg-gradient-to-b from-indigo-500/10 to-transparent flex items-center justify-center">
          <span className="text-[11px] font-semibold tracking-[0.3em] uppercase text-indigo-400/80">
            Screen This Way
          </span>
        </div>
      </div>

      {/* Auditorium Seating Rows */}
      <div className="space-y-3 min-w-fit px-4">
        {rowKeys.map((rowName) => {
          const seatItems = rows[rowName] || [];
          // Sort seats by seatNumber numerically
          const sortedSeats = [...seatItems].sort(
            (a, b) => parseInt(a.seatNumber, 10) - parseInt(b.seatNumber, 10),
          );

          return (
            <div key={rowName} className="flex items-center gap-3 justify-center">
              {/* Left Row Label */}
              <div className="w-6 text-center text-xs font-bold text-slate-500 font-mono">
                {rowName}
              </div>

              {/* Seats in Row */}
              <div className="flex items-center gap-2">
                {sortedSeats.map((seat) => {
                  const isSelected = selectedSeatIds.includes(seat.seatId);
                  const isBooked = seat.effectiveStatus === 'CONFIRMED' || seat.status === 'CONFIRMED';
                  const isHeld = !isSelected && (seat.effectiveStatus === 'HELD' || seat.status === 'HELD');
                  const isAvailable = seat.isAvailable && !isBooked && !isHeld;

                  let seatStyle = 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-indigo-400 hover:scale-105 cursor-pointer';

                  if (isSelected) {
                    seatStyle = 'bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-600/40 scale-105 cursor-pointer font-bold';
                  } else if (isBooked) {
                    seatStyle = 'bg-slate-950 border-slate-900 text-slate-700 cursor-not-allowed opacity-50';
                  } else if (isHeld) {
                    seatStyle = 'bg-amber-500/20 border-amber-500/40 text-amber-400 cursor-not-allowed opacity-75';
                  }

                  // Category accent border or shape
                  const categoryBorder =
                    seat.seatType === 'RECLINER'
                      ? 'border-t-2 border-t-purple-400'
                      : seat.seatType === 'PREMIUM'
                        ? 'border-t-2 border-t-cyan-400'
                        : '';

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={!isAvailable && !isSelected}
                      onClick={() => onToggleSeat(seat)}
                      className={`relative w-8 h-8 rounded-lg text-[10px] font-mono flex items-center justify-center border transition-all duration-150 ${seatStyle} ${categoryBorder}`}
                      title={`${rowName}-${seat.seatNumber} (${seat.seatType}) - ₹${seat.price} - ${seat.effectiveStatus}`}
                    >
                      {isBooked ? '✕' : isHeld ? '⏳' : seat.seatNumber}
                    </button>
                  );
                })}
              </div>

              {/* Right Row Label */}
              <div className="w-6 text-center text-xs font-bold text-slate-500 font-mono">
                {rowName}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-8 text-xs text-slate-500">
        You can select up to {maxSeats} seats in one booking.
      </div>
    </div>
  );
}
