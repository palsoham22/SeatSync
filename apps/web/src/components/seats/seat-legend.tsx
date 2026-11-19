import React from 'react';

export function SeatLegend() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-6 py-4 px-6 rounded-2xl bg-slate-900/40 border border-slate-800/80 text-xs">
      <div className="flex items-center gap-2">
        <div className="w-5 h-5 rounded-md border border-slate-700 bg-slate-800/80 shadow-inner" />
        <span className="text-slate-300">Available</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-5 h-5 rounded-md border border-indigo-400 bg-indigo-600 shadow-md shadow-indigo-600/30" />
        <span className="text-indigo-300 font-medium">Selected</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-5 h-5 rounded-md border border-amber-500/40 bg-amber-500/20 text-amber-400 flex items-center justify-center text-[10px]">
          ⏳
        </div>
        <span className="text-amber-400 font-medium">Held (in checkout)</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-5 h-5 rounded-md border border-slate-800 bg-slate-950 text-slate-700 flex items-center justify-center text-[10px]">
          ✕
        </div>
        <span className="text-slate-500">Booked</span>
      </div>

      <div className="hidden md:block h-4 w-[1px] bg-slate-800" />

      {/* Tier Multipliers */}
      <div className="flex items-center gap-4 text-slate-400 text-[11px]">
        <span><strong className="text-slate-300">Regular:</strong> Standard</span>
        <span><strong className="text-cyan-400">Premium:</strong> +₹50</span>
        <span><strong className="text-purple-400">Recliner:</strong> +₹100</span>
      </div>
    </div>
  );
}
