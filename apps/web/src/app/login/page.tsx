'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiClient, User } from '@/lib/api-client';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await apiClient.auth.login({ email, password });
      setUser(response.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-6 md:p-12 flex items-center justify-center">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-block text-2xl font-extrabold tracking-tight text-white">
            Seat<span className="text-indigo-400">Sync</span>
          </Link>
          <h1 className="text-xl font-bold text-white">Sign In to Your Account</h1>
          <p className="text-sm text-slate-400">
            Use seeded accounts or create a new user account.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 backdrop-blur-md shadow-xl">
          {user ? (
            <div className="space-y-4 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto text-xl">
                ✓
              </div>
              <h2 className="text-lg font-semibold text-white">Authentication Successful!</h2>
              <div className="bg-slate-950/60 rounded-lg p-4 text-left text-xs font-mono text-slate-300 space-y-1">
                <div><span className="text-slate-500">Name:</span> {user.name}</div>
                <div><span className="text-slate-500">Email:</span> {user.email}</div>
                <div><span className="text-slate-500">Role:</span> {user.role}</div>
                <div><span className="text-slate-500">ID:</span> {user.id}</div>
              </div>
              <div className="pt-2 flex gap-3 justify-center">
                <button
                  onClick={() => setUser(null)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
                >
                  Sign Out
                </button>
                <Link
                  href="/"
                  className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                >
                  Return to Dashboard
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                  {error}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@seatsync.local"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm transition-colors disabled:opacity-50"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>

              <div className="pt-2 text-center text-xs text-slate-400">
                Don&apos;t have an account?{' '}
                <Link href="/register" className="text-indigo-400 hover:underline">
                  Create one here
                </Link>
              </div>
            </form>
          )}
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-slate-900/30 p-4 text-xs text-slate-400 space-y-1">
          <p className="font-semibold text-slate-300">Development Seed Credentials:</p>
          <p>• Standard: <code className="text-indigo-300">user@seatsync.local</code> / <code className="text-indigo-300">User@SeatSync2026!</code></p>
          <p>• Admin: <code className="text-indigo-300">admin@seatsync.local</code> / <code className="text-indigo-300">Admin@SeatSync2026!</code></p>
        </div>
      </div>
    </main>
  );
}
