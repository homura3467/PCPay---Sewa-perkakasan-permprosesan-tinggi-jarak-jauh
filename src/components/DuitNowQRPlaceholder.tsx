interface DuitNowQRPlaceholderProps {
  amount: number;
}

export function DuitNowQRPlaceholder({ amount }: DuitNowQRPlaceholderProps) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-700/80 bg-white p-5 text-slate-900">
      <div className="mb-3 flex w-full items-center justify-between border-b border-slate-200 pb-2">
        <span className="text-sm font-bold tracking-tight text-[#ED006C]">DuitNow QR</span>
        <span className="text-xs font-medium text-slate-500">Imbas &amp; Bayar</span>
      </div>

      {/* Paparan Gambar Kod QR DuitNow Sebenar */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
        <img
          src="/duitnow-qr.jpg"
          alt="Kod QR DuitNow Rasmi"
          className="h-48 w-48 object-contain"
        />
      </div>

      {/* Butang Muat Turun Pantas untuk Pengguna Telefon Pintar */}
      <a
        href="/duitnow-qr.jpg"
        download="DuitNow_QR_Bayaran.jpg"
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-95"
      >
        <svg
          xmlns="http://w3.org"
          className="h-3.5 w-3.5 text-[#ED006C]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
          />
        </svg>
        Simpan Gambar QR (Untuk Telefon)
      </a>

      <div className="mt-3 w-full border-t border-slate-200 pt-2.5 text-center">
        <p className="text-xs font-semibold text-slate-700">
          HOMURA KING (AZFAR)
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Sila masukkan jumlah tepat semasa membuat pindahan:
        </p>
        <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
          RM{amount.toFixed(2)}
        </p>
      </div>
    </div>
  );
}
