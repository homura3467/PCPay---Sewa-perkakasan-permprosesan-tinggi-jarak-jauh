#Semua tertera ini adalah perancangan masa hadapan

Sambungan Remote ($0)

• Untuk Gaming & Workstation (Paparan Skrin / Low-Latency):
	• Guna Sunshine (dipasang di PC host) + Moonlight (digunakan oleh penyewa). Kedua-duanya 100% percuma, sumber terbuka, dan menyokong streaming 4K 120fps dengan latency sangat rendah (setanding atau lebih laju daripada Parsec).
	• Sebagai alternatif paling ringkas untuk kerja biasa: Guna RustDesk Open Source dengan pelayan self-hosted percuma (hbbs & hbbr).
• Untuk AI & Awan (Terminal / Jupyter Notebook / Coding):
	• Penyewa tak perlukan paparan skrin penuh. Cukup beri akses SSH atau JupyterLab melalui web browser yang jauh lebih ringan dan percuma sepenuhnya.

2. Rangkaian & Keselamatan ($0)

Daripada guna port forwarding yang bahaya atau bayar static IP, guna perkhidmatan terowong (tunneling) percuma:
• Tailscale / ZeroTier: Pelan percuma membolehkan sehingga 100 peranti bersambung dalam rangkaian peribadi maya (mesh VPN) yang disulitkan (encrypted).
• Cloudflare Tunnel: Percuma tanpa had untuk dedahkan akses SSH atau JupyterLab penyewa ke internet secara selamat tanpa mendedahkan alamat IP sebenar rumah host.

3. Pengasingan Sistem & Pengesanan Spesifikasi ($0)

• Pengasingan (Sandbox): Guna Docker Engine (percuma di Linux, atau melalui WSL2 di Windows) untuk asingkan kerja penyewa daripada fail peribadi host.
• Pengesan Spesifikasi & Auto-Tiering: Guna skrip Python (psutil, GPUtil, py-cpuinfo) untuk imbas perkakasan dan melabel tier (Gaming, Workstation, AI, Awan) secara automatik.
• Auto-Cutoff (Putus Sambungan Automatik): Skrip ejen yang sama akan pantau masa sewaan daripada pangkalan data kau (contohnya Supabase / Firebase pelan percuma) dan terus matikan proses Sunshine/RustDesk/Docker sebaik sahaja masa tamat.

Ringkasan Seni Bina $0 (Zero-Cost Architecture)


Fungsi Sistem	Pilihan Berbayar (Elakkan)	Alternatif $0 (Sumber Terbuka / Percuma)
Remote Desktop (Gaming/GUI)	Parsec Teams ($30+/bln)	Sunshine + Moonlight atau RustDesk OSS
Akses AI & Coding	AWS / RunPod	Docker + SSH / JupyterLab
Keselamatan Rangkaian	Static IP / VPN Berbayar	Tailscale / Cloudflare Tunnel
Imbasan Spesifikasi & Auto-Tier	Semakan Manual	Skrip Ejen Python (psutil + nvidia-smi)
Hosting Web & Database	VPS Berbayar	Render + Supabase / Firebase (Pelan Percuma)

Ringkasan Seni Bina $0 (Zero-Cost Architecture)Eksport ke Helaian
Dengan seni bina $0 ini, margin komisen 10–15% yang kau rancang akan jadi untung bersih hampir 100% sebab kau tak perlu tanggung kos tetap bulanan setiap kali ada pengguna baru masuk.

Berikut ialah jawapan terus untuk kelima-lima soalan maklum balas yang kau dapat:

1. Boleh screenshot Task Manager ke?

Ya, sangat boleh — malah boleh dibuat secara automatik tanpa perlu host ambil gambar secara manual.
• Cara paling selamat: Daripada suruh host muat naik screenshot (yang senang disunting/tipu), bina satu skrip agent ringan (contohnya Python menggunakan pustaka psutil dan GPUtil atau nvidia-smi).
• Kelebihan: Skrip ni baca spesifikasi sebenar CPU, GPU, VRAM, dan RAM terus daripada sistem, kemudian papar terus dalam bentuk graf atau kad spesifikasi pada platform kau sebagai bukti sahih.

