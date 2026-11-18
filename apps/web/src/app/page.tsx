import Link from 'next/link';

export default function HomePage() {
  const services = [
    {
      name: 'Web Frontend',
      port: 3000,
      path: '/',
      role: 'Next.js 15 App Router with Tailwind CSS',
      status: 'Online',
      badge: 'Client',
      badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    },
    {
      name: 'API Gateway',
      port: 3001,
      path: '/health',
      role: 'NestJS REST API Gateway & Routing',
      status: 'Port 3001',
      badge: 'Gateway',
      badgeColor: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    },
    {
      name: 'Booking Service',
      port: 3002,
      path: '/health',
      role: 'NestJS Booking Lifecycle & State Machine',
      status: 'Port 3002',
      badge: 'Microservice',
      badgeColor: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
    },
    {
      name: 'Inventory Service',
      port: 3003,
      path: '/health',
      role: 'NestJS Seat Inventory & Concurrency Control',
      status: 'Port 3003',
      badge: 'Microservice',
      badgeColor: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
    },
  ];

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-6 md:p-12 lg:p-16">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* Header Section */}
        <header className="space-y-4 border-b border-slate-800 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"></span>
              Phase 3: Auth &amp; Catalog APIs Active
            </div>
            <div className="flex items-center gap-3 text-xs">
              <Link
                href="/login"
                className="px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors"
              >
                Register
              </Link>
              <a
                href="http://localhost:3001/api/docs"
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 transition-colors"
              >
                Swagger API Docs ↗
              </a>
            </div>
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white">
            Seat<span className="text-indigo-400">Sync</span>
          </h1>
          <p className="text-lg text-slate-400 max-w-2xl leading-relaxed">
            High-Concurrency Movie Ticket Booking Platform engineered with NestJS, Next.js, and TypeScript.
            Designed to tackle race conditions, temporary seat holds, and idempotent transactions.
          </p>
        </header>

        {/* Services Grid */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-slate-200">System Applications & Ports</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.map((svc) => (
              <div
                key={svc.name}
                className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 backdrop-blur-sm transition-all hover:border-slate-700 hover:bg-slate-900/80"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-white">{svc.name}</h3>
                    <p className="text-sm text-slate-400 mt-1">{svc.role}</p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${svc.badgeColor}`}>
                    {svc.badge}
                  </span>
                </div>
                <div className="mt-6 flex items-center justify-between text-xs font-mono text-slate-400 border-t border-slate-800/80 pt-4">
                  <span>Port: <strong className="text-slate-200">{svc.port}</strong></span>
                  <a
                    href={`http://localhost:${svc.port}${svc.path}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-400 hover:text-indigo-300 underline underline-offset-4"
                  >
                    http://localhost:{svc.port}{svc.path}
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Architecture & Roadmap Section */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-2">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Independent Domains</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Booking Service and Inventory Service maintain separate table boundaries, decoupled microservice logic, and independent life cycles.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-2">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Concurrency Control</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Engineered for atomic seat holds, lock timeouts, and zero double-booking under extreme traffic spikes.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-2">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Modern Monorepo</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Managed with pnpm workspaces for fast, efficient dependency caching, code sharing, and unified task execution.
            </p>
          </div>
        </section>

        {/* Footer */}
        <footer className="text-xs text-slate-500 border-t border-slate-800 pt-6 flex flex-col sm:flex-row justify-between items-center gap-2">
          <span>SeatSync Architecture Foundation • Node.js 24 LTS</span>
          <span>Phase 1 Verification Complete</span>
        </footer>
      </div>
    </main>
  );
}
