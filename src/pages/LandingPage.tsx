import { lazy, Suspense } from 'react';
import { ArrowRight, Download, Shield, Trophy, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/BrandLogo';
import { formatAssetPrice, formatSignedPct } from '../lib/api';

const MarketNexus3D = lazy(() =>
  import('../components/MarketNexus3D').then((m) => ({ default: m.MarketNexus3D })),
);

const HERO_BACKDROP = '/src/assets/images/trading_vault_backdrop_1798617433855.jpg';

export function LandingPage() {
  const { navigate, demoLogin, assets, user } = useApp();

  const featuredAssets = assets.slice(0, 6);

  return (
    <div className="min-h-screen bg-[#050811] text-[#eef2ff] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 px-5 lg:px-10 flex items-center justify-between gap-8 bg-[#050811]/90 border-b border-white/10">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-500 rounded-md"
          aria-label="REQUNEX Home"
        >
          <BrandLogo size={28} />
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300" aria-label="Main navigation">
          <a href="#markets" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Markets
          </a>
          <a href="#progression" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Progression
          </a>
          <button
            type="button"
            onClick={() => navigate('/leaderboard')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Leaderboard
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Sign in
          </button>
        </nav>

        <button
          type="button"
          data-start="true"
          onClick={() => (user ? navigate('/dashboard') : void demoLogin())}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          {user ? 'Open Dashboard' : 'Try Demo'}
        </button>
      </header>

      {/* Hero Split */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 pointer-events-none">
          <img
            src={HERO_BACKDROP}
            alt="Dark architectural observatory interior"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-28"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050811]/75 via-[#050811]/85 to-[#050811]" />
        </div>

        <div className="relative max-w-[1320px] mx-auto px-5 lg:px-10 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wider text-blue-300/90 mb-4">
              REQUNEXLABS · Virtual Trading Simulation
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.75rem)] leading-[1.08] font-semibold tracking-tight text-white text-balance">
              Master market execution inside a 3D trading simulator
            </h1>
            <p className="mt-5 text-base lg:text-lg text-slate-300 leading-relaxed max-w-[54ch]">
              Practice disciplined buying, selling, and portfolio allocation across simulated stocks,
              crypto, and forex using a $10,000 virtual wallet — earn XP, unlock achievements, and climb
              global rankings with zero financial risk.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => (user ? navigate('/dashboard') : void demoLogin())}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
              >
                <span>Launch demo account</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/8 hover:bg-white/12 border border-white/15 text-white text-sm font-medium transition-colors whitespace-nowrap"
              >
                Create free account
              </button>
            </div>

            <p className="mt-5 text-xs text-slate-400">
              All asset prices and balances are simulated for educational demonstration only.
            </p>
          </div>

          <div className="lg:col-span-6 flex flex-col min-h-[360px] lg:min-h-[440px]">
            <Suspense
              fallback={
                <div className="flex-1 rounded-xl bg-[#060a16] border border-white/10 flex items-center justify-center text-sm text-slate-400">
                  Loading interactive 3D market view...
                </div>
              }
            >
              <MarketNexus3D assets={assets} className="flex-1 min-h-[360px] lg:min-h-[440px]" />
            </Suspense>
            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
              <span>Interactive 3D market nexus · Drag to rotate</span>
              <span className="font-mono tabular-nums">{assets.length || 12} simulated assets</span>
            </div>
          </div>
        </div>
      </section>

      {/* Full-width 4-column summary strip below hero */}
      <section className="border-b border-white/10 bg-[#080d1a]">
        <div className="max-w-[1320px] mx-auto px-5 lg:px-10 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          <div>
            <div className="font-mono text-2xl lg:text-3xl font-semibold tabular-nums text-white">$10,000</div>
            <div className="text-xs text-slate-400 mt-1">Starting virtual balance</div>
          </div>
          <div>
            <div className="font-mono text-2xl lg:text-3xl font-semibold tabular-nums text-white">3 Markets</div>
            <div className="text-xs text-slate-400 mt-1">Stocks, Crypto &amp; Forex simulation</div>
          </div>
          <div>
            <div className="font-mono text-2xl lg:text-3xl font-semibold tabular-nums text-white">10 Ranks</div>
            <div className="text-xs text-slate-400 mt-1">Balanced XP level progression</div>
          </div>
          <div>
            <div className="font-mono text-2xl lg:text-3xl font-semibold tabular-nums text-white">PostgreSQL</div>
            <div className="text-xs text-slate-400 mt-1">Persistent accounts &amp; history</div>
          </div>
        </div>
      </section>

      {/* Simulated Market Preview */}
      <section id="markets" className="max-w-[1320px] mx-auto w-full px-5 lg:px-10 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl lg:text-3xl font-semibold text-white">
              Simulated asset markets
            </h2>
            <p className="text-sm text-slate-400 mt-1.5">
              Fictional instruments calibrated with mean-reverting volatility for realistic practice sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (user ? navigate('/markets') : void demoLogin())}
            className="text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            Explore all markets →
          </button>
        </div>

        <div className="overflow-x-auto border border-white/10 rounded-xl bg-[#0b1120]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10 text-left text-xs text-slate-400">
                <th className="py-3.5 px-5 font-medium">Symbol</th>
                <th className="py-3.5 px-5 font-medium">Instrument</th>
                <th className="py-3.5 px-5 font-medium">Category</th>
                <th className="py-3.5 px-5 font-medium text-right">Simulated Price</th>
                <th className="py-3.5 px-5 font-medium text-right">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {featuredAssets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    Simulated market feed initializes on first request.
                  </td>
                </tr>
              ) : (
                featuredAssets.map((a) => {
                  const up = a.changePct >= 0;
                  return (
                    <tr key={a.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-5 font-mono font-medium text-white">{a.symbol}</td>
                      <td className="py-3.5 px-5 text-slate-300">{a.name}</td>
                      <td className="py-3.5 px-5 text-slate-400 capitalize">{a.category}</td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-white">
                        {formatAssetPrice(a.currentPrice, a.category)}
                      </td>
                      <td
                        className={`py-3.5 px-5 text-right font-mono tabular-nums ${
                          up ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedPct(a.changePct)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Core pillars */}
      <section id="progression" className="border-t border-white/10 bg-[#080d1a]">
        <div className="max-w-[1320px] mx-auto px-5 lg:px-10 py-16 lg:py-20">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold text-white mb-10">
            Designed like a disciplined trading game
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <TrendingUp className="w-5 h-5 text-blue-400" />
              <h3 className="font-display text-lg font-semibold text-white">Server-verified order engine</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Every buy and sell order calculates fees, cost basis, realized profit/loss, and XP
                atomically inside PostgreSQL transactions so balances stay accurate across sessions.
              </p>
            </div>
            <div className="space-y-3">
              <Trophy className="w-5 h-5 text-violet-400" />
              <h3 className="font-display text-lg font-semibold text-white">Balanced gamification</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Earn capped daily trading XP, streak bonuses, missions, and achievements that reward
                diversification and patience — advancing from Beginner Trader to Trading Champion.
              </p>
            </div>
            <div className="space-y-3">
              <Shield className="w-5 h-5 text-cyan-400" />
              <h3 className="font-display text-lg font-semibold text-white">Role-protected admin console</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Manage simulated assets, user accounts, missions, settings, and download sanitized
                JSON database backups strictly behind administrator access control.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-white/10 bg-[#050811]">
        <div className="max-w-[1320px] mx-auto px-5 lg:px-10 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-slate-200 font-medium">REQUNEX Trading Simulator</span>
            <span aria-hidden="true">·</span>
            <span>Powered by REQUNEXLABS (requnexlabs.com)</span>
            <span aria-hidden="true">·</span>
            <span>Simulated data only — no real money trading</span>
          </div>
          <a
            href="/api/downloads/project-zip"
            download="REQUNEXLABS-Trading-Simulator-Demo.zip"
            className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Source ZIP</span>
          </a>
        </div>
      </footer>
    </div>
  );
}
