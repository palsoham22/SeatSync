'use client';

import React from 'react';
import { Booking } from '@/lib/api-client';
import { formatDate, formatTime, formatCurrency } from '@/lib/utils';
import { StatusBadge, SeatTypeBadge } from '@/components/ui/badge';

export function TicketView({ booking }: { booking: Booking }) {
  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div className="space-y-6">
      {/* Cinematic Ticket Container */}
      <div className="relative rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-6 md:p-8 shadow-2xl overflow-hidden print:border-black print:bg-white print:text-black">
        {/* Glow ambient background effect */}
        <div className="absolute top-0 right-0 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row items-start justify-between gap-6 border-b border-slate-800/80 pb-6 print:border-slate-300">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-bold tracking-widest text-indigo-400 uppercase">
                SeatSync Cinema Pass
              </span>
              <StatusBadge status={booking.status} />
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight print:text-black">
              {booking.movie?.title || 'Movie'}
            </h2>
            <p className="text-xs text-slate-400">
              Booking Ref: <code className="font-mono text-indigo-300">{booking.id}</code>
            </p>
          </div>

          <div className="flex items-center gap-3 self-end md:self-auto">
            <button
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-2 transition-colors print:hidden"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Print Ticket
            </button>
          </div>
        </div>

        {/* Ticket Body: Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 py-6 border-b border-slate-800/80 print:border-slate-300">
          {/* Theatre & Screen */}
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Cinema &amp; Screen
            </span>
            <p className="text-sm font-bold text-white print:text-black">
              {booking.theatre?.name || 'Cinema Theatre'}
            </p>
            <p className="text-xs text-slate-400">
              {booking.screen?.name || 'Screen'} • {booking.theatre?.city || 'City'}
            </p>
          </div>

          {/* Show Date & Time */}
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Showtime
            </span>
            <p className="text-sm font-bold text-white print:text-black">
              {booking.show?.startTime ? formatDate(booking.show.startTime) : 'Upcoming'}
            </p>
            <p className="text-xs text-indigo-400 font-semibold">
              {booking.show?.startTime ? formatTime(booking.show.startTime) : ''}
            </p>
          </div>

          {/* Total Amount */}
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Amount
            </span>
            <p className="text-xl font-extrabold text-emerald-400 print:text-black">
              {formatCurrency(booking.totalAmount)}
            </p>
            <p className="text-xs text-slate-500">
              {booking.items?.length || 0} Seat(s) Booked
            </p>
          </div>
        </div>

        {/* Seats List & QR Section */}
        <div className="pt-6 flex flex-col md:flex-row items-start justify-between gap-6">
          <div className="space-y-3 flex-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Reserved Seats
            </span>
            <div className="flex flex-wrap gap-2">
              {booking.items?.map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center gap-2"
                >
                  <span className="font-bold text-white print:text-black font-mono">
                    {item.row}-{item.seatNumber}
                  </span>
                  <SeatTypeBadge type={item.seatType} />
                  <span className="text-slate-400 font-mono text-[11px]">
                    {formatCurrency(item.price)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* QR Code / Barcode Simulation */}
          <div className="flex flex-col items-center p-3 rounded-2xl bg-white text-black text-center shadow-md">
            <div className="w-24 h-24 bg-slate-900 rounded-lg p-1.5 flex flex-wrap gap-1 items-center justify-center">
              {/* Simulated QR Code blocks */}
              <div className="w-full h-full bg-slate-100 p-1 rounded flex flex-col justify-between">
                <div className="flex justify-between">
                  <div className="w-4 h-4 bg-black rounded-sm" />
                  <div className="w-4 h-4 bg-black rounded-sm" />
                </div>
                <div className="text-[7px] font-mono tracking-tighter text-center uppercase font-bold text-slate-800">
                  SEATSYNC
                </div>
                <div className="flex justify-between">
                  <div className="w-4 h-4 bg-black rounded-sm" />
                  <div className="w-2 h-2 bg-black self-end" />
                </div>
              </div>
            </div>
            <span className="text-[9px] font-mono font-bold mt-1 text-slate-700">
              SCAN AT ENTRY
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
