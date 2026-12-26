import { useEffect, useState, type FormEvent } from 'react';
import { Eye, Upload, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  fileToCompressedDataUrl,
  formatDateTime,
  formatRM,
  TX_STATUS_LABEL,
  TX_TYPE_LABEL,
} from '../lib/format.ts';
import type { Profile, WalletTransaction } from '../types.ts';
import { DuitNowQRPlaceholder } from './DuitNowQRPlaceholder.tsx';

interface WalletViewProps {
  profile: Profile;
  onRefreshProfile: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

const PRESET_AMOUNTS = [10, 20, 50, 100];

export function WalletView({
  profile,
  onRefreshProfile,
  onNotify,
}: WalletViewProps) {
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [pendingPayouts, setPendingPayouts] = useState(0);
  const [loading, setLoading] = useState(true);

  // Top-Up form state
  const [topupAmount, setTopupAmount] = useState<number>(20);
  const [referenceNote, setReferenceNote] = useState('');
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submittingTopup, setSubmittingTopup] = useState(false);

  // Payout form state
  const [payoutAmount, setPayoutAmount] = useState('');
  const [bankName, setBankName] = useState(profile.bankName ?? 'Maybank');
  const [bankAccountNo, setBankAccountNo] = useState(profile.bankAccountNo ?? '');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // Receipt modal
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/wallet/summary');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuatkan dompet.');
      setTransactions(data.transactions ?? []);
      setTotalEarnings(Number(data.totalEarnings ?? 0));
      setPendingPayouts(Number(data.pendingPayouts ?? 0));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuatkan dompet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await fileToCompressedDataUrl(file);
      setReceiptFile(file);
      setReceiptPreview(compressed);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Fail tidak sah.');
    }
  };

  const handleTopupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!receiptPreview) {
      onNotify('error', 'Sila muat naik gambar resit DuitNow terlebih dahulu.');
      return;
    }
    if (topupAmount < 5) {
      onNotify('error', 'Jumlah tambah nilai minimum ialah RM5.00.');
      return;
    }

    setSubmittingTopup(true);
    try {
      const uploadRes = await authFetch('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'receipt', dataUrl: receiptPreview }),
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadData.error || 'Gagal memuat naik resit.');

      const txRes = await authFetch('/api/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({
          amount: topupAmount,
          receiptUrl: uploadData.url,
          referenceNote: referenceNote.trim() || `DuitNow QR RM${topupAmount.toFixed(2)}`,
        }),
      });
      const txData = await txRes.json();
      if (!txRes.ok) throw new Error(txData.error || 'Gagal menghantar tambah nilai.');

      setReceiptFile(null);
      setReceiptPreview(null);
      setReferenceNote('');
      onNotify(
        'success',
        'Permintaan tambah nilai berjaya dihantar! Menunggu pengesahan Admin.',
      );
      await loadSummary();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghantar top-up.');
    } finally {
      setSubmittingTopup(false);
    }
  };

  const handlePayoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(payoutAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 10) {
      onNotify('error', 'Jumlah pengeluaran minimum ialah RM10.00.');
      return;
    }
    if (numericAmount > profile.walletBalance) {
      onNotify('error', 'Baki dompet anda tidak mencukupi.');
      return;
    }

    setSubmittingPayout(true);
    try {
      const res = await authFetch('/api/wallet/payout', {
        method: 'POST',
        body: JSON.stringify({
          amount: numericAmount,
          bankName: bankName.trim(),
          bankAccountNo: bankAccountNo.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghantar pengeluaran.');

      setPayoutAmount('');
      onNotify(
        'success',
        'Permintaan pengeluaran ke akaun bank telah dihantar untuk diproses.',
      );
      await Promise.all([loadSummary(), onRefreshProfile()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses payout.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Header & Balance Summary */}
      <section className="space-y-6 border-b border-slate-800/80 pb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Dompet &amp; Tambah Nilai
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Urus kredit prabayar DuitNow QR, semak sejarah transaksi, dan mohon pengeluaran
            pendapatan penjual.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="text-xs text-slate-400">Baki dompet semasa</p>
            <p className="mt-2 font-mono text-3xl font-bold text-emerald-400 tabular-nums">
              {formatRM(profile.walletBalance)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="text-xs text-slate-400">Jumlah pendapatan penjual (88%)</p>
            <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
              {formatRM(totalEarnings)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="text-xs text-slate-400">Pengeluaran sedang diproses</p>
            <p className="mt-2 font-mono text-3xl font-bold text-amber-300 tabular-nums">
              {formatRM(pendingPayouts)}
            </p>
          </div>
        </div>
      </section>

      {/* Top-Up & Payout Split */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* DuitNow QR Top-Up */}
        <form
          onSubmit={handleTopupSubmit}
          className="space-y-6 rounded-xl border border-slate-800 bg-[#111827] p-6 lg:col-span-7"
        >
          <div>
            <h2 className="text-lg font-semibold text-white">
              Tambah Nilai Kredit (DuitNow QR)
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Pilih jumlah, imbas kod QR statik di bawah, dan muat naik resit pembayaran
              untuk pengesahan Admin.
            </p>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 sm:grid-cols-2">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Pilih jumlah (RM)
                </label>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {PRESET_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopupAmount(amt)}
                      className={`min-h-[40px] rounded-lg border font-mono text-sm font-medium tabular-nums transition-colors ${
                        topupAmount === amt
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      RM{amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={5}
                  max={5000}
                  step="1"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(Math.max(0, Number(e.target.value)))}
                  className="mt-3 min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white tabular-nums focus:border-cyan-500 focus:outline-none"
                  placeholder="Jumlah lain (min RM5)"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  No. rujukan (pilihan)
                </label>
                <input
                  type="text"
                  value={referenceNote}
                  onChange={(e) => setReferenceNote(e.target.value)}
                  placeholder="Contoh: DN-20261226-1024"
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Muat naik resit pembayaran
                </label>
                <label className="mt-1.5 flex min-h-[84px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-950/60 px-4 py-3 text-center transition-colors hover:border-cyan-500/60">
                  <Upload className="mb-1.5 h-5 w-5 text-slate-400" />
                  <span className="text-xs text-slate-300">
                    {receiptFile ? receiptFile.name : 'Klik untuk pilih gambar PNG / JPG'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleFileChange(e.target.files?.[0])}
                    className="sr-only"
                  />
                </label>
                {receiptPreview && (
                  <img
                    src={receiptPreview}
                    alt="Pratonton resit DuitNow"
                    className="mt-3 max-h-32 w-full rounded-lg border border-slate-800 object-cover"
                  />
                )}
              </div>
            </div>

            <DuitNowQRPlaceholder amount={topupAmount || 0} />
          </div>

          <button
            type="submit"
            disabled={submittingTopup}
            className="min-h-[44px] w-full rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
          >
            {submittingTopup ? 'Menghantar resit...' : 'Hantar Permintaan Tambah Nilai'}
          </button>
        </form>

        {/* Host Payout Request */}
        <form
          onSubmit={handlePayoutSubmit}
          className="flex flex-col justify-between gap-6 rounded-xl border border-slate-800 bg-[#111827] p-6 lg:col-span-5"
        >
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Pengeluaran ke Akaun Bank (Payout)
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Mohon pengeluaran baki dompet atau pendapatan bersih penjual (88%) terus
                ke akaun bank Malaysia anda. Minimum RM10.00.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Jumlah pengeluaran (RM)
              </label>
              <input
                type="number"
                min={10}
                step="0.01"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                placeholder="Contoh: 50.00"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white tabular-nums placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Nama bank</label>
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                <option value="Maybank">Maybank</option>
                <option value="CIMB Bank">CIMB Bank</option>
                <option value="Public Bank">Public Bank</option>
                <option value="RHB Bank">RHB Bank</option>
                <option value="Hong Leong Bank">Hong Leong Bank</option>
                <option value="Bank Islam">Bank Islam</option>
                <option value="AmBank">AmBank</option>
                <option value="BSN">Bank Simpanan Nasional (BSN)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Nombor akaun bank
              </label>
              <input
                type="text"
                value={bankAccountNo}
                onChange={(e) => setBankAccountNo(e.target.value)}
                placeholder="Masukkan nombor akaun"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white tabular-nums placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingPayout || profile.walletBalance < 10}
            className="min-h-[44px] w-full rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-5 py-2.5 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submittingPayout ? 'Memproses...' : 'Mohon Pengeluaran Bank'}
          </button>
        </form>
      </section>

      {/* Transaction History Ledger */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white">Sejarah Transaksi</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111827]">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Tarikh</th>
                <th className="px-4 py-3 font-medium">Jenis</th>
                <th className="px-4 py-3 font-medium">Catatan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Jumlah</th>
                <th className="px-4 py-3 text-right font-medium">Resit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Memuatkan transaksi...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Belum ada transaksi direkodkan. Mulakan dengan menambah nilai kredit.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const isCredit = tx.type === 'topup' || tx.type === 'host_earning';
                  const statusTone =
                    tx.status === 'approved' || tx.status === 'completed'
                      ? 'text-emerald-400'
                      : tx.status === 'rejected'
                        ? 'text-rose-400'
                        : 'text-amber-300';

                  return (
                    <tr key={tx.id} className="transition-colors hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400 tabular-nums">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-200">
                        {TX_TYPE_LABEL[tx.type]}
                      </td>
                      <td className="max-w-[240px] truncate px-4 py-3 text-slate-400">
                        {tx.referenceNote || '-'}
                      </td>
                      <td className={`px-4 py-3 text-xs font-medium ${statusTone}`}>
                        {TX_STATUS_LABEL[tx.status]}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                          isCredit ? 'text-emerald-400' : 'text-slate-200'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatRM(tx.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {tx.receiptUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewUrl(tx.receiptUrl)}
                            className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:underline"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Lihat
                          </button>
                        ) : (
                          <span className="text-xs text-slate-600">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-xl border border-slate-700 bg-[#111827] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Lampiran Resit</h3>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewUrl}
              alt="Resit pembayaran DuitNow"
              referrerPolicy="no-referrer"
              className="w-full rounded-lg border border-slate-800"
            />
          </div>
        </div>
      )}
    </div>
  );
}
