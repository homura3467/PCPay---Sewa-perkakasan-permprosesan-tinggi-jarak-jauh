import { Cpu, Download, Server, ShieldOff } from 'lucide-react';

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
title Penamatan Sesi Sewaan (Auto-Cutoff)
echo Menutup sambungan RustDesk, Sunshine & Parsec secara paksa...
taskkill /F /IM rustdesk.exe /T >nul 2>&1
taskkill /F /IM sunshine.exe /T >nul 2>&1
taskkill /F /IM parsecd.exe /T >nul 2>&1
echo Sambungan berjaya diputuskan!
echo Peringatan: Tukar kata laluan sementara atau hentikan kontena Docker penyewa.
pause`;
    downloadScript('2_Tamat_Sesi_Tutup_Akses.bat', batContent);
  };

  const handleDownloadPythonScanner = () => {
    const pyContent = `#!/usr/bin/env python3
"""
KiraKuasa Hardware Scanner & Auto-Cutoff Daemon Agent ($0)

Mod 1 — Imbas perkakasan & jana JSON (lalai):
    python kiraKuasa_agent.py

Mod 2 — Daemon pemantauan Auto-Cutoff berterusan:
    python kiraKuasa_agent.py --watch --url https://DOMAIN_ANDA --listing ID --token TOKEN
    (Pilihan: --docker-container kirakuasa-sandbox --interval 15)
"""
import argparse
import json
import os
import platform
import subprocess
import sys
import time
import urllib.error
import urllib.request


def get_cpu_info():
    name = platform.processor() or platform.machine() or "CPU Standard"
    cores = os.cpu_count() or 2
    try:
        import psutil
        phys = psutil.cpu_count(logical=False)
        if phys:
            cores = phys
    except Exception:
        pass
    return f"{name} ({cores}C)", cores


def get_ram_gb():
    try:
        import psutil
        return round(psutil.virtual_memory().total / (1024 ** 3))
    except Exception:
        return 0


def get_gpu_info():
    try:
        out = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=5,
        ).strip()
        if out:
            first_line = out.splitlines()[0]
            name, vram_mb = [part.strip() for part in first_line.split(",", 1)]
            vram_gb = max(1, round(float(vram_mb) / 1024))
            return f"{name} {vram_gb}GB", vram_gb
    except Exception:
        pass
    return "GPU Bersepadu / Tiada NVIDIA", 0


def auto_tier(gpu_vram, cpu_cores, ram_gb):
    if gpu_vram >= 16:
        return ["AI", "Workstation", "Gaming", "Awan"], "tier_3"
    if gpu_vram >= 8 and cpu_cores >= 6:
        return ["Gaming", "Workstation", "Awan"], "tier_2"
    if cpu_cores >= 8 and ram_gb >= 32:
        return ["Workstation", "Awan"], "tier_2"
    return ["Awan"], "tier_1"


def scan_hardware():
    cpu_text, cpu_cores = get_cpu_info()
    ram_gb = get_ram_gb()
    gpu_text, gpu_vram = get_gpu_info()
    categories, tier = auto_tier(gpu_vram, cpu_cores, ram_gb)
    return {
        "cpu": cpu_text,
        "cpuCores": cpu_cores,
        "gpu": gpu_text,
        "gpuVramGb": gpu_vram,
        "ram": f"{ram_gb}GB RAM" if ram_gb else "Tidak dikesan",
        "ramGb": ram_gb,
        "recommendedTier": tier,
        "categories": categories,
    }


