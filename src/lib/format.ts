import type { ListingStatus, SessionStatus, TierType, TransactionStatus, TransactionType } from '../types.ts';

export function formatRM(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `RM${safe.toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('ms-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export const TIER_LABELS: Record<TierType, string> = {
  tier_1: 'Tier 1: Asas',
  tier_2: 'Tier 2: Pertengahan',
  tier_3: 'Tier 3: Berkuasa Tinggi',
};

export const TIER_DESC: Record<TierType, string> = {
  tier_1: 'Pembangunan, Docker, tugas harian',
  tier_2: 'Rendering 4K, Blender, gaming',
  tier_3: 'Latihan AI, simulasi berat, 3D',
};

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  pending: 'Menunggu Semakan',
  approved: 'Diluluskan',
  rejected: 'Ditolak',
};

export const TX_TYPE_LABEL: Record<TransactionType, string> = {
  topup: 'Tambah Nilai',
  session_charge: 'Caj Sesi',
  host_earning: 'Pendapatan Hos (88%)',
  payout: 'Pengeluaran Bank',
};

export const TX_STATUS_LABEL: Record<TransactionStatus, string> = {
  pending: 'Menunggu Pengesahan',
  approved: 'Diluluskan',
  rejected: 'Ditolak',
  completed: 'Selesai',
};

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  waiting_host: 'Menunggu Hos',
  active: 'Sesi Aktif',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

export async function fileToCompressedDataUrl(file: File, maxDim = 1400): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Hanya fail PNG, JPEG atau WebP dibenarkan.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Saiz fail terlalu besar (had asal 10MB).');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca fail gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Fail bukan imej yang sah.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
