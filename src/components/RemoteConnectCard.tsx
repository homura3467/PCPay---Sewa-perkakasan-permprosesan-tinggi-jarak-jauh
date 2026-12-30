import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Eye, EyeOff, Terminal } from 'lucide-react';
import { isSafeHttpUrl } from '../lib/tiering.ts';

interface RemoteConnectCardProps {
  software: string | null;
  remoteId: string;
  remotePassword: string;
  rawCredentials: string;
}

export function parseRemoteCredentials(raw: string | null): {
  remoteId: string;
  remotePassword: string;
} {
  const safe = (raw ?? '').trim();
  if (!safe) return { remoteId: '', remotePassword: '' };

  // Match structured format: "ID: 123 456 789 | Pass: rahsia"
  const structured = safe.match(/ID:\s*([^|\n]+?)\s*\|\s*(?:Pass|Kata Laluan|Password):\s*(.+)$/i);
  if (structured) {
    return {
      remoteId: structured[1].trim(),
      remotePassword: structured[2].trim(),
    };
  }

  // Match looser formats like "RustDesk 481 920 314 / Pass: Kuasa2026"
  const loosePass = safe.match(/(?:pass|password|kata laluan|pw)\s*[:=]\s*(\S+)/i);
  const digitsMatch = safe.match(/\b(\d{3}\s?\d{3}\s?\d{3,4})\b/);
  if (loosePass || digitsMatch) {
    return {
      remoteId: digitsMatch ? digitsMatch[1].trim() : safe.split('/')[0].trim(),
      remotePassword: loosePass ? loosePass[1].trim() : '',
    };
  }

  return { remoteId: safe, remotePassword: '' };
}

