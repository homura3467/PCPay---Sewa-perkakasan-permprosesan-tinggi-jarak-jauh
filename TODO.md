# Tugasan Belum Selesai (TODO)

Semua tugasan yang telah dilaksanakan telah dibuang. Senarai penuh tugas setup kendiri $0 berada dalam `README.md`.

## Tugasan Lanjutan (Memerlukan Infrastruktur Luaran / Perubahan Skema DB)
- [ ] Pasang & jalankan pelayan RustDesk self-hosted (`hbbs` & `hbbr`) di VPS awan percuma menggunakan `rustdesk-docker-compose.yml`, kemudian isi `RUSTDESK_SERVER_HOST` dan `RUSTDESK_PUBLIC_KEY` dalam pemboleh ubah persekitaran pelayan.
- [ ] Tetapkan `MEDIA_SIGNING_SECRET` kekal dalam persekitaran produksi supaya token ejen HMAC tidak berubah apabila pelayan dimulakan semula.
- [ ] (Pilihan) Tambah lajur/jadual pangkalan data untuk menyimpan laporan telemetri & skor benchmark daripada `kiraKuasa_agent.py` sebagai bukti sahih tambahan selain tangkap layar Task Manager.