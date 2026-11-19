'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiClient, Movie, Show } from '@/lib/api-client';
import { formatDate, formatTime, formatDuration, formatCurrency } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/badge';

export default function MovieDetailsPage() {
  const params = useParams();
  const movieId = params.id as string;

  const [movie, setMovie] = useState<Movie | null>(null);
  const [shows, setShows] = useState<Show[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [loadingMovie, setLoadingMovie] = useState(true);
  const [loadingShows, setLoadingShows] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Generate 7 upcoming dates for showtime filtering
  const availableDates = useMemo(() => {
    const dates = [];
    const today = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const iso = d.toISOString().split('T')[0];
      dates.push({
        iso,
        dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        formatted: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      });
    }
    return dates;
  }, []);

  // Set initial selected date
  useEffect(() => {
    if (availableDates.length > 0 && !selectedDate) {
      setSelectedDate(availableDates[0].iso);
    }
  }, [availableDates, selectedDate]);

  // Load movie details
  useEffect(() => {
    if (!movieId) return;
    async function loadMovie() {
      try {
        setLoadingMovie(true);
        const data = await apiClient.movies.get(movieId);
        setMovie(data);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Movie not found');
      } finally {
        setLoadingMovie(false);
      }
    }
    loadMovie();
  }, [movieId]);

  // Load shows for movie
  useEffect(() => {
    if (!movieId) return;
    async function loadShows() {
      try {
        setLoadingShows(true);
        // Note: query parameter 'date' is optional. We fetch shows and can also filter client-side if needed
        const data = await apiClient.movies.getShows(movieId, {
          date: selectedDate || undefined,
        });
        setShows(Array.isArray(data) ? data : []);
      } catch {
        // If date-filtered returns empty or error, fallback to all shows
        try {
          const fallback = await apiClient.movies.getShows(movieId);
          setShows(Array.isArray(fallback) ? fallback : []);
        } catch {
          setShows([]);
        }
      } finally {
        setLoadingShows(false);
      }
    }
    loadShows();
  }, [movieId, selectedDate]);

  // Group shows by Theatre
  const theatreGroups = useMemo(() => {
    const map = new Map<string, { theatre: { id?: string; name: string; city: string; address?: string }; shows: Show[] }>();
    shows.forEach((show) => {
      const theatre = show.screen?.theatre;
      const theatreId = theatre?.id || 'unknown';
      if (!map.has(theatreId)) {
        map.set(theatreId, {
          theatre: theatre || { name: 'Main Cinema Hall', city: 'Metropolis', address: '' },
          shows: [],
        });
      }
      map.get(theatreId)!.shows.push(show);
    });
    return Array.from(map.values());
  }, [shows]);

  if (loadingMovie) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 animate-pulse space-y-8">
        <div className="h-64 bg-slate-900 rounded-3xl" />
        <div className="h-40 bg-slate-900 rounded-2xl" />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="text-3xl">⚠️</div>
        <h2 className="text-xl font-bold text-white">Movie Not Found</h2>
        <p className="text-slate-400 text-sm">{error || 'The requested movie does not exist.'}</p>
        <Link
          href="/movies"
          className="inline-block px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
        >
          Return to Movies
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-12 pb-16">
      {/* Movie Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Poster Card */}
            <div className="md:col-span-4 lg:col-span-3 flex justify-center">
              <div className="w-full max-w-[240px] aspect-[2/3] rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl relative">
                {movie.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={movie.posterUrl} alt={movie.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-tr from-slate-950 via-indigo-950 to-slate-900">
                    <span className="text-3xl mb-2">🎬</span>
                    <span className="text-xs font-semibold text-slate-400">{movie.genre}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Info Column */}
            <div className="md:col-span-8 lg:col-span-9 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge status={movie.status} />
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  {movie.genre}
                </span>
                <span className="text-xs text-slate-400">
                  {movie.language} • {formatDuration(movie.duration)}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-white tracking-tight">
                {movie.title}
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
                {movie.description}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-6 text-xs text-slate-400 border-t border-slate-800/80">
                <div>
                  <span className="text-slate-500 block">Release Date</span>
                  <span className="font-medium text-slate-200">{formatDate(movie.releaseDate)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Duration</span>
                  <span className="font-medium text-slate-200">{formatDuration(movie.duration)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Language</span>
                  <span className="font-medium text-slate-200">{movie.language}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Showtimes & Booking Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-white tracking-tight">Select Date &amp; Showtime</h2>
            <span className="text-xs text-slate-400">Step 1 of 3: Choose Show</span>
          </div>

          {/* Date Picker Strip */}
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-thin">
            {availableDates.map((item) => {
              const isSelected = selectedDate === item.iso;
              return (
                <button
                  key={item.iso}
                  onClick={() => setSelectedDate(item.iso)}
                  className={`flex flex-col items-center min-w-[85px] py-3 px-4 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30 font-bold scale-105'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span className="text-[11px] font-medium uppercase tracking-wider">{item.dayName}</span>
                  <span className="text-sm font-extrabold mt-0.5">{item.formatted}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Theatres & Shows List */}
        {loadingShows ? (
          <div className="space-y-4 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-36 rounded-2xl bg-slate-900/60 border border-slate-800" />
            ))}
          </div>
        ) : theatreGroups.length === 0 ? (
          <div className="text-center py-16 rounded-2xl border border-dashed border-slate-800 p-8 space-y-3">
            <div className="text-2xl">🎟️</div>
            <h3 className="text-base font-bold text-white">No Scheduled Shows</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              There are currently no scheduled screenings for this date. Try selecting another date or check back later.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {theatreGroups.map((group) => (
              <div
                key={group.theatre.id || group.theatre.name}
                className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 space-y-4"
              >
                {/* Theatre Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div>
                    <h3 className="text-lg font-bold text-white">{group.theatre.name}</h3>
                    <p className="text-xs text-slate-400">
                      {group.theatre.address ? `${group.theatre.address}, ` : ''}{group.theatre.city}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>M-Ticket Available</span>
                  </div>
                </div>

                {/* Showtimes Grid */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {group.shows.map((show) => {
                    const priceNum = Number(show.basePrice) || 200;
                    return (
                      <Link
                        key={show.id}
                        href={`/shows/${show.id}/seats`}
                        className="group flex flex-col items-center px-4 py-2.5 rounded-xl border border-slate-700/80 bg-slate-950/80 hover:border-indigo-500 hover:bg-slate-900 transition-all hover:scale-105"
                      >
                        <span className="text-sm font-bold text-white group-hover:text-indigo-400">
                          {formatTime(show.startTime)}
                        </span>
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                          <span>{show.screen?.name || 'Screen 1'}</span>
                          <span>•</span>
                          <span className="text-emerald-400 font-medium">{formatCurrency(priceNum)}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