export function RemoteConnectCard({
  software,
  remoteId,
  remotePassword,
  rawCredentials,
}: RemoteConnectCardProps) {
  const [copiedKey, setCopiedKey] = useState<'id' | 'pass' | 'raw' | 'host' | 'pub' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rustdeskCfg, setRustdeskCfg] = useState<{ host: string; key: string }>({
    host: '',
    key: '',
  });

  const labelSoftware = software || 'RustDesk';
  const lowerSw = labelSoftware.toLowerCase();
  const isRustDesk = lowerSw.includes('rustdesk');

  useEffect(() => {
    if (!isRustDesk) return;
    let active = true;
    fetch('/api/config/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { rustdeskServerHost?: string; rustdeskPublicKey?: string } | null) => {
        if (!active || !data) return;
        setRustdeskCfg({
          host: (data.rustdeskServerHost ?? '').trim(),
          key: (data.rustdeskPublicKey ?? '').trim(),
        });
      })
      .catch(() => {
        // Optional config; silently ignore when unavailable
      });
    return () => {
      active = false;
    };
  }, [isRustDesk]);
  const isParsec = lowerSw.includes('parsec');
  const isMoonlight = lowerSw.includes('moonlight') || lowerSw.includes('sunshine');
  const isSshJupyter = lowerSw.includes('ssh') || lowerSw.includes('jupyter');

  const cleanId = remoteId.replace(/[^a-zA-Z0-9._-]/g, '');
  const rustDeskDeepLink = isRustDesk && cleanId ? `rustdesk://${cleanId}` : null;
  const safeRemoteWebUrl =
    isSshJupyter && isSafeHttpUrl(remoteId) ? remoteId.trim() : null;

  const downloadInfo = isParsec
    ? {
        name: 'Parsec',
        url: 'https://parsec.app/downloads',
        note: 'Muat turun perisian Parsec (had percuma untuk kegunaan bukan komersial).',
      }
    : isMoonlight
      ? {
          name: 'Moonlight',
          url: 'https://moonlight-stream.org/',
          note: 'Sumber terbuka percuma ($0) untuk penstriman 4K 120fps latensi rendah dari Sunshine host.',
        }
      : isSshJupyter
        ? {
            name: 'Tailscale',
            url: 'https://tailscale.com/download',
            note: 'Untuk akses AI & Coding melalui terminal SSH atau pelayar JupyterLab (Cloudflare Tunnel / Tailscale).',
          }
        : {
            name: 'RustDesk',
            url: 'https://github.com/rustdesk/rustdesk/releases',
            note: 'Muat turun perisian sumber terbuka percuma RustDesk (mudah alih, tanpa perlu pasang).',
          };

  const copyText = async (value: string, key: 'id' | 'pass' | 'raw' | 'host' | 'pub') => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      // Fallback safely ignored if clipboard API restricted
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/70 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs text-emerald-400">Sedia disambung · {labelSoftware}</p>
          <h3 className="mt-0.5 text-base font-semibold text-white">
            Sambungan Jarak Jauh ({labelSoftware})
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Ikut 3 langkah di bawah untuk terus mengawal komputer penjual.
          </p>
        </div>
        <Terminal className="h-5 w-5 shrink-0 text-slate-500" />
      </div>

      {/* Langkah 1: Muat turun perisian */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#111827] p-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Langkah 1 — Jika belum pasang
          </p>
          <p className="mt-0.5 text-sm text-slate-300">{downloadInfo.note}</p>
        </div>
        <a
          href={downloadInfo.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-slate-500 hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          Muat Turun {downloadInfo.name}
          <ExternalLink className="h-3 w-3 text-slate-400" />
        </a>
      </div>

      {/* Langkah 2: Salin ID & Kata Laluan */}
      <div className="space-y-3 rounded-lg border border-slate-800/80 bg-[#111827] p-4">
        <p className="text-xs font-medium text-cyan-400">
          Langkah 2 — Salin maklumat akses
        </p>

        {remotePassword ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400">ID PC</p>
                <p className="truncate font-mono text-sm font-semibold text-white tabular-nums">
                  {remoteId || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyText(cleanId || remoteId, 'id')}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:bg-slate-800"
              >
                {copiedKey === 'id' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Disalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Salin
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400">Kata laluan sementara</p>
                <p className="truncate font-mono text-sm font-semibold text-white">
                  {showPassword ? remotePassword : '••••••••'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="rounded-md border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                  aria-label={showPassword ? 'Sembunyi kata laluan' : 'Papar kata laluan'}
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => copyText(remotePassword, 'pass')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:bg-slate-800"
                >
                  {copiedKey === 'pass' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Disalin
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Salin
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5">
            <p className="break-all font-mono text-sm font-medium text-white">
              {rawCredentials || '-'}
            </p>
            {rawCredentials && (
              <button
                type="button"
                onClick={() => copyText(rawCredentials, 'raw')}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:bg-slate-800"
              >
                {copiedKey === 'raw' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Disalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Salin Akses
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Konfigurasi pelayan RustDesk self-hosted jika ditetapkan oleh Admin */}
      {isRustDesk && (rustdeskCfg.host || rustdeskCfg.key) && (
        <div className="space-y-2 rounded-lg border border-slate-800/80 bg-[#111827] p-4">
          <p className="text-xs font-medium text-emerald-400">
            Pelayan RustDesk Self-Hosted ($0)
          </p>
          <p className="text-xs text-slate-400">
            Tetapkan nilai berikut di Settings → Network → ID/Relay Server dalam RustDesk.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {rustdeskCfg.host && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500">ID Server</p>
                  <p className="truncate font-mono text-xs text-slate-100">
                    {rustdeskCfg.host}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(rustdeskCfg.host, 'host')}
                  className="shrink-0 rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                >
                  {copiedKey === 'host' ? 'Disalin' : 'Salin'}
                </button>
              </div>
            )}
            {rustdeskCfg.key && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500">Public Key</p>
                  <p className="truncate font-mono text-xs text-slate-100">
                    {rustdeskCfg.key}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(rustdeskCfg.key, 'pub')}
                  className="shrink-0 rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                >
                  {copiedKey === 'pub' ? 'Disalin' : 'Salin'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Langkah 3: Lancar terus (deep link RustDesk / pautan JupyterLab selamat) */}
      {rustDeskDeepLink ? (
        <div className="space-y-2 pt-1">
          <a
            href={rustDeskDeepLink}
            onClick={() => {
              if (remotePassword) copyText(remotePassword, 'pass');
            }}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            Lancar &amp; Sambung RustDesk (Auto-Salin Kata Laluan)
          </a>
          <p className="text-center text-xs text-slate-400">
            Pelayar akan membuka aplikasi RustDesk secara automatik. Tekan Ctrl+V apabila
            diminta kata laluan.
          </p>
        </div>
      ) : safeRemoteWebUrl ? (
        <div className="space-y-2 pt-1">
          <a
            href={safeRemoteWebUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            Buka Sesi JupyterLab / Web Tunnel
            <ExternalLink className="h-4 w-4" />
          </a>
          <p className="text-center text-xs text-slate-400">
            Akses terus melalui pelayar menggunakan pautan selamat Cloudflare Tunnel / HTTPS.
          </p>
        </div>
      ) : (
        <p className="pt-1 text-xs text-slate-400">
          Langkah 3 — Buka aplikasi <strong className="text-slate-200">{labelSoftware}</strong>{' '}
          (atau terminal SSH) di peranti anda dan tampal maklumat akses di atas untuk
          memulakan sambungan.
        </p>
      )}
    </div>
  );
}
