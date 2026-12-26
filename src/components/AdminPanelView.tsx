import { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatDateTime,
  formatRM,
  LISTING_STATUS_LABEL,
  TIER_LABELS,
  TX_STATUS_LABEL,
  TX_TYPE_LABEL,
} from '../lib/format.ts';
import type { Listing, WalletTransaction } from '../types.ts';

interface AdminPanelViewProps {
  onRefreshProfile: () => Promise<void>;
  onRefreshMarketplace: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function AdminPanelView({
  onRefreshProfile,
  onRefreshMarketplace,
  onNotify,
}: AdminPanelViewProps) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [stats, setStats] = useState({
    totalCommission: 0,
    completedSessions: 0,
    activeSessions: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ title: string; url: string } | null>(
    null,
  );

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/overview');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Akses ditolak.');
      setListings(data.listings ?? []);
      setTransactions(data.transactions ?? []);
      setStats(
        data.stats ?? { totalCommission: 0, completedSessions: 0, activeSessions: 0 },
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuatkan data admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const reviewListing = async (id: number, action: 'approve' | 'reject') => {
    setBusyKey(`listing-${id}`);
    try {
      const res = await authFetch(`/api/admin/listings/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengemas kini listing.');
      onNotify(
        'success',
        action === 'approve'
          ? 'Perkakasan diluluskan dan kini dipaparkan di Marketplace.'
          : 'Perkakasan telah ditolak.',
      );
      await Promise.all([loadOverview(), onRefreshMarketplace()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Ralat semakan.');
    } finally {
      setBusyKey(null);
    }
  };

  const reviewTransaction = async (id: number, action: 'approve' | 'reject') => {
    setBusyKey(`tx-${id}`);
    try {
      const res = await authFetch(`/api/admin/transactions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memproses transaksi.');
      onNotify(
        'success',
        action === 'approve'
          ? 'Transaksi disahkan dan baki dompet dikemas kini secara automatik.'
          : 'Transaksi ditolak.',
      );
      await Promise.all([loadOverview(), onRefreshProfile()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Ralat transaksi.');
    } finally {
      setBusyKey(null);
    }
  };

  const pendingListings = listings.filter((l) => l.status === 'pending');
  const pendingTx = transactions.filter((t) => t.status === 'pending');

  return (
    <div className="space-y-10">
      <section className="space-y-6 border-b border-slate-800/80 pb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Panel Admin
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Semak tangkap layar bukti perkakasan dan sahkan resit tambah nilai DuitNow QR
            atau permintaan pengeluaran bank.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="text-xs text-slate-400">Jumlah komisen platform (12%)</p>
            <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
              {formatRM(stats.totalCommission)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="text-xs text-slate-400">Menunggu semakan listing</p>
            <p className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
              {pendingListings.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="text-xs text-slate-400">Resit / Payout tertunda</p>
            <p className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
              {pendingTx.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="text-xs text-slate-400">Sesi aktif / selesai</p>
            <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {stats.activeSessions} / {stats.completedSessions}
            </p>
          </div>
        </div>
      </section>

      {/* Pending Listings Review */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white">
          Semakan Bukti Perkakasan ({pendingListings.length} tertunda)
        </h2>

        {loading ? (
          <div className="h-40 animate-pulse rounded-xl border border-slate-800 bg-[#111827]" />
        ) : pendingListings.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-[#111827] p-6 text-sm text-slate-400">
            Tiada perkakasan menunggu semakan buat masa ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {pendingListings.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] p-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-400">
                        {TIER_LABELS[item.tier]} · Hos: {item.hostName}
                      </p>
                      <h3 className="mt-0.5 text-base font-semibold text-white">
                        {item.title}
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-semibold text-white tabular-nums">
                      {formatRM(item.hourlyRate)}/jam
                    </span>
                  </div>

                  <p className="text-xs text-slate-300">
                    {item.cpu} · {item.gpu} · {item.ram} · {item.internetSpeed}
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      setPreviewImage({
                        title: `Bukti Perkakasan — ${item.title}`,
                        url: item.proofImageUrl,
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:underline"
                  >
                    <Eye className="h-4 w-4" />
                    Lihat Bukti Task Manager
                  </button>
                </div>

                <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    disabled={busyKey === `listing-${item.id}`}
                    onClick={() => reviewListing(item.id, 'reject')}
                    className="rounded-lg border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/15 disabled:opacity-50"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `listing-${item.id}`}
                    onClick={() => reviewListing(item.id, 'approve')}
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    Luluskan Iklan
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pending & Recent Wallet Transactions */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white">
          Pengesahan Resit Top-Up &amp; Payout ({pendingTx.length} tertunda)
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111827]">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Pengguna</th>
                <th className="px-4 py-3 font-medium">Jenis</th>
                <th className="px-4 py-3 font-medium">Rujukan / Bank</th>
                <th className="px-4 py-3 text-right font-medium">Jumlah</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <p className="font-medium text-white">{tx.userName}</p>
                    <p className="text-xs text-slate-400">{formatDateTime(tx.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-200">{TX_TYPE_LABEL[tx.type]}</td>
                  <td className="max-w-[220px] px-4 py-3 text-xs text-slate-400">
                    <p className="truncate">{tx.referenceNote || '-'}</p>
                    {tx.receiptUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            title: `Resit #${tx.id} — ${tx.userName}`,
                            url: tx.receiptUrl!,
                          })
                        }
                        className="mt-1 inline-flex items-center gap-1 text-cyan-400 hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Semak resit
                      </button>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-white tabular-nums">
                    {formatRM(tx.amount)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300">
                    {TX_STATUS_LABEL[tx.status]}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {tx.status === 'pending' &&
                    (tx.type === 'topup' || tx.type === 'payout') ? (
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `tx-${tx.id}`}
                          onClick={() => reviewTransaction(tx.id, 'reject')}
                          className="rounded-md border border-rose-500/40 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/15 disabled:opacity-50"
                        >
                          Tolak
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `tx-${tx.id}`}
                          onClick={() => reviewTransaction(tx.id, 'approve')}
                          className="rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          Sahkan
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* All Listings Overview */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white">Semua Perkakasan Berdaftar</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111827]">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Tajuk</th>
                <th className="px-4 py-3 font-medium">Hos</th>
                <th className="px-4 py-3 font-medium">Tier</th>
                <th className="px-4 py-3 text-right font-medium">Harga</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {listings.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-medium text-white">{l.title}</td>
                  <td className="px-4 py-3 text-slate-400">{l.hostName}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{TIER_LABELS[l.tier]}</td>
                  <td className="px-4 py-3 text-right font-mono text-white tabular-nums">
                    {formatRM(l.hourlyRate)}/j
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300">
                    {LISTING_STATUS_LABEL[l.status]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl border border-slate-700 bg-[#111827] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <h3 className="text-sm font-semibold text-white">{previewImage.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.title}
              referrerPolicy="no-referrer"
              className="w-full rounded-lg border border-slate-800"
            />
          </div>
        </div>
      )}
    </div>
  );
}
