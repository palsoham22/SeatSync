import React from 'react';
import Link from 'next/link';

export function Footer() {
  const apiDocsUrl = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3011'}/api/docs`;

  return (
    <footer className="border-t border-slate-800/80 bg-slate-950/90 text-slate-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand Info */}
          <div className="space-y-3 md:col-span-2">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-lg font-bold text-white tracking-tight">
                Seat<span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400">Sync</span>
              </span>
            </Link>
            <p className="text-slate-400 text-xs leading-relaxed max-w-md">
              High-concurrency movie ticket booking platform engineered with Next.js 15 App Router, NestJS microservices, MySQL 8.4, and gRPC. Designed with temporary seat locking, idempotency guarantees, and race-condition resistance.
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                Web :3010
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                Gateway :3011
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                Booking :3002
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                Inventory :3003
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                MySQL :3307
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-white tracking-wider uppercase">Navigation</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/movies" className="hover:text-white transition-colors">
                  Now Showing & Catalog
                </Link>
              </li>
              <li>
                <Link href="/bookings" className="hover:text-white transition-colors">
                  My Bookings
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-white transition-colors">
                  Sign In
                </Link>
              </li>
            </ul>
          </div>

          {/* Architecture & Engineering */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-white tracking-wider uppercase">Architecture</h3>
            <ul className="space-y-2">
              <li>
                <a
                  href={apiDocsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white transition-colors inline-flex items-center gap-1"
                >
                  Swagger OpenAPI ↗
                </a>
              </li>
              <li className="text-slate-500">Atomic 5-Min Holds</li>
              <li className="text-slate-500">Pessimistic &amp; Optimistic Locking</li>
              <li className="text-slate-500">Idempotent Payments</li>
              <li className="text-slate-500">CQRS &amp; Event Simulation</li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800/60 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-slate-500 text-[11px]">
          <p>© {new Date().getFullYear()} SeatSync. Production-grade movie ticket reservation system.</p>
          <p className="font-mono text-slate-500">Phase 6: Complete Frontend &amp; Checkout History</p>
        </div>
      </div>
    </footer>
  );
}
