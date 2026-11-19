import React from 'react';
import Link from 'next/link';
import { Movie } from '@/lib/api-client';
import { formatDuration } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/badge';

export function MovieCard({ movie }: { movie: Movie }) {
  return (
    <div className="group rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden flex flex-col hover:border-slate-700 hover:bg-slate-900/90 transition-all duration-300 hover:shadow-xl hover:shadow-indigo-950/30">
      {/* Poster / Thumbnail Area */}
      <div className="relative aspect-[16/10] bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 flex items-center justify-center overflow-hidden">
        {movie.posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={movie.posterUrl}
            alt={movie.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mb-2 border border-indigo-500/20 group-hover:scale-110 transition-transform">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z"
                />
              </svg>
            </div>
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
              {movie.genre}
            </span>
          </div>
        )}
        <div className="absolute top-3 right-3">
          <StatusBadge status={movie.status} />
        </div>
        <div className="absolute bottom-2 left-3 flex items-center gap-2">
          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-black/60 backdrop-blur-md text-slate-200 border border-white/10">
            {movie.language}
          </span>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-black/60 backdrop-blur-md text-slate-200 border border-white/10">
            {formatDuration(movie.duration)}
          </span>
        </div>
      </div>

      {/* Movie Details */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-white group-hover:text-indigo-300 transition-colors line-clamp-1">
            {movie.title}
          </h3>
          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
            {movie.description}
          </p>
        </div>

        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            {movie.genre}
          </span>
          <Link
            href={`/movies/${movie.id}`}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all hover:scale-105"
          >
            Book Shows
          </Link>
        </div>
      </div>
    </div>
  );
}
