import { useEffect, useState, type FormEvent } from 'react';
import { Copy, Upload } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  fileToCompressedDataUrl,
  formatDateTime,
  formatRM,
  LISTING_STATUS_LABEL,
  SESSION_STATUS_LABEL,
  TIER_LABELS,
} from '../lib/format.ts';
import type { FlexibleSession, Listing, TierType } from '../types.ts';
import {
  computeAutoTier,
  parseAgentSpecJson,
  REMOTE_SOFTWARE_OPTIONS,
  USE_CASE_LABEL,
} from '../lib/tiering.ts';
import { HostHelperScripts } from './HostHelperScripts.tsx';

interface HostDashboardViewProps {
  onOpenSession: (sessionId: number) => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
  onRefreshMarketplace: () => Promise<void>;
}

export function HostDashboardView({
  onOpenSession,
  onNotify,
  onRefreshMarketplace,
}: HostDashboardViewProps) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [sessions, setSessions] = useState<FlexibleSession[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Listing Form
  const [title, setTitle] = useState('');
  const [cpu, setCpu] = useState('');
  const [gpu, setGpu] = useState('');
  const [ram, setRam] = useState('');
  const [internetSpeed, setInternetSpeed] = useState('');
  const [tier, setTier] = useState<TierType>('tier_2');
  const [hourlyRate, setHourlyRate] = useState('4.50');
  const [maxSessionHours, setMaxSessionHours] = useState('6');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [agentJson, setAgentJson] = useState('');
  const [creating, setCreating] = useState(false);

  const liveTierPreview = computeAutoTier({ cpu, gpu, ram, fallbackTier: tier });

  const handleApplyAgentJson = () => {
    const parsed = parseAgentSpecJson(agentJson);
    if (!parsed) {
      onNotify(
        'error',
        'Format JSON tidak sah. Tampal output terus daripada kiraKuasa_agent.py.',
      );
      return;
    }
    if (parsed.cpu) setCpu(parsed.cpu);
    if (parsed.gpu) setGpu(parsed.gpu);
    if (parsed.ram) setRam(parsed.ram);
    if (parsed.internetSpeed) setInternetSpeed(parsed.internetSpeed);
    const detected = computeAutoTier({
      cpu: parsed.cpu,
      gpu: parsed.gpu,
      ram: parsed.ram,
      cpuCores: parsed.cpuCores,
      gpuVramGb: parsed.gpuVramGb,
      ramGb: parsed.ramGb,
    });
    setTier(detected.recommendedTier);
    setAgentJson('');
    onNotify(
      'success',
      `Spesifikasi diisi & dilabel automatik: ${detected.categories.map((c) => USE_CASE_LABEL[c]).join(', ')}.`,
    );
  };

  // Incoming session acceptance form state keyed by session ID
  const [softwareById, setSoftwareById] = useState<Record<number, string>>({});
  const [remoteIdById, setRemoteIdById] = useState<Record<number, string>>({});
  const [passwordById, setPasswordById] = useState<Record<number, string>>({});
  const [startingSessionId, setStartingSessionId] = useState<number | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/host/dashboard');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuatkan papan pemuka penjual.');
      setListings(data.listings ?? []);
      setSessions(data.sessions ?? []);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Ralat memuatkan data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleProofChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      setProofFile(file);
      setProofPreview(dataUrl);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Fail tidak sah.');
    }
  };

  const handleCreateListing = async (e: FormEvent) => {
    e.preventDefault();
    if (!proofPreview) {
      onNotify('error', 'Sila muat naik gambar bukti (Task Manager screenshot).');
      return;
    }

    setCreating(true);
    try {
      const upRes = await authFetch('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'proof', dataUrl: proofPreview }),
      });
      const upData = await upRes.json();
      if (!upRes.ok) throw new Error(upData.error || 'Gagal memuat naik bukti.');

      const res = await authFetch('/api/host/listings', {
        method: 'POST',
        body: JSON.stringify({
          title,
          cpu,
          gpu,
          ram,
          internetSpeed,
          tier,
          hourlyRate: Number(hourlyRate),
          maxSessionHours: Number(maxSessionHours),
          proofImageUrl: upData.url,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mencipta senarai perkakasan.');

      setTitle('');
      setCpu('');
      setGpu('');
      setRam('');
      setInternetSpeed('');
      setProofFile(null);
      setProofPreview(null);
      onNotify(
        'success',
        'Perkakasan berjaya dihantar! Menunggu kelulusan Admin sebelum dipaparkan.',
      );
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghantar borang.');
    } finally {
      setCreating(false);
    }
  };

  const handleStartSession = async (session: FlexibleSession) => {
    const remoteSoftware = softwareById[session.id] ?? 'RustDesk';
    const remoteId = (remoteIdById[session.id] ?? '').trim();
    const remotePassword = (passwordById[session.id] ?? '').trim();
    const remoteCredentials = remotePassword
      ? `ID: ${remoteId} | Pass: ${remotePassword}`
      : remoteId;
    if (remoteId.length < 4) {
      onNotify(
        'error',
        'Sila masukkan ID sambungan (cth: ID RustDesk / pautan Parsec).',
      );
      return;
    }

    setStartingSessionId(session.id);
    try {
      const res = await authFetch(`/api/sessions/${session.id}/start`, {
        method: 'POST',
        body: JSON.stringify({ remoteSoftware, remoteCredentials }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memulakan sesi.');
      onNotify('success', `Sesi #${session.id} kini aktif! Pemasa masa nyata telah bermula.`);
      await Promise.all([loadData(), onRefreshMarketplace()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memulakan sesi.');
    } finally {
      setStartingSessionId(null);
    }
  };

  const handleToggleAvailability = async (listing: Listing) => {
    try {
      const res = await authFetch(`/api/host/listings/${listing.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !listing.isAvailable }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengemas kini status.');
      onNotify(
        'info',
        listing.isAvailable
          ? 'Perkakasan disembunyikan sementara dari Marketplace.'
          : 'Perkakasan kembali tersedia di Marketplace.',
      );
      await Promise.all([loadData(), onRefreshMarketplace()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengemas kini.');
    }
  };

  const handleCopyAgentCommand = async (listing: Listing) => {
    try {
      const res = await authFetch(`/api/host/listings/${listing.id}/agent-token`);
      const data = await res.json();
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Gagal mendapatkan token ejen.');
      }
      const cmd = `python kiraKuasa_agent.py --watch --url ${window.location.origin} --listing ${listing.id} --token ${data.token}`;
      await navigator.clipboard.writeText(cmd);
      onNotify(
        'success',
        `Arahan daemon Auto-Cutoff untuk "${listing.title}" telah disalin ke papan keratan.`,
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyalin arahan ejen.',
      );
    }
  };

  const waitingSessions = sessions.filter((s) => s.status === 'waiting_host');
  const otherSessions = sessions.filter((s) => s.status !== 'waiting_host');

  return (
    <div className="space-y-10">
      <section className="border-b border-slate-800/80 pb-6">
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Papan Pemuka Penjual
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Daftar perkakasan untuk disewakan, hantar bukti Task Manager, dan terima
          permintaan sesi fleksibel. Anda menerima 88% bersih bagi setiap sesi selesai.
        </p>
      </section>

      {/* Cara Menyewakan Kuasa PC/Laptop Anda + 1-Klik Windows Helper Scripts */}
      <section className="space-y-6">
        <div className="space-y-5 border-b border-slate-800/80 pb-8">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Cara Menyewakan Kuasa PC/Laptop Anda
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Ikut langkah keselamatan asas ini sebelum berkongsi akses kepada penyewa.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <p className="font-mono text-xs text-cyan-400 tabular-nums">01</p>
              <h3 className="text-sm font-semibold text-white">
                Sediakan Ruang Kerja Selamat &amp; Perisian Remote
              </h3>
              <p className="text-sm leading-relaxed text-slate-400">
                Cipta satu Windows User Account baharu (Standard User) supaya penyewa tidak
                boleh membuka fail peribadi anda. Pasang perisian percuma Parsec atau
                RustDesk pada akaun tersebut.
              </p>
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-4">
              <p className="font-mono text-xs text-cyan-400 tabular-nums">02</p>
              <h3 className="text-sm font-semibold text-white">
                Muat Naik Bukti Spesifikasi
              </h3>
              <p className="text-sm leading-relaxed text-slate-400">
                Ambil tangkap layar (screenshot) paparan Task Manager (Performance) komputer
                anda dan muat naik di borang pendaftaran. Setelah diluluskan Admin,
                perkakasan anda akan muncul di Marketplace.
              </p>
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-4">
              <p className="font-mono text-xs text-cyan-400 tabular-nums">03</p>
              <h3 className="text-sm font-semibold text-white">
                Kongsi Akses &amp; Tamatkan Sambungan
              </h3>
              <p className="text-sm leading-relaxed text-slate-400">
                Apabila menerima tempahan, masukkan ID &amp; Kata Laluan sementara ke dalam
                bilik sesi. Setelah penyewa menekan &ldquo;Tamat Sesi&rdquo;, pastikan anda
                menukar kata laluan atau memutuskan sambungan di Parsec/RustDesk untuk
                menutup akses sepenuhnya.
              </p>
            </div>
          </div>
        </div>

        <HostHelperScripts />
      </section>

      {/* Incoming waiting_host sessions */}
      {waitingSessions.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-amber-300">
            Permintaan Sesi Masuk ({waitingSessions.length})
          </h2>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {waitingSessions.map((s) => (
              <div
                key={s.id}
                className="space-y-4 rounded-xl border border-amber-500/40 bg-[#111827] p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-400">
                      Sesi #{s.id} · Penyewa: {s.renterName}
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold text-white">
                      {s.listingTitle}
                    </h3>
                  </div>
                  <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                    {formatRM(s.hourlyRate)}/jam
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs text-slate-400">Perisian</label>
                    <select
                      value={softwareById[s.id] ?? 'RustDesk'}
                      onChange={(e) =>
                        setSoftwareById((prev) => ({ ...prev, [s.id]: e.target.value }))
                      }
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                    >
                      {REMOTE_SOFTWARE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400">ID PC / Pautan</label>
                    <input
                      type="text"
                      value={remoteIdById[s.id] ?? ''}
                      onChange={(e) =>
                        setRemoteIdById((prev) => ({
                          ...prev,
                          [s.id]: e.target.value,
                        }))
                      }
                      placeholder="123 456 789"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400">
                      Kata laluan sementara
                    </label>
                    <input
                      type="text"
                      value={passwordById[s.id] ?? ''}
                      onChange={(e) =>
                        setPasswordById((prev) => ({
                          ...prev,
                          [s.id]: e.target.value,
                        }))
                      }
                      placeholder="Kuasa2026"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenSession(s.id)}
                    className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Lihat Bilik Sesi
                  </button>
                  <button
                    type="button"
                    disabled={startingSessionId === s.id}
                    onClick={() => handleStartSession(s)}
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                  >
                    {startingSessionId === s.id ? 'Memulakan...' : 'Mula Sesi Sekarang'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Split: Create Listing Form + Host Listings */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleCreateListing}
          className="space-y-4 rounded-xl border border-slate-800 bg-[#111827] p-6 lg:col-span-6"
        >
          <div>
            <h2 className="text-lg font-semibold text-white">Tambah Perkakasan Baharu</h2>
            <p className="mt-1 text-xs text-slate-400">
              Admin akan menyemak tangkap layar Task Manager sebelum menyenaraikan PC anda.
              Kategori kegunaan (AI, Workstation, Gaming, Awan) dilabel secara automatik.
            </p>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <label className="block text-xs font-medium text-emerald-300">
              Import Pantas dari kiraKuasa_agent.py (pilihan)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={2}
                value={agentJson}
                onChange={(e) => setAgentJson(e.target.value)}
                placeholder='{"cpu":"Ryzen 9 7950X (16C)","gpu":"RTX 4090 24GB","ram":"64GB RAM"}'
                className="min-h-[42px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleApplyAgentJson}
                className="shrink-0 self-start rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                Auto-Isi
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Tajuk iklan</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Rig AI RTX 4090 Watercooled"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300">CPU</label>
              <input
                type="text"
                value={cpu}
                onChange={(e) => setCpu(e.target.value)}
                placeholder="Ryzen 9 7950X"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">GPU</label>
              <input
                type="text"
                value={gpu}
                onChange={(e) => setGpu(e.target.value)}
                placeholder="NVIDIA RTX 4080 16GB"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">RAM</label>
              <input
                type="text"
                value={ram}
                onChange={(e) => setRam(e.target.value)}
                placeholder="64GB DDR5"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Kelajuan internet
              </label>
              <input
                type="text"
                value={internetSpeed}
                onChange={(e) => setInternetSpeed(e.target.value)}
                placeholder="500 Mbps Unifi"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-300">Pilihan Tier</label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as TierType)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                <option value="tier_1">Tier 1: Asas</option>
                <option value="tier_2">Tier 2: Pertengahan</option>
                <option value="tier_3">Tier 3: Berkuasa Tinggi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Harga sejam (RM)
              </label>
              <input
                type="number"
                min="0.50"
                step="0.10"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-sm text-white tabular-nums focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Had jam maksimum
              </label>
              <input
                type="number"
                min="1"
                max="24"
                value={maxSessionHours}
                onChange={(e) => setMaxSessionHours(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-sm text-white tabular-nums focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 px-3.5 py-2.5 text-xs">
            <span className="text-slate-400">Label Auto-Tier dikesan: </span>
            <span className="font-medium text-cyan-300">
              {liveTierPreview.categories.map((c) => USE_CASE_LABEL[c]).join(' · ')}
            </span>
            <span className="ml-2 text-slate-500">
              (Cadangan: {TIER_LABELS[liveTierPreview.recommendedTier]})
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">
              Gambar bukti (Task Manager screenshot)
            </label>
            <label className="mt-1.5 flex min-h-[84px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-950/60 px-4 py-3 text-center transition-colors hover:border-cyan-500/60">
              <Upload className="mb-1.5 h-5 w-5 text-slate-400" />
              <span className="text-xs text-slate-300">
                {proofFile ? proofFile.name : 'Muat naik tangkap layar PNG / JPG'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleProofChange(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
            {proofPreview && (
              <img
                src={proofPreview}
                alt="Pratonton bukti Task Manager"
                className="mt-3 max-h-36 w-full rounded-lg border border-slate-800 object-cover"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={creating}
            className="min-h-[44px] w-full rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
          >
            {creating ? 'Menghantar...' : 'Hantar untuk Semakan Admin'}
          </button>
        </form>

        {/* Host Listings List */}
        <div className="space-y-4 lg:col-span-6">
          <h2 className="text-lg font-semibold text-white">
            Perkakasan Saya ({listings.length})
          </h2>

          {loading ? (
            <div className="h-48 animate-pulse rounded-xl border border-slate-800 bg-[#111827]" />
          ) : listings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#111827]/50 p-10 text-center text-sm text-slate-400">
              Anda belum mendaftarkan sebarang PC. Isi borang di sebelah untuk mula menjana
              pendapatan.
            </div>
          ) : (
            <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#111827]">
              {listings.map((item) => {
                const statusTone =
                  item.status === 'approved'
                    ? 'text-emerald-400'
                    : item.status === 'rejected'
                      ? 'text-rose-400'
                      : 'text-amber-300';

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <p className="text-xs text-slate-400">
                        <span>{TIER_LABELS[item.tier]}</span>
                        <span className="mx-1.5">·</span>
                        <span className={statusTone}>{LISTING_STATUS_LABEL[item.status]}</span>
                      </p>
                      <h3 className="font-semibold text-white">{item.title}</h3>
                      <p className="text-xs text-slate-400">
                        {item.cpu} · {item.gpu} · {item.ram}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-4">
                      <span className="font-mono text-sm font-semibold text-white tabular-nums">
                        {formatRM(item.hourlyRate)}/j
                      </span>
                      {item.status === 'approved' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyAgentCommand(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                            title="Salin arahan daemon Auto-Cutoff kiraKuasa_agent.py"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Ejen
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleAvailability(item)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                              item.isAvailable
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                                : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                            }`}
                          >
                            {item.isAvailable ? 'Aktif' : 'Disembunyikan'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Other host sessions */}
          {otherSessions.length > 0 && (
            <div className="space-y-3 pt-4">
              <h3 className="text-base font-semibold text-white">Rekod Sesi Hos</h3>
              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#111827]">
                {otherSessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onOpenSession(s.id)}
                    className="flex w-full items-center justify-between gap-4 p-4 text-left transition-colors hover:bg-slate-800/40"
                  >
                    <div>
                      <p className="text-sm font-medium text-white">{s.listingTitle}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {SESSION_STATUS_LABEL[s.status]} · {s.renterName} ·{' '}
                        {formatDateTime(s.createdAt)}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                      {s.hostPayout !== null ? `+${formatRM(s.hostPayout)}` : formatRM(s.hourlyRate)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
