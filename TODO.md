# Tugasan Belum Selesai (TODO)

Berikut ialah tugasan yang masih belum dilaksanakan (semua tugasan yang telah siap telah dibuang):

## Infrastruktur Luaran & Deployment ($0)
- [ ] Pasang & jalankan pelayan RustDesk self-hosted (`hbbs` & `hbbr`) di VPS/pelayan awan percuma menggunakan templat `rustdesk-docker-compose.yml`, kemudian paparkan alamat pelayan & public key kepada penjual/penyewa.
- [ ] Sediakan integrasi/panduan konfigurasi akaun **Tailscale** atau **Cloudflare Tunnel** pada PC hos untuk akses `SSH / JupyterLab` secara selamat tanpa port forwarding.

## Penambahbaikan Lanjutan (Pilihan)
- [ ] Simpan laporan pengimbasan perkakasan (`kiraKuasa_agent.py`) dan skor benchmark terus ke pangkalan data sebagai bukti sahih tambahan bagi mengurangkan semakan manual screenshot Task Manager.
- [ ] Tambah integrasi CLI terus dalam `kiraKuasa_agent.py` untuk menukar kata laluan sesi RustDesk/Sunshine secara automatik apabila menerima isyarat `CUTOFF` (kini ejen menutup proses & memaparkan cadangan kata laluan baharu).
- [ ] Tetapkan `MEDIA_SIGNING_SECRET` kekal dalam persekitaran produksi supaya token ejen HMAC tidak berubah apabila pelayan dimulakan semula.