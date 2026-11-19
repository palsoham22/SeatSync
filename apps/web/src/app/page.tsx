'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient, Movie } from '@/lib/api-client';
import { MovieCard } from '@/components/movies/movie-card';
import { formatDuration } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/badge';

export default function HomePage() {
  const [featuredMovie, setFeaturedMovie] = useState<Movie | null>(null);
  const [nowShowing, setNowShowing] = useState<Movie[]>([]);
  const [upcoming, setUpcoming] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadCatalog() {
      try {
        setLoading(true);
        const [showingRes, upcomingRes] = await Promise.all([
          apiClient.movies.list({ status: 'NOW_SHOWING', limit: 6 }).catch(() => ({ items: [] })),
          apiClient.movies.list({ status: 'UPCOMING', limit: 4 }).catch(() => ({ items: [] })),
        ]);

        const showingItems = showingRes?.items || [];
        const upcomingItems = upcomingRes?.items || [];

        setNowShowing(showingItems);
        setUpcoming(upcomingItems);

        if (showingItems.length > 0) {
          setFeaturedMovie(showingItems[0]);
        } else if (upcomingItems.length > 0) {
          setFeaturedMovie(upcomingItems[0]);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to connect to Catalog API');
      } finally {
        setLoading(false);
      }
    }

    loadCatalog();
  }, []);

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Banner Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 border-b border-slate-800/80">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/25 via-transparent to-transparent pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
          {loading ? (
            <div className="animate-pulse space-y-6 max-w-2xl">
              <div className="h-6 w-36 bg-slate-800 rounded-full" />
              <div className="h-12 w-3/4 bg-slate-800 rounded-2xl" />
              <div className="h-20 w-full bg-slate-800 rounded-xl" />
              <div className="h-10 w-44 bg-slate-800 rounded-xl" />
            </div>
          ) : featuredMovie ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={featuredMovie.status} />
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 uppercase tracking-wider">
                    {featuredMovie.genre}
                  </span>
                  <span className="text-xs text-slate-400">
                    {featuredMovie.language} • {formatDuration(featuredMovie.duration)}
                  </span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.1]">
                  {featuredMovie.title}
                </h1>

                <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                  {featuredMovie.description}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href={`/movies/${featuredMovie.id}`}
                    className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-xl shadow-indigo-600/30 transition-all hover:scale-105 flex items-center gap-2"
                  >
                    <span>Book Tickets</span>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </Link>
                  <Link
                    href="/movies"
                    className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 font-medium text-sm border border-slate-700 transition-colors"
                  >
                    Explore All Movies
                  </Link>
                </div>
              </div>

              {/* Poster Card Artwork */}
              <div className="lg:col-span-5 flex justify-center lg:justify-end">
                <div className="relative w-full max-w-sm rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl group">
                  <div className="aspect-[3/4] bg-gradient-to-tr from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center p-8 text-center">
                    {featuredMovie.posterUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={featuredMovie.posterUrl}
                        alt={featuredMovie.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="space-y-4">
                        <div className="w-20 h-20 rounded-3xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto shadow-inner">
                          <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
                          </svg>
                        </div>
                        <h3 className="text-xl font-bold text-white">{featuredMovie.title}</h3>
                        <p className="text-xs text-slate-400">{featuredMovie.genre} in {featuredMovie.language}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 space-y-4">
              <h1 className="text-4xl font-extrabold text-white">Experience High-Concurrency Cinema Booking</h1>
              <p className="text-slate-400 max-w-xl mx-auto">
                Explore available movies, select your auditorium seats in real time, and experience atomic seat holding.
              </p>
              <Link
                href="/movies"
                className="inline-block px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm"
              >
                Browse Movies
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Now Showing Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex items-end justify-between border-b border-slate-800 pb-4">
          <div>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-400">
              In Theatres Now
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Now Showing
            </h2>
          </div>
          <Link
            href="/movies?status=NOW_SHOWING"
            className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 group"
          >
            <span>View All</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-80 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
            {error}
          </div>
        ) : nowShowing.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm">
            No movies currently marked as Now Showing.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {nowShowing.map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Releases Section */}
      {upcoming.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex items-end justify-between border-b border-slate-800 pb-4">
            <div>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                Coming Soon
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Upcoming Releases
              </h2>
            </div>
            <Link
              href="/movies?status=UPCOMING"
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 group"
            >
              <span>View All</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {upcoming.map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </div>
        </section>
      )}

      {/* Technical Architecture Highlights */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900/80 via-slate-950 to-slate-900/60 p-8 md:p-12 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-400">
              System Engineering &amp; High Concurrency
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Engineered For Zero Double-Bookings
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              SeatSync combines row-level locking, atomic multi-seat operations, 5-minute hold leases, and CQRS payment simulation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
            <div className="p-6 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center justify-center font-bold">
                🔒
              </div>
              <h3 className="text-base font-bold text-white">Atomic Seat Holds</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Multi-seat selection uses MySQL pessimistic row locking (<code className="text-indigo-300">FOR UPDATE</code>) or optimistic version checks to guarantee no two users hold the same seat.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center font-bold">
                ⏱️
              </div>
              <h3 className="text-base font-bold text-white">5-Minute Expiration</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Holds are automatically reclaimed by the background worker if payment is not finalized, preventing seat hoarding and phantom inventory.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center font-bold">
                💳
              </div>
              <h3 className="text-base font-bold text-white">Idempotent Payments</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Client headers (<code className="text-indigo-300">Idempotency-Key</code>) safeguard network retries from double-charging and duplicate tickets.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
