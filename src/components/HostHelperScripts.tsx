import { Download, ShieldOff } from 'lucide-react';

export function HostHelperScripts() {
  const downloadScript = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadSpecScript = () => {
    const batContent = `@echo off
title Semakan Spesifikasi Perkakasan
echo Membuka Task Manager & Maklumat Sistem untuk tangkap layar bukti...
start taskmgr
start msinfo32
exit`;
    downloadScript('1_Semak_Spek_PC.bat', batContent);
  };

  const handleDownloadKillScript = () => {
    const batContent = `@echo off
title Penamatan Sesi Sewaan
echo Menutup sambungan RustDesk & Parsec secara paksa...
taskkill /F /IM rustdesk.exe /T >nul 2>&1
taskkill /F /IM parsecd.exe /T >nul 2>&1
echo Sambungan berjaya diputuskan! Penyewa tidak lagi mempunyai akses.
pause`;
    downloadScript('2_Tamat_Sesi_Tutup_Akses.bat', batContent);
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-800 bg-[#111827] p-6">
      <div>
        <h3 className="text-base font-semibold text-white">
          Alat Bantuan Pantas Penjual (1-Klik Windows)
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Muat turun fail skrip bantuan ke desktop anda untuk membuka bukti spesifikasi
          atau memutuskan akses jarak jauh tanpa perlu mencari tetapan secara manual.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <button
          type="button"
          onClick={handleDownloadSpecScript}
          className="group flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4 text-left transition-colors hover:border-cyan-500/50"
        >
          <Download className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
          <div>
            <p className="text-sm font-medium text-cyan-300 group-hover:text-cyan-200">
              Muat Turun: Semak Spek PC (.bat)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Klik sekali untuk terus membuka Task Manager dan paparan maklumat CPU, GPU
              serta RAM anda.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={handleDownloadKillScript}
          className="group flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4 text-left transition-colors hover:border-rose-500/50"
        >
          <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>
            <p className="text-sm font-medium text-rose-300 group-hover:text-rose-200">
              Muat Turun: Tutup Akses Segera (.bat)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Klik sekali selepas sesi tamat untuk menutup RustDesk dan Parsec serta
              memutuskan sambungan penyewa serta-merta.
            </p>
          </div>
        </button>
      </div>
    </div>
  );
}
