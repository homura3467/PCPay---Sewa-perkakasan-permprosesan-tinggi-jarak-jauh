import { useMemo, useState } from 'react';
import { AlertTriangle, Cpu, Search, ServerOff, X } from 'lucide-react';
import type { Listing, Profile, UseCaseCategory } from '../types.ts';
import { formatRM, TIER_LABELS } from '../lib/format.ts';
import { computeAutoTier, USE_CASE_DESC, USE_CASE_LABEL } from '../lib/tiering.ts';

interface MarketplaceViewProps {
  listings: Listing[];
  loading: boolean;
  error: string | null;
  profile: Profile | null;
  onStartSession: (listing: Listing) => Promise<{
    ok: boolean;
    insufficient?: { required: number; current: number; listing: Listing };
  }>;
  onLogin: () => void;
  onGoWallet: () => void;
  onGoHost: () => void;
  onRetry: () => void;
}

type FilterCategory = 'all' | UseCaseCategory;

const HERO_IMAGE = '/src/assets/images/hero_workstation_rig_1798299994796.jpg';

const FILTER_OPTIONS: { id: FilterCategory; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'AI', label: 'AI & LLM' },
  { id: 'Workstation', label: 'Workstation' },
  { id: 'Gaming', label: 'Gaming' },
  { id: 'Awan', label: 'Awan' },
];

