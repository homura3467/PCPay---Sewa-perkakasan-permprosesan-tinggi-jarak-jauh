import { useState } from 'react';
import { LogOut, Menu, Wallet, X } from 'lucide-react';
import type { AppRoute, Profile } from '../types.ts';
import { formatRM } from '../lib/format.ts';

interface NavbarProps {
  profile: Profile | null;
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onLogin: () => void;
  onLogout: () => void;
  authLoading: boolean;
}

export function Navbar({
  profile,
  activeRoute,
  onNavigate,
  onLogin,
  onLogout,
  authLoading,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const allNavItems: { id: AppRoute; label: string; visible: boolean }[] = [
    { id: 'marketplace', label: 'Marketplace', visible: true },
    { id: 'wallet', label: 'Dompet', visible: Boolean(profile) },
    { id: 'host', label: 'Hos PC', visible: Boolean(profile) },
    { id: 'sessions', label: 'Sesi Saya', visible: Boolean(profile) },
    { id: 'admin', label: 'Admin', visible: profile?.role === 'admin' },
  ];
  const navItems = allNavItems.filter((item) => item.visible);

  const go = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => go('marketplace')}
          className="shrink-0 whitespace-nowrap text-lg font-bold tracking-tight text-white transition-colors hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
        >
          KiraKuasa
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden items-center gap-7 md:flex" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const isActive =
              activeRoute === item.id ||
              (item.id === 'sessions' && activeRoute === 'session-detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`relative shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-cyan-400'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute right-0 -bottom-[21px] left-0 h-px bg-cyan-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Wallet balance / Primary Action */}
        <div className="flex shrink-0 items-center gap-3">
          {profile ? (
            <>
              <button
                type="button"
                onClick={() => go('wallet')}
                className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-sm transition-colors hover:border-cyan-500/50"
                title="Lihat baki dompet dan tambah nilai"
              >
                <Wallet className="h-4 w-4 text-emerald-400" />
                <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                  {formatRM(profile.walletBalance)}
                </span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap px-2 py-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-white md:flex"
                title={`Log keluar (${profile.email})`}
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              disabled={authLoading}
              className="shrink-0 whitespace-nowrap rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
            >
              {authLoading ? 'Memuatkan...' : 'Log Masuk'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white md:hidden"
            aria-label="Menu navigasi mudah alih"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-800 bg-[#0B0F17] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium ${
                    isActive
                      ? 'bg-slate-800/80 text-cyan-400'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            {profile && (
              <>
                <div className="my-2 border-t border-slate-800 pt-2 text-xs text-slate-400">
                  {profile.fullName} · {profile.email}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-rose-400 hover:bg-slate-900"
                >
                  <LogOut className="h-4 w-4" />
                  Log Keluar
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
