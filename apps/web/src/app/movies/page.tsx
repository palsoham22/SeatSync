'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { apiClient, Movie } from '@/lib/api-client';
import { MovieCard } from '@/components/movies/movie-card';
import { MovieFilters } from '@/components/movies/movie-filters';

function MoviesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialStatus = searchParams.get('status') || '';
  const initialGenre = searchParams.get('genre') || '';
  const initialSearch = searchParams.get('search') || '';

  const [status, setStatus] = useState(initialStatus);
  const [genre, setGenre] = useState(initialGenre);
  const [search, setSearch] = useState(initialSearch);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync state to URL
  const updateUrl = useCallback(
    (newStatus: string, newGenre: string, newSearch: string) => {
      const params = new URLSearchParams();
      if (newStatus) params.set('status', newStatus);
      if (newGenre) params.set('genre', newGenre);
      if (newSearch) params.set('search', newSearch);
      const qs = params.toString();
      router.replace(`/movies${qs ? `?${qs}` : ''}`);
    },
    [router],
  );

  const fetchMovies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.movies.list({
        status: status || undefined,
        genre: genre || undefined,
        search: search || undefined,
        limit: 24,
      });
      setMovies(res.items || []);
      setTotal(res.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load movie catalog');
    } finally {
      setLoading(false);
    }
  }, [status, genre, search]);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  function handleStatusChange(val: string) {
    setStatus(val);
    updateUrl(val, genre, search);
  }

  function handleGenreChange(val: string) {
    setGenre(val);
    updateUrl(status, val, search);
  }

  function handleSearchChange(val: string) {
    setSearch(val);
    updateUrl(status, genre, val);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Page Header */}
      <div className="space-y-2">
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Movie Catalog</h1>
        <p className="text-sm text-slate-400">
          Discover current blockbusters and upcoming theatrical premieres across partner screens.
        </p>
      </div>

      {/* Filter and Search Controls */}
      <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800">
        <MovieFilters
          search={search}
          onSearchChange={handleSearchChange}
          status={status}
          onStatusChange={handleStatusChange}
          genre={genre}
          onGenreChange={handleGenreChange}
        />
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          Showing <strong className="text-white">{movies.length}</strong> of{' '}
          <strong className="text-white">{total}</strong> movie{total === 1 ? '' : 's'}
        </span>
        {(status || genre || search) && (
          <button
            onClick={() => {
              setStatus('');
              setGenre('');
              setSearch('');
              updateUrl('', '', '');
            }}
            className="text-indigo-400 hover:text-indigo-300 font-medium"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* Movie Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-96 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
          {error}
        </div>
      ) : movies.length === 0 ? (
        <div className="text-center py-20 rounded-2xl border border-dashed border-slate-800 p-8 space-y-4">
          <div className="w-16 h-16 rounded-full bg-slate-800/80 text-slate-400 flex items-center justify-center mx-auto text-2xl">
            🎬
          </div>
          <h3 className="text-lg font-bold text-white">No Movies Found</h3>
          <p className="text-sm text-slate-400 max-w-sm mx-auto">
            We couldn&apos;t find any movies matching your current filters. Try searching with different keywords.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function MoviesPage() {
  return (
    <main className="flex-1">
      <Suspense fallback={<div className="text-slate-400 p-8 text-center text-sm">Loading movies...</div>}>
        <MoviesContent />
      </Suspense>
    </main>
  );
}
