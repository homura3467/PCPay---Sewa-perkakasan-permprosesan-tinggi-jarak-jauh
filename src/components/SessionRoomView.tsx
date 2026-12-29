import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatDateTime,
  formatDurationHMS,
  formatRM,
  SESSION_STATUS_LABEL,
} from '../lib/format.ts';
import type { FlexibleSession, Profile } from '../types.ts';
import { parseRemoteCredentials, RemoteConnectCard } from './RemoteConnectCard.tsx';

interface SessionsListViewProps {
  onOpenSession: (id: number) => void;
  onGoMarketplace: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function SessionsListView({
  onOpenSession,
  onGoMarketplace,
  onNotify,
}: SessionsListViewProps) {
  const [sessions, setSessions] = useState<FlexibleSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await authFetch('/api/sessions/mine');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal memuatkan senarai sesi.');
        setSessions(data.sessions ?? []);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Ralat memuatkan sesi.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Sesi Saya
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Pantau permintaan sesi aktif, akses sambungan jarak jauh, dan sejarah caj
            Pay-As-You-Go anda.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoMarketplace}
          className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
        >
          Sewa PC Baharu
        </button>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-slate-800 bg-[#111827]" />
      ) : sessions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#111827]/50 p-12 text-center">
          <p className="text-sm text-slate-400">
            Anda belum mempunyai sebarang sesi sewaan lagi.
          </p>
          <button
            type="button"
            onClick={onGoMarketplace}
            className="mt-4 rounded-lg border border-slate-700 px-4 py-2 text-sm text-white hover:bg-slate-800"
          >
            Terokai Marketplace
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#111827]">
          {sessions.map((s) => {
            const statusTone =
              s.status === 'active'
                ? 'text-emerald-400'
                : s.status === 'waiting_host'
                  ? 'text-amber-300'
                  : s.status === 'cancelled'
                    ? 'text-rose-400'
                    : 'text-slate-400';

            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenSession(s.id)}
                className="flex w-full flex-col justify-between gap-3 p-5 text-left transition-colors hover:bg-slate-800/40 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-400">
                    <span>Sesi #{s.id}</span>
                    <span className="mx-1.5">·</span>
                    <span className={`font-medium ${statusTone}`}>
                      {SESSION_STATUS_LABEL[s.status]}
                    </span>
                    <span className="mx-1.5">·</span>
                    <span>Hos: {s.hostName}</span>
                  </p>
                  <h3 className="text-base font-semibold text-white">{s.listingTitle}</h3>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(s.createdAt)}
                    {s.totalMinutes ? ` · ${s.totalMinutes} minit` : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-base font-semibold text-white tabular-nums">
                    {s.totalCharged !== null
                      ? formatRM(s.totalCharged)
                      : `${formatRM(s.hourlyRate)}/jam`}
                  </p>
                  <p className="text-xs text-cyan-400">Buka Bilik Sesi</p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface SessionRoomViewProps {
  sessionId: number;
  profile: Profile;
  onBack: () => void;
  onGoWallet: () => void;
  onRefreshProfile: () => Promise<void>;
  onRefreshMarketplace: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function SessionRoomView({
  sessionId,
  profile,
  onBack,
  onGoWallet,
  onRefreshProfile,
  onRefreshMarketplace,
  onNotify,
}: SessionRoomViewProps) {
  const [session, setSession] = useState<FlexibleSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [ending, setEnding] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoCutoffTriggeredRef = useRef(false);

  const loadSession = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await authFetch(`/api/sessions/${sessionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuatkan bilik sesi.');
      setSession(data.session);
    } catch (err) {
      if (!silent) {
        onNotify('error', err instanceof Error ? err.message : 'Sesi tidak ditemui.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, [sessionId]);

  // Poll status while waiting for host to supply connection details
  useEffect(() => {
    if (!session || session.status !== 'waiting_host') return;
    const poll = window.setInterval(() => loadSession(true), 6000);
    return () => window.clearInterval(poll);
  }, [session?.status, sessionId]);

  // Live 1-second timer while session is active
  useEffect(() => {
    if (!session || session.status !== 'active') return;
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [session?.status]);

  const handleCancel = async () => {
    if (!session) return;
    setCancelling(true);
    try {
      const res = await authFetch(`/api/sessions/${session.id}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membatalkan sesi.');
      onNotify('info', 'Permintaan sesi telah dibatalkan.');
      await loadSession(true);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Ralat membatalkan sesi.');
    } finally {
      setCancelling(false);
    }
  };

  const handleEndSession = async () => {
    if (!session) return;
    setEnding(true);
    try {
      const res = await authFetch(`/api/sessions/${session.id}/end`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menamatkan sesi.');
      onNotify(
        'success',
        `Sesi selesai! Jumlah caj: ${formatRM(data.session.totalCharged)} (${data.session.totalMinutes} minit).`,
      );
      await Promise.all([loadSession(true), onRefreshProfile(), onRefreshMarketplace()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Ralat menamatkan sesi.');
    } finally {
      setEnding(false);
    }
  };

  const activeElapsedSeconds =
    session?.status === 'active' && session.startedAt
      ? Math.max(0, (nowMs - new Date(session.startedAt).getTime()) / 1000)
      : 0;
  const activeRenterWallet =
    session && profile.id === session.renterId
      ? profile.walletBalance
      : (session?.renterBalance ?? 0);
  const activeMaxDurationSeconds = session ? session.maxSessionHours * 3600 : 0;
  const activeMaxWalletSeconds =
    session && session.hourlyRate > 0
      ? Math.floor((activeRenterWallet / session.hourlyRate) * 3600)
      : 0;
  const activeAutoCutoffLimit = Math.max(
    0,
    Math.min(activeMaxDurationSeconds, activeMaxWalletSeconds),
  );
  const activeSecondsUntilCutoff = Math.max(0, activeAutoCutoffLimit - activeElapsedSeconds);

  // Trigger Auto-Cutoff once when active session reaches maxSessionHours or wallet limit
  useEffect(() => {
    if (
      session?.status === 'active' &&
      activeSecondsUntilCutoff <= 0 &&
      activeElapsedSeconds >= 60 &&
      !ending &&
      !autoCutoffTriggeredRef.current
    ) {
      autoCutoffTriggeredRef.current = true;
      onNotify(
        'info',
        'Had masa atau baki dompet telah dicapai. Auto-Cutoff sedang menamatkan sesi.',
      );
      void handleEndSession();
    }
  }, [session?.status, activeSecondsUntilCutoff, activeElapsedSeconds, ending]);

  if (loading) {
    return (
      <div className="h-72 animate-pulse rounded-xl border border-slate-800 bg-[#111827]" />
    );
  }

  if (!session) {
    return (
      <div className="space-y-4 rounded-xl border border-slate-800 bg-[#111827] p-8 text-center">
        <p className="text-slate-300">Sesi tidak ditemui atau anda tiada akses.</p>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-white hover:bg-slate-800"
        >
          Kembali
        </button>
      </div>
    );
  }

  const isRenter = profile.id === session.renterId;
  const elapsedSeconds = activeElapsedSeconds;
  const elapsedMinutesForEstimate = Math.max(1, Math.ceil(elapsedSeconds / 60));
  const estimatedCharge =
    session.status === 'active'
      ? Math.round((elapsedMinutesForEstimate / 60) * session.hourlyRate * 100) / 100
      : 0;
  const renterWalletNow = activeRenterWallet;
  const remainingBalance = Math.max(0, renterWalletNow - estimatedCharge);
  const minutesLeft =
    session.hourlyRate > 0 ? (remainingBalance / session.hourlyRate) * 60 : 0;
  const secondsUntilCutoff = activeSecondsUntilCutoff;
  const lowBalanceWarning =
    session.status === 'active' && isRenter && (minutesLeft < 15 || secondsUntilCutoff < 900);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Sesi Saya
      </button>

      {/* Low Balance Warning (< 15 minutes remaining) */}
      {lowBalanceWarning && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-500/50 bg-[#23190b] p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-amber-200">
                Amaran Baki Hampir Habis
              </p>
              <p className="text-xs text-amber-100/80">
                Baki dompet anda dianggarkan hanya mencukupi kurang daripada{' '}
                <strong className="font-mono">{Math.max(0, Math.floor(minutesLeft))} minit</strong>{' '}
                penggunaan lagi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoWallet}
            className="shrink-0 whitespace-nowrap rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300"
          >
            Tambah Nilai Pantas
          </button>
        </div>
      )}

      {/* Room Header Card */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <p className="text-xs text-slate-400">
              <span>Bilik Sesi #{session.id}</span>
              <span className="mx-1.5">·</span>
              <span
                className={
                  session.status === 'active'
                    ? 'font-medium text-emerald-400'
                    : session.status === 'waiting_host'
                      ? 'font-medium text-amber-300'
                      : 'text-slate-300'
                }
              >
                {SESSION_STATUS_LABEL[session.status]}
              </span>
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">{session.listingTitle}</h1>
            <p className="mt-1 text-xs text-slate-400">
              {session.listingCpu} · {session.listingGpu} · {session.listingRam} · Hos:{' '}
              {session.hostName}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400">Kadar sewaan</p>
            <p className="font-mono text-xl font-bold text-white tabular-nums">
              {formatRM(session.hourlyRate)}/jam
            </p>
            <p className="text-xs text-slate-500">Had: {session.maxSessionHours} jam</p>
          </div>
        </div>

        {/* WAITING HOST STATE */}
        {session.status === 'waiting_host' && (
          <div className="space-y-4 py-8 text-center">
            <h2 className="text-lg font-semibold text-white">
              Menunggu Maklumat Sambungan Penjual
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-400">
              Permintaan sesi anda telah dihantar kepada{' '}
              <strong className="text-slate-200">{session.hostName}</strong>. Sebaik sahaja
              hos memasukkan ID Parsec / RustDesk, pemasa masa nyata akan bermula secara
              automatik.
            </p>
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancel}
              className="mt-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-rose-300 hover:bg-slate-800 disabled:opacity-50"
            >
              {cancelling ? 'Membatalkan...' : 'Batalkan Permintaan'}
            </button>
          </div>
        )}

        {/* ACTIVE SESSION LIVE TIMER */}
        {session.status === 'active' && (
          <div className="space-y-6 pt-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <p className="text-xs text-slate-400">Tempoh berjalan</p>
                <p className="mt-1 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
                  {formatDurationHMS(elapsedSeconds)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <p className="text-xs text-slate-400">Auto-Cutoff berbaki</p>
                <p
                  className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                    secondsUntilCutoff < 900 ? 'text-amber-300' : 'text-slate-100'
                  }`}
                >
                  {formatDurationHMS(secondsUntilCutoff)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <p className="text-xs text-slate-400">Anggaran caj semasa</p>
                <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                  {formatRM(estimatedCharge)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <p className="text-xs text-slate-400">Anggaran baki selepas caj</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                  {formatRM(remainingBalance)}
                </p>
              </div>
            </div>

            {/* Sambungan Jarak Jauh (RemoteConnectCard) */}
            {(() => {
              const parsed = parseRemoteCredentials(session.remoteCredentials);
              return (
                <RemoteConnectCard
                  software={session.remoteSoftware}
                  remoteId={parsed.remoteId}
                  remotePassword={parsed.remotePassword}
                  rawCredentials={session.remoteCredentials ?? ''}
                />
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-5">
              <p className="text-xs text-slate-400">
                Caj dikira mengikut minit sebenar (Pay-As-You-Go) apabila sesi ditamatkan.
              </p>
              <button
                type="button"
                disabled={ending}
                onClick={handleEndSession}
                className="min-h-[44px] rounded-lg bg-rose-500 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-400 disabled:opacity-60"
              >
                {ending ? 'Menamatkan & mengira caj...' : 'Tamat Sesi'}
              </button>
            </div>
          </div>
        )}

        {/* COMPLETED SESSION BREAKDOWN */}
        {session.status === 'completed' && (
          <div className="space-y-4 pt-6">
            <h2 className="text-base font-semibold text-white">
              Ringkasan Penyelesaian Sesi
            </h2>
            <dl className="divide-y divide-slate-800 border-y border-slate-800 text-sm">
              <div className="flex justify-between py-3">
                <dt className="text-slate-400">Mula / Tamat</dt>
                <dd className="text-slate-200">
                  {formatDateTime(session.startedAt)} — {formatDateTime(session.endedAt)}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-slate-400">Jumlah minit dibilkan</dt>
                <dd className="font-mono font-medium text-white tabular-nums">
                  {session.totalMinutes ?? 0} minit
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-slate-400">Jumlah caj penyewa</dt>
                <dd className="font-mono font-semibold text-white tabular-nums">
                  {formatRM(session.totalCharged ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-slate-400">Komisen platform (12%)</dt>
                <dd className="font-mono text-slate-300 tabular-nums">
                  {formatRM(session.platformCommission ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-slate-400">Kredit bersih penjual (88%)</dt>
                <dd className="font-mono font-semibold text-emerald-400 tabular-nums">
                  {formatRM(session.hostPayout ?? 0)}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {session.status === 'cancelled' && (
          <p className="py-8 text-center text-sm text-slate-400">
            Sesi ini telah dibatalkan dan tiada caj dikenakan ke dompet anda.
          </p>
        )}
      </div>
    </div>
  );
}
