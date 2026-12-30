# KiraKuasa — Pasaran Sewa Kuasa PC & GPU Jarak Jauh ($0 Stack)

Platform *peer-to-peer marketplace* untuk penyewaan kuasa pemprosesan PC dan laptop secara jarak jauh dengan sistem **Dompet Kredit Prabayar (DuitNow QR)**, sesi fleksibel **Pay-As-You-Go**, **Auto-Tiering** pelbagai kategori (`AI`, `Workstation`, `Gaming`, `Awan`), dan perlindungan **Auto-Cutoff**.

Semua kebergantungan pihak ketiga dipilih daripada pelan **$0 (percuma / sumber terbuka)** supaya margin komisen platform kekal tinggi. Kerana pelan $0 memerlukan pemasangan/konfigurasi kendiri, ikut senarai tugasan di bawah.

---

## Senarai Tugasan Setup Kendiri ($0 Dependencies)

### 1. Pangkalan Data — Supabase PostgreSQL (Pelan Percuma $0)
- [ ] Cipta projek percuma di Supabase.
- [ ] Jalankan skrip SQL di `supabase/schema.sql` melalui *SQL Editor*.
- [ ] Salin rentetan sambungan PostgreSQL (`DATABASE_URL`) ke pemboleh ubah persekitaran pelayan (`.env` / Settings → Secrets).

### 2. Pengesahan Pengguna — Firebase Authentication (Spark Plan $0)
- [ ] Cipta projek Firebase dan aktifkan kaedah log masuk **Google Sign-In**.
- [ ] Tambah domain aplikasi anda (contoh: domain Render / AI Studio) ke dalam **Authorized domains**.
- [ ] Tetapkan `FIREBASE_PROJECT_ID` (pelayan) serta `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, dan `VITE_FIREBASE_APP_ID`.

### 3. Kunci Rahsia & Pentadbir Pelayan ($0)
- [ ] Tetapkan `ADMIN_EMAIL` kepada emel Google pentadbir utama.
- [ ] Tetapkan `MEDIA_SIGNING_SECRET` (rentetan rawak panjang yang **kekal**) supaya pautan imej bertandatangan dan token ejen HMAC tidak berubah apabila pelayan dimulakan semula.

### 4. Sambungan Remote Desktop ($0 Sumber Terbuka)
- **Gaming & Workstation (4K 120fps, latensi rendah):**
  - [ ] Pasang **Sunshine** pada PC hos dan arahkan penyewa memasang **Moonlight** (elak caj komersial Parsec Teams).
- **Alternatif Mudah (RustDesk OSS Self-Hosted — AGPL-3.0):**
  - [ ] Sewa/guna VPS awan percuma (cth: Oracle Cloud Always Free) dengan Docker.
  - [ ] Muat turun `rustdesk-docker-compose.yml` dari **Papan Pemuka Penjual** dan jalankan `docker compose up -d`.
  - [ ] Buka port firewall RustDesk yang diperlukan (`21115–21119` TCP & `21116` UDP) pada VPS tersebut.
  - [ ] Salin **public key** (`./data/id_ed25519.pub` — *jangan sekali-kali dedahkan fail kunci peribadi* `id_ed25519`) dan tetapkan pemboleh ubah `RUSTDESK_SERVER_HOST` serta `RUSTDESK_PUBLIC_KEY` pada pelayan KiraKuasa supaya penjual & penyewa boleh menyalinnya terus dari aplikasi.

### 5. Akses AI & Coding + Pengasingan (Docker $0)
- [ ] Pasang **Docker Engine** (Linux) atau **Docker Desktop dengan WSL2** (Windows) pada PC hos.
- [ ] Muat turun `ai-sandbox-compose.yml` dari **Papan Pemuka Penjual**, tukar nilai `JUPYTER_TOKEN` kepada token sementara yang rawak, dan jalankan `docker compose -f ai-sandbox-compose.yml up -d`.

### 6. Rangkaian Selamat Tanpa Port Forwarding ($0)
- **Pilihan A — Tailscale (Percuma sehingga 100 peranti):**
  - [ ] Daftar akaun percuma Tailscale dan pasang pada PC hos.
  - [ ] Jalankan `tailscale up` untuk menyambung melalui mesh VPN disulitkan tanpa mendedahkan IP rumah.
- **Pilihan B — Cloudflare Tunnel (Percuma tanpa had):**
  - [ ] Daftar akaun percuma Cloudflare / pasang `cloudflared`.
  - [ ] Dedahkan servis JupyterLab atau SSH tempatan secara selamat (cth: `cloudflared tunnel --url http://127.0.0.1:8888`) dan tampal URL `https://...` tersebut dalam bilik sesi.

### 7. Ejen Imbasan & Daemon Auto-Cutoff PC Hos (Python $0)
- [ ] Pasang Python 3 (dan opsyenal `pip install psutil`) pada PC hos.
- [ ] Muat turun `kiraKuasa_agent.py` dari **Papan Pemuka Penjual**.
- [ ] Jalankan `python kiraKuasa_agent.py` untuk menjana JSON spesifikasi & label Auto-Tier automatik bagi borang pendaftaran.
- [ ] Untuk perkakasan yang sudah diluluskan, salin arahan `--watch` daripada butang **Ejen** dalam Papan Pemuka Penjual (tambah `--rotate-rustdesk-password` untuk cuba tukar kata laluan RustDesk automatik, dan `--docker-container kirakuasa-sandbox` untuk hentikan kontena Docker ketika `CUTOFF`).

### 8. Pembayaran ($0 Yuran Gateway)
- [ ] Gantikan gambar kod QR di `public/duitnow-qr.jpg` dengan kod DuitNow QR akaun anda sendiri.
- [ ] Semak resit dan luluskan tambah nilai/pengeluaran melalui **Panel Admin**.

### 9. Hosting Web & API ($0)
- [ ] Deploy menggunakan **AI Studio Publish** atau **Render Free Web Service** (build: `npm run build`, start: `NODE_ENV=production npm start` / `tsx server.ts`).

---

## Cara Jalankan Secara Tempatan (Local)

1. Pasang kebergantungan:
   ```bash
   npm install
   ```
2. Salin `.env.example` kepada `.env` dan isi nilai pemboleh ubah yang diperlukan.
3. Jalankan pelayan pembangunan (port `3000`):
   ```bash
   npm run dev
   ```

## Cara Segerakkan (Update) dengan GitHub dalam AI Studio

1. Buka panel **GitHub** melalui butang tindakan GitHub di ruang sembang (atau menu tetapan GitHub dalam bar alat AI Studio).
2. Sambungkan repositori GitHub anda dan pilih cawangan (*branch*) yang berkaitan.
3. Gunakan pilihan **Push / Sync** untuk menghantar perubahan dari AI Studio ke GitHub, atau tarik (*pull*/import) kemas kini baharu dari repositori GitHub ke dalam ruang kerja ini.