2. Boleh ke sewaan automatik diputuskan?

Ya, wajib ada supaya host tidak rugi masa dan elektrik jika penyewa terlebih masa.
• Mekanisme: Apabila tempoh sewaan tamat (contohnya jam 5:00 petang), pelayan (backend) akan menghantar arahan kepada skrip agent di PC host untuk:
	• Menutup proses aplikasi remote desktop (RustDesk/Parsec) secara paksa (taskkill atau kill -9).
	• Menukar kata laluan sesi (session password) secara rawak serta-merta supaya penyewa lama tak boleh masuk semula menggunakan ID yang sama.

3. Adakah RustDesk dan Parsec menuntut sebarang caj?

Untuk kegunaan komersial (seperti platform sewaan kau), kedua-duanya ada had pelan percuma dan akan mengenakan caj jika digunakan untuk perniagaan:

Perisian	Pelan Percuma	Caj Penggunaan Komersial / Perniagaan
RustDesk	Percuma sepenuhnya (sumber terbuka AGPL-3.0) jika kau self-host pelayan sendiri (hbbs/hbbr) tanpa ciri pengurusan berpusat.	RustDesk Server Pro: Bermula sekitar $11.88/bulan (dibayar tahunan) untuk konsol web, log audit, dan kawalan akses berpusat. (Nota: Lesen sumber terbuka melarang penyedia awan besar daripada memonopoli kod mereka tanpa berkongsi kod sumber).
Parsec	Percuma hanya untuk kegunaan peribadi (non-commercial).	Parsec for Teams: Bermula pada $30/pengguna/bulan (dibayar tahunan) atau $35/bulan (bulanan). Tambahan Guest Access untuk jemput penyewa luar berharga $25 bagi setiap jemputan (maksimum 5 hari).

3. Adakah RustDesk dan Parsec menuntut sebarang caj?Eksport ke Helaian
• Cadangan: Untuk permulaan (MVP), RustDesk (versi Self-Hosted sumber terbuka) jauh lebih menjimatkan kos berbanding Parsec yang mengenakan caj tinggi bagi setiap tetamu luar (Guest Access).

4. Ubah Tier Ikut Jenis Kegunaan (Gaming, Workstation, AI & Awan)

Ini langkah yang sangat bijak sebab setiap kumpulan pengguna perlukan spesifikasi berbeza:
• Gaming: Fokus pada GPU dengan clock speed tinggi dan latency rendah (contoh: RTX 3060 / 4060 ke atas, RAM 16GB+).
• Workstation (Rendering/Editing): Fokus pada bilangan teras (cores) CPU yang banyak, RAM besar (32GB+), dan storan SSD laju.
• AI (Latihan Model/LLM): Fokus pada kapasiti VRAM GPU yang besar (contoh: 12GB, 16GB, atau 24GB VRAM seperti RTX 3090/4090).
• Awan (Cloud / Kerja Ringan & Coding): Spesifikasi asas (CPU standard, RAM 8GB–16GB, tanpa GPU khusus) dengan harga sewaan paling murah.

5. Boleh ke automatik label tier?

Ya, sangat mudah dibuat menggunakan logik syarat (rule-based) dalam kod kau.
Apabila host mendaftarkan PC mereka dan menjalankan skrip pengesan spesifikasi (hardware scanner), sistem kau boleh terus melabelkan PC tersebut secara automatik berdasarkan syarat yang kau tetapkan:
python
# Contoh logik penentuan tier automatik
if gpu_vram >= 16:
    tier = ["AI", "Workstation", "Gaming", "Awan"]
elif gpu_vram >= 8 and cpu_cores >= 6:
    tier = ["Gaming", "Workstation", "Awan"]
elif cpu_cores >= 8 and ram_gb >= 32:
    tier = ["Workstation", "Awan"]
else:
    tier = ["Awan"]
Gunakan kod dengan berhati-hati.
Dengan cara ini, satu PC berkuasa tinggi (contohnya RTX 4090 24GB VRAM) boleh muncul di bawah kategori AI, Workstation, dan Gaming sekali gus, meningkatkan peluang host mendapat penyewa.