def terminate_remote_apps(docker_container=None):
    system = platform.system().lower()
    if system == "windows":
        for proc in ("rustdesk.exe", "sunshine.exe", "parsecd.exe"):
            subprocess.run(
                ["taskkill", "/F", "/IM", proc, "/T"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    else:
        for proc in ("rustdesk", "sunshine", "parsecd"):
            subprocess.run(
                ["pkill", "-9", "-f", proc],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

    if docker_container:
        subprocess.run(
            ["docker", "stop", docker_container],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )


def watch_listing(base_url, listing_id, token, interval=15, docker_container=None):
    endpoint = f"{base_url.rstrip('/')}/api/agent/listings/{listing_id}/status"
    was_active = False
    print(f"[KiraKuasa Agent] Memantau listing #{listing_id} setiap {interval}s...")
    while True:
        try:
            req = urllib.request.Request(
                endpoint,
                headers={"X-Agent-Token": token},
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))

            command = data.get("command")
            active = bool(data.get("active"))
            remaining = data.get("secondsRemaining", 0)

            if active and command == "KEEP_ALIVE":
                was_active = True
                print(f"[AKTIF] Sesi #{data.get('sessionId')} · Baki: {remaining}s")
            elif command == "CUTOFF" and was_active:
                was_active = False
                new_pw = data.get("suggestedNewPassword")
                print("[AUTO-CUTOFF] Sesi tamat! Menutup aplikasi sambungan jauh...")
                terminate_remote_apps(docker_container)
                if new_pw:
                    print(f"[KESELAMATAN] Cadangan kata laluan sementara baharu: {new_pw}")
            else:
                print("[MENUNGGU] Tiada sesi aktif buat masa ini.")
        except urllib.error.HTTPError as exc:
            print(f"[RALAT HTTP {exc.code}] Semak URL atau token ejen.")
        except Exception as exc:
            print(f"[RALAT RANGKAIAN] {exc}")
        time.sleep(max(5, interval))


def main():
    parser = argparse.ArgumentParser(description="KiraKuasa Scanner & Auto-Cutoff Agent")
    parser.add_argument("--watch", action="store_true", help="Jalankan mod daemon Auto-Cutoff")
    parser.add_argument("--url", type=str, help="URL pelayan KiraKuasa")
    parser.add_argument("--listing", type=int, help="ID listing PC anda")
    parser.add_argument("--token", type=str, help="Token ejen HMAC dari Papan Pemuka Penjual")
    parser.add_argument("--interval", type=int, default=15, help="Sela semakan dalam saat")
    parser.add_argument("--docker-container", type=str, default=None, help="Nama kontena Docker untuk dihentikan")
    args = parser.parse_args()

    if args.watch:
        if not args.url or not args.listing or not args.token:
            print("Penggunaan: --watch --url URL --listing ID --token TOKEN", file=sys.stderr)
            sys.exit(1)
        watch_listing(args.url, args.listing, args.token, args.interval, args.docker_container)
    else:
        print(json.dumps(scan_hardware(), indent=2))


if __name__ == "__main__":
    main()
`;
    downloadScript('kiraKuasa_agent.py', pyContent);
  };

  const handleDownloadRustDeskCompose = () => {
    const yml = `# Pelayan RustDesk Self-Hosted Percuma (hbbs + hbbr) — AGPL-3.0 ($0)
# Jalankan di VPS / pelayan awan percuma: docker compose up -d
services:
  hbbs:
    container_name: rustdesk-hbbs
    image: rustdesk/rustdesk-server:latest
    command: hbbs -k _
    volumes:
      - ./data:/root
    network_mode: host
    restart: unless-stopped

  hbbr:
    container_name: rustdesk-hbbr
    image: rustdesk/rustdesk-server:latest
    command: hbbr -k _
    volumes:
      - ./data:/root
    network_mode: host
    restart: unless-stopped
`;
    downloadScript('rustdesk-docker-compose.yml', yml);
  };

  const handleDownloadAiSandboxCompose = () => {
    const yml = `# Sandbox Docker AI & Coding (JupyterLab terasing daripada fail peribadi hos)
# Jalankan: docker compose -f ai-sandbox-compose.yml up -d
# Dedahkan menggunakan Tailscale atau Cloudflare Tunnel (tanpa port forwarding)
services:
  jupyter:
    container_name: kirakuasa-sandbox
    image: quay.io/jupyter/minimal-notebook:latest
    ports:
      - "127.0.0.1:8888:8888"
    environment:
      - JUPYTER_TOKEN=TUKAR_TOKEN_RAHSIA_SEMENTARA
    volumes:
      - ./workspace:/home/jovyan/work
    restart: "no"
`;
    downloadScript('ai-sandbox-compose.yml', yml);
  };

  return (
    <div className="space-y-5 rounded-xl border border-slate-800 bg-[#111827] p-6">
      <div>
        <h3 className="text-base font-semibold text-white">
          Alat Bantuan Pantas Penjual &amp; Templat $0
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Muat turun ejen pengimbas &amp; daemon Auto-Cutoff Python, templat Docker untuk
          pelayan RustDesk self-hosted (`hbbs`/`hbbr`), serta sandbox JupyterLab yang
          terasing daripada fail peribadi anda.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={handleDownloadPythonScanner}
          className="group flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4 text-left transition-colors hover:border-emerald-500/50"
        >
          <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <div>
            <p className="text-sm font-medium text-emerald-300 group-hover:text-emerald-200">
              Ejen Python + Daemon (.py)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Imbas spek ke JSON atau jalankan mod <code>--watch</code> untuk Auto-Cutoff
              &amp; cadangan kata laluan baharu automatik.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={handleDownloadRustDeskCompose}
          className="group flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4 text-left transition-colors hover:border-cyan-500/50"
        >
          <Server className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
          <div>
            <p className="text-sm font-medium text-cyan-300 group-hover:text-cyan-200">
              RustDesk Self-Host (.yml)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Templat Docker Compose <code>hbbs</code> &amp; <code>hbbr</code> percuma
              ($0) untuk kegunaan komersial tanpa caj lesen.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={handleDownloadAiSandboxCompose}
          className="group flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4 text-left transition-colors hover:border-cyan-500/50"
        >
          <Download className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
          <div>
            <p className="text-sm font-medium text-cyan-300 group-hover:text-cyan-200">
              Sandbox JupyterLab (.yml)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Asingkan sesi AI &amp; coding dalam kontena Docker bersama akses Tailscale
              atau Cloudflare Tunnel.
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
              Tutup Akses Segera (.bat)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Tutup proses RustDesk, Sunshine &amp; Parsec secara paksa di Windows bila
              sesi tamat.
            </p>
          </div>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-slate-950/50 px-4 py-3 text-xs text-slate-400">
        <span>
          Perlukan tangkap layar Task Manager manual untuk semakan Admin?
        </span>
        <button
          type="button"
          onClick={handleDownloadSpecScript}
          className="font-medium text-cyan-400 hover:text-cyan-300 hover:underline"
        >
          Muat turun 1_Semak_Spek_PC.bat
        </button>
      </div>
    </div>
  );
}