export function MarketplaceView({
  listings,
  loading,
  error,
  profile,
  onStartSession,
  onLogin,
  onGoWallet,
  onGoHost,
  onRetry,
}: MarketplaceViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [insufficientModal, setInsufficientModal] = useState<{
    required: number;
    current: number;
    listing: Listing;
  } | null>(null);

  const enrichedListings = useMemo(
    () =>
      listings.map((item) => ({
        item,
        tierInfo: computeAutoTier({
          cpu: item.cpu,
          gpu: item.gpu,
          ram: item.ram,
          fallbackTier: item.tier,
        }),
      })),
    [listings],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedListings.filter(({ item, tierInfo }) => {
      const matchCategory =
        selectedCategory === 'all' || tierInfo.categories.includes(selectedCategory);
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.cpu.toLowerCase().includes(q) ||
        item.gpu.toLowerCase().includes(q) ||
        item.ram.toLowerCase().includes(q) ||
        (item.hostName ?? '').toLowerCase().includes(q) ||
        tierInfo.categories.some((c) => c.toLowerCase().includes(q));
      return matchCategory && matchQuery;
    });
  }, [enrichedListings, selectedCategory, searchQuery]);

  const lowestRate = useMemo(() => {
    if (listings.length === 0) return 0;
    return Math.min(...listings.map((l) => l.hourlyRate));
  }, [listings]);

  const aiReadyCount = useMemo(
    () => enrichedListings.filter(({ tierInfo }) => tierInfo.categories.includes('AI')).length,
    [enrichedListings],
  );

  const handleRent = async (listing: Listing) => {
    if (!profile) {
      onLogin();
      return;
    }
    setBusyId(listing.id);
    try {
      const res = await onStartSession(listing);
      if (res.insufficient) {
        setInsufficientModal(res.insufficient);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-10">
      {/* Split Architectural Hero */}
      <section className="grid grid-cols-1 items-stretch gap-8 border-b border-slate-800/80 pb-10 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-6 lg:col-span-7">
          <div className="space-y-4">
            <p className="text-sm font-medium text-cyan-400">
              Sewaan Kuasa PC &amp; GPU Peer-to-Peer · Pay-As-You-Go
            </p>
            <h1
              className="max-w-2xl text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl"
              style={{ textWrap: 'balance' }}
            >
              Akses kuasa pemprosesan jarak jauh tanpa kontrak jam tetap
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-300">
              Tambah nilai kredit prabayar melalui DuitNow QR, pilih perkakasan mengikut
              keperluan AI, rendering atau pembangunan, dan tamatkan sesi bila-bila masa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                document
                  .getElementById('marketplace-list')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="min-h-[44px] rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              Lihat Perkakasan Tersedia
            </button>
            <button
              type="button"
              onClick={() => (profile ? onGoHost() : onLogin())}
              className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-900/70 px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
            >
              Sewakan PC Anda
            </button>
          </div>
        </div>

        <div className="relative min-h-[260px] overflow-hidden rounded-xl border border-slate-800/80 bg-[#111827] lg:col-span-5">
          {!brokenImages[HERO_IMAGE] ? (
            <img
              src={HERO_IMAGE}
              alt="Stesen kerja PC berprestasi tinggi dalam studio gelap"
              referrerPolicy="no-referrer"
              onError={() =>
                setBrokenImages((prev) => ({ ...prev, [HERO_IMAGE]: true }))
              }
              className="h-full w-full object-cover object-center lg:h-full"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 p-8">
              <Cpu className="h-16 w-16 text-slate-600" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B0F17]/90 via-[#0B0F17]/40 to-transparent p-5">
            <p className="text-xs text-slate-300">
              Minimum baki 1 jam diperlukan untuk memulakan sesi · Komisen platform 12%
            </p>
          </div>
        </div>
      </section>

      {/* Full-width concise summary row from real DB data */}
      <section className="grid grid-cols-2 gap-6 border-b border-slate-800/80 pb-8 md:grid-cols-4">
        <div>
          <p className="text-xs text-slate-400">Nod tersedia</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
            {listings.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Kadar terendah</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
            {listings.length > 0 ? `${formatRM(lowestRate)}/j` : '-'}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Sedia AI / VRAM tinggi</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
            {aiReadyCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Bahagian bersih penjual</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
            88%
          </p>
        </div>
      </section>

      {/* Cara Menyewa & Guna Perkakasan */}
      <section className="space-y-5 border-b border-slate-800/80 pb-10">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">
            Cara Menyewa &amp; Guna Perkakasan
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Tiga langkah ringkas untuk mula menggunakan PC berkuasa tinggi secara jarak jauh.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-2 border-t border-slate-800 pt-4">
            <p className="font-mono text-xs text-cyan-400 tabular-nums">01</p>
            <h3 className="text-sm font-semibold text-white">
              Tambah Nilai Dompet (Top-Up)
            </h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Masukkan kredit ke dalam dompet platform menggunakan DuitNow QR. Anda hanya
              bayar untuk jumlah minit yang anda gunakan sahaja (Pay-As-You-Go).
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-800 pt-4">
            <p className="font-mono text-xs text-cyan-400 tabular-nums">02</p>
            <h3 className="text-sm font-semibold text-white">
              Pilih Perkakasan &amp; Mula Sesi
            </h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Pilih spesifikasi CPU/GPU yang sesuai dengan kerja anda (rendering, edit video,
              atau AI) dan klik &ldquo;Mula Guna Sekarang&rdquo;. Penjual akan menghantar ID
              &amp; Kata Laluan akses dalam ruang sesi.
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-800 pt-4">
            <p className="font-mono text-xs text-cyan-400 tabular-nums">03</p>
            <h3 className="text-sm font-semibold text-white">
              Sambung &amp; Siapkan Kerja
            </h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Sambung menggunakan perisian sumber terbuka percuma seperti{' '}
              <strong className="text-slate-200">Sunshine + Moonlight</strong>,{' '}
              <strong className="text-slate-200">RustDesk</strong>, atau{' '}
              <strong className="text-slate-200">SSH / JupyterLab</strong> untuk tugas AI
              dan coding. Klik &ldquo;Tamat Sesi&rdquo; apabila selesai (atau Auto-Cutoff
              akan menghentikan bil secara automatik apabila had dicapai).
            </p>
          </div>
        </div>
      </section>

      {/* Filter Toolbar & Marketplace Grid */}
      <section id="marketplace-list" className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#111827] p-1"
            role="tablist"
            aria-label="Penapis kategori kegunaan perkakasan"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = selectedCategory === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(opt.id)}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                    active
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari CPU, GPU atau hos..."
              className="min-h-[42px] w-full rounded-lg border border-slate-800 bg-[#111827] py-2 pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-96 animate-pulse rounded-xl border border-slate-800 bg-[#111827]"
              />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#111827] px-6 py-14 text-center">
            <AlertTriangle className="mb-3 h-8 w-8 text-amber-400" />
            <p className="text-sm font-medium text-white">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
            >
              Cuba Semula
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#111827]/60 px-6 py-16 text-center">
            <ServerOff className="mb-3 h-9 w-9 text-slate-500" />
            {listings.length === 0 ? (
              <p className="max-w-md text-sm font-medium leading-relaxed text-slate-200">
                Tiada jualan tersedia buat masa sekarang. Anda mungkin perlu menunggu
                perkakasan tersedia untuk dijual.
              </p>
            ) : (
              <>
                <h3 className="text-base font-semibold text-white">
                  Tiada perkakasan tersedia ditemui
                </h3>
                <p className="mt-1 max-w-md text-sm text-slate-400">
                  Cuba tukar penapis Tier atau kata kunci carian, atau semak semula selepas
                  penjual mengaktifkan nod baharu.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map(({ item, tierInfo }) => {
              const imgSrc = item.imageUrl || HERO_IMAGE;
              const isOwn = profile?.id === item.hostId;
              const primaryCategory = tierInfo.categories[0];
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-800/90 bg-[#111827] transition-colors hover:border-slate-600"
                >
                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                      {!brokenImages[`${item.id}-${imgSrc}`] ? (
                        <img
                          src={imgSrc}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [`${item.id}-${imgSrc}`]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-slate-900">
                          <Cpu className="h-10 w-10 text-slate-600" />
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#111827] to-transparent" />
                    </div>

                    <div className="space-y-4 p-5 pt-2">
                      {/* Zero-pill quiet metadata line with auto-tier categories */}
                      <div className="space-y-1">
                        <p className="text-xs text-slate-400">
                          <span className="text-cyan-400">
                            {tierInfo.categories.map((c) => USE_CASE_LABEL[c]).join(' · ')}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-emerald-400">Tersedia</span>
                        </p>
                        <h3 className="line-clamp-1 text-lg font-semibold text-white">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {TIER_LABELS[item.tier]} · Hos: {item.hostName || 'Hos'} ·{' '}
                          {USE_CASE_DESC[primaryCategory]}
                        </p>
                      </div>

                      {/* Clean tabular spec rows with hairline dividers */}
                      <dl className="divide-y divide-slate-800/80 border-y border-slate-800/80 text-sm">
                        <div className="flex items-center justify-between gap-3 py-2">
                          <dt className="text-slate-400">CPU</dt>
                          <dd className="truncate font-medium text-slate-100">{item.cpu}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2">
                          <dt className="text-slate-400">GPU</dt>
                          <dd className="truncate font-medium text-slate-100">{item.gpu}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2">
                          <dt className="text-slate-400">RAM</dt>
                          <dd className="truncate text-slate-200">{item.ram}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2">
                          <dt className="text-slate-400">Internet</dt>
                          <dd className="truncate text-slate-200">{item.internetSpeed}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2">
                          <dt className="text-slate-400">Had sesi</dt>
                          <dd className="font-mono text-slate-200 tabular-nums">
                            {item.maxSessionHours} jam maks
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 px-5 pt-1 pb-5">
                    <div>
                      <p className="text-xs text-slate-400">Kadar sejam</p>
                      <p className="font-mono text-xl font-bold text-white tabular-nums">
                        {formatRM(item.hourlyRate)}
                        <span className="text-xs font-normal text-slate-400">/jam</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === item.id || isOwn}
                      onClick={() => handleRent(item)}
                      className="min-h-[42px] shrink-0 whitespace-nowrap rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-400"
                    >
                      {isOwn
                        ? 'PC Milik Anda'
                        : busyId === item.id
                          ? 'Memproses...'
                          : 'Mula Guna Sekarang'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Insufficient Balance Modal */}
      {insufficientModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="insufficient-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#111827] p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5 text-amber-400">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <h2 id="insufficient-title" className="text-lg font-semibold text-white">
                  Baki Dompet Tidak Mencukupi
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInsufficientModal(null)}
                className="text-slate-400 hover:text-white"
                aria-label="Tutup dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Untuk memulakan sesi fleksibel bagi{' '}
              <strong className="text-white">{insufficientModal.listing.title}</strong>,
              anda memerlukan baki minimum bersamaan 1 jam sewaan.
            </p>

            <dl className="mt-4 space-y-2 border-y border-slate-800 py-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-400">Baki minimum diperlukan</dt>
                <dd className="font-mono font-semibold text-cyan-300 tabular-nums">
                  {formatRM(insufficientModal.required)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Baki semasa anda</dt>
                <dd className="font-mono font-semibold text-rose-400 tabular-nums">
                  {formatRM(insufficientModal.current)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setInsufficientModal(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setInsufficientModal(null);
                  onGoWallet();
                }}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Tambah Nilai Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
