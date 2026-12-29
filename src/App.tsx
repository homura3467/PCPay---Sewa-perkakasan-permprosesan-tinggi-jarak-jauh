import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type { AppRoute, Listing, Profile, ToastMessage } from './types.ts';
import { Navbar } from './components/Navbar.tsx';
import { MarketplaceView } from './components/MarketplaceView.tsx';
import { WalletView } from './components/WalletView.tsx';
import { HostDashboardView } from './components/HostDashboardView.tsx';
import { SessionRoomView, SessionsListView } from './components/SessionRoomView.tsx';
import { AdminPanelView } from './components/AdminPanelView.tsx';
import { ToastBanner } from './components/ToastBanner.tsx';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('marketplace');
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [listings, setListings] = useState<Listing[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [listingsError, setListingsError] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchMarketplace = useCallback(async () => {
    setListingsLoading(true);
    setListingsError(null);
    try {
      const res = await fetch('/api/marketplace/listings');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuatkan perkakasan.');
      setListings(data.listings ?? []);
    } catch (err) {
      setListingsError(
        err instanceof Error ? err.message : 'Gagal menghubungi pelayan.',
      );
    } finally {
      setListingsLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth?.currentUser) {
      setProfile(null);
      return;
    }
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) throw new Error('Sesi gagal disahkan.');
      const data = await res.json();
      setProfile(data.profile ?? null);
    } catch (err) {
      console.error('Failed to load profile:', err);
    }
  }, []);

  useEffect(() => {
    fetchMarketplace();
  }, [fetchMarketplace]);

  useEffect(() => {
    if (!auth) {
      setProfile(null);
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        await refreshProfile();
      } else {
        setProfile(null);
        setRoute((prev) => (prev === 'marketplace' ? prev : 'marketplace'));
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [refreshProfile]);

  const handleLogin = async () => {
    if (!auth) {
      notify('info', 'Log masuk belum tersedia kerana konfigurasi Firebase belum ditetapkan.');
      return;
    }
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      await refreshProfile();
      notify('success', 'Berjaya log masuk ke akaun KiraKuasa anda.');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        notify('error', 'Domain ini belum dibenarkan dalam tetapan Firebase Auth.');
      } else if (code === 'auth/popup-blocked') {
        notify('error', 'Tetingkap log masuk disekat oleh pelayar. Sila benarkan pop-up.');
      } else if (code !== 'auth/popup-closed-by-user') {
        notify('error', 'Log masuk dibatalkan atau gagal. Sila cuba lagi.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await logOut();
    setProfile(null);
    setSelectedSessionId(null);
    setRoute('marketplace');
    notify('info', 'Anda telah berjaya log keluar.');
  };

  const handleNavigate = (next: AppRoute) => {
    if (next !== 'marketplace' && !profile) {
      notify('info', 'Sila log masuk terlebih dahulu untuk mengakses halaman ini.');
      handleLogin();
      return;
    }
    if (next === 'admin' && profile?.role !== 'admin') {
      notify('error', 'Akses terhad kepada Pentadbir sahaja.');
      return;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartSession = async (listing: Listing) => {
    try {
      const res = await authFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({ listingId: listing.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'INSUFFICIENT_BALANCE') {
          return {
            ok: false,
            insufficient: {
              required: Number(data.requiredAmount ?? listing.hourlyRate),
              current: Number(data.currentBalance ?? profile?.walletBalance ?? 0),
              listing,
            },
          };
        }
        notify('error', data.error || 'Gagal memulakan sesi.');
        return { ok: false };
      }
      notify(
        'success',
        'Permintaan sesi dihantar! Menunggu maklumat sambungan daripada penjual.',
      );
      setSelectedSessionId(data.session.id);
      setRoute('session-detail');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return { ok: true };
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghubungi pelayan.');
      return { ok: false };
    }
  };

  const openSession = (sessionId: number) => {
    setSelectedSessionId(sessionId);
    setRoute('session-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0F17] text-slate-100">
      <Navbar
        profile={profile}
        activeRoute={route}
        onNavigate={handleNavigate}
        onLogin={handleLogin}
        onLogout={handleLogout}
        authLoading={authLoading || !authReady}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {route === 'marketplace' && (
          <MarketplaceView
            listings={listings}
            loading={listingsLoading}
            error={listingsError}
            profile={profile}
            onStartSession={handleStartSession}
            onLogin={handleLogin}
            onGoWallet={() => handleNavigate('wallet')}
            onGoHost={() => handleNavigate('host')}
            onRetry={fetchMarketplace}
          />
        )}

        {route === 'wallet' && profile && (
          <WalletView
            profile={profile}
            onRefreshProfile={refreshProfile}
            onNotify={notify}
          />
        )}

        {route === 'host' && profile && (
          <HostDashboardView
            onOpenSession={openSession}
            onNotify={notify}
            onRefreshMarketplace={fetchMarketplace}
          />
        )}

        {route === 'sessions' && profile && (
          <SessionsListView
            onOpenSession={openSession}
            onGoMarketplace={() => handleNavigate('marketplace')}
            onNotify={notify}
          />
        )}

        {route === 'session-detail' && profile && selectedSessionId !== null && (
          <SessionRoomView
            sessionId={selectedSessionId}
            profile={profile}
            onBack={() => handleNavigate('sessions')}
            onGoWallet={() => handleNavigate('wallet')}
            onRefreshProfile={refreshProfile}
            onRefreshMarketplace={fetchMarketplace}
            onNotify={notify}
          />
        )}

        {route === 'admin' && profile?.role === 'admin' && (
          <AdminPanelView
            onRefreshProfile={refreshProfile}
            onRefreshMarketplace={fetchMarketplace}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="border-t border-slate-800/80 bg-[#0B0F17]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} KiraKuasa. Pasaran sewa kuasa PC &amp; GPU P2P.</p>
          <div className="flex flex-wrap gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('marketplace')}
              className="hover:text-slate-300"
            >
              Marketplace
            </button>
            <button
              type="button"
              onClick={() => (profile ? handleNavigate('wallet') : handleLogin())}
              className="hover:text-slate-300"
            >
              Dompet Prabayar
            </button>
            <button
              type="button"
              onClick={() => (profile ? handleNavigate('host') : handleLogin())}
              className="hover:text-slate-300"
            >
              Sewakan PC
            </button>
          </div>
        </div>
      </footer>

      <ToastBanner toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
