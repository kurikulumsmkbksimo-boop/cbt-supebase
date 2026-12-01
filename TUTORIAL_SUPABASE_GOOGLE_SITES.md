# Tutorial Lengkap Tahap demi Tahap: CBT Pro 2026 (Supabase + Google Sites)

Panduan ini menjelaskan letak setiap file kode, cara menemukan semua URL / Key Supabase yang dibutuhkan, serta langkah lengkap menjalankan aplikasi **CBT Pro 2026** dengan **Supabase** (PostgreSQL + Auth + Storage + Realtime) dan **Google Sites** (baik disematkan langsung di halaman Google Sites lewat **Sisipkan -> Sematkan Kode (`google-sites-embed.html`)** / **Sematkan URL**, maupun sinkronisasi halaman Google Sites untuk impor soal).

---

## Bagian 0: Peta Lokasi Semua Kode & Cara Menemukan URL / API Key

### A. Lokasi File Kode Penting dalam Project
| Nama File | Fungsi Utama | Cara Mengakses Cepat di Aplikasi |
| :--- | :--- | :--- |
| `/supabase_schema.sql` | Struktur seluruh tabel PostgreSQL, fungsi RPC penilaian otomatis, trigger bcrypt password siswa, kebijakan RLS, Storage bucket `cbt-assets`, & Realtime. | Menu **1-Klik Copy & Langkah** -> tab **SQL Supabase** |
| `/public/google-sites-embed.html` | Kode **lengkap 1 file HTML+JS** untuk ditempel ke **Google Sites -> Sisipkan -> Sematkan -> Sematkan Kode**. | Menu **1-Klik Copy & Langkah** -> tab **HTML Google Sites** |
| `/TUTORIAL_SUPABASE_GOOGLE_SITES.md` | File dokumentasi & tutorial lengkap ini. | Menu **1-Klik Copy & Langkah** -> tab **Tutorial Lengkap** |
| `/.env.example` | Daftar template Environment Variables / Secrets (Supabase URL, Anon Key, Service Role Key, URL Google Sites). | Tab **Lokasi File & Key** |
| `/server.ts` | Server Express backend untuk sinkronisasi halaman Google Sites (`sites.google.com`) dan impor soal `[CBT_SOAL]`. | Tab **Lokasi File & Key** |

### B. Cara Menemukan Project URL, API Keys Supabase & URL Google Sites
1. **Menemukan `SUPABASE_URL` & `VITE_SUPABASE_URL`**:
   - Login ke **[supabase.com/dashboard](https://supabase.com/dashboard)** -> pilih project Anda.
   - Klik ikon roda gigi **Project Settings** di menu kiri paling bawah.
   - Pilih sub-menu **Data API** (atau **API**).
   - Salin nilai **Project URL** (contoh: `https://abcdefghijklm.supabase.co`).
2. **Menemukan `SUPABASE_ANON_KEY` & `SUPABASE_SERVICE_ROLE_KEY`**:
   - Masih di **Project Settings**, klik sub-menu **API Keys**.
   - Pada tab **Legacy anon, service_role API keys** (atau bagian Project API Keys):
     - Salin kunci **`anon` / `public`** -> dipakai untuk `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ANON_KEY`, dan juga di `window.CBT_CONFIG.SUPABASE_ANON_KEY` pada file HTML Google Sites.
     - *(Opsional)* Salin kunci **`service_role`** -> hanya dipakai untuk `SUPABASE_SERVICE_ROLE_KEY` di Secrets server. **JANGAN PERNAH menempel `service_role` di kode HTML Google Sites!**
3. **Menemukan `GOOGLE_SITE_URL`**:
   - Buka **[sites.google.com](https://sites.google.com)** -> buka situs CBT sekolah Anda.
   - Klik **Publikasikan (Publish)** di kanan atas agar situs memiliki alamat publik (misalnya `https://sites.google.com/view/cbt-smkbp`).
   - Klik ikon salin tautan di bar atas Google Sites (`Copy published site link`) untuk mendapatkan alamat lengkap Google Sites Anda.

---

## Tahap 1: Menyiapkan Database, Autentikasi, & Storage di Supabase

1. Masuk ke **[supabase.com](https://supabase.com)** dan buat project baru (misal: `cbt-pro-2026`, region **Singapore**).
2. Setelah database aktif, buka menu **SQL Editor** di sidebar kiri -> klik **New query**.
3. Salin seluruh isi file **`/supabase_schema.sql`** lalu tempel ke editor SQL dan klik **Run**.
   - Jika muncul pesan **`Success. No rows returned`**, berarti skrip berhasil membuat seluruh tabel (`profiles`, `tingkat`, `siswa`, `mapel`, `soal`, `hasil`, `sesi_ujian`, `aset_gambar`, `config`, `google_sites_pages`), fungsi RPC, RLS, Storage bucket, dan Realtime!
4. Cek **Authentication -> Providers -> Email**:
   - Pastikan **Email** aktif.
   - *(Rekomendasi agar Admin pertama bisa langsung login tanpa verifikasi email)*: Matikan sementara opsi **Confirm email** atau langsung konfirmasi lewat email saat mendaftar Admin pertama.

---

## Tahap 2: Menghubungkan Secrets Environment (Untuk Aplikasi Web Full-Stack)

1. Buka panel **Secrets** (ikon kunci) pada project AI Studio, lalu tambahkan:
   - `VITE_SUPABASE_URL` = Project URL Supabase Anda
   - `VITE_SUPABASE_ANON_KEY` = `anon` / `public` key Supabase Anda
   - `SUPABASE_URL` = Project URL Supabase Anda
   - `SUPABASE_ANON_KEY` = `anon` / `public` key Supabase Anda
   - `SUPABASE_SERVICE_ROLE_KEY` = `service_role` key Supabase *(opsional, khusus server Express)*
   - `GOOGLE_SITE_URL` = URL Google Sites publik Anda *(opsional)*
2. Muat ulang halaman aplikasi.

---

## Tahap 3: Membuat Akun Administrator Pertama

1. Pada halaman Login aplikasi, pilih tab **Administrator**.
2. Klik **Belum ada Admin di Supabase? Daftar Admin Pertama**.
3. Isi Nama, Email, dan Password Administrator -> klik **Daftar Admin Pertama**.
4. Setelah masuk Dashboard Admin, Anda bisa mengelola Master Tingkat, Peserta, Mata Pelajaran, Bank Soal 5 Tipe, Hasil Ujian, Daftar Susulan, dan Google Sites.

---

## Tahap 4: Memasang CBT Pro 2026 di Google Sites (2 Cara Praktis)

### Cara A — Sematkan Kode Lengkap (`google-sites-embed.html`) di Google Sites
Cocok jika Anda ingin seluruh aplikasi CBT berjalan langsung di halaman Google Sites (tanpa bergantung pada URL server luar):
1. Buka tab **HTML Google Sites** (atau menu **1-Klik Copy & Langkah -> Langkah 3**), lalu klik **Salin Semua** atau **Unduh `google-sites-embed.html`**.
2. Buka **[sites.google.com](https://sites.google.com)** -> buat situs baru atau buka situs ujian Anda.
3. Di menu sebelah kanan, klik **Sisipkan (Insert)** -> **Sematkan (Embed)** -> pilih tab **Sematkan kode (Embed code)**.
4. Tempel (**Ctrl+V**) seluruh isi `google-sites-embed.html`.
5. Pada bagian paling atas (`window.CBT_CONFIG`), isi `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `GOOGLE_SITE_URL` milik Anda:
   ```html
   <script>
     window.CBT_CONFIG = {
       SUPABASE_URL: "https://PROJECT_ID_ANDA.supabase.co",
       SUPABASE_ANON_KEY: "SUPABASE_ANON_KEY_ANDA",
       GOOGLE_SITE_URL: "https://sites.google.com/view/cbtsekolahanda"
     };
   </script>
   ```
6. Klik **Berikutnya (Next)** -> **Sisipkan (Insert)**.
7. Tarik handle bingkai embed di editor Google Sites agar selebar layar dan cukup tinggi, lalu klik **Publikasikan (Publish)** di kanan atas.

### Cara B — Sematkan URL Web App Langsung (Paling Praktis & Selalu Sinkron)
1. Di Google Sites, klik **Sisipkan (Insert)** -> **Sematkan (Embed)** -> pilih tab **Dengan URL (By URL)**.
2. Tempel URL aplikasi web CBT Pro 2026 Anda yang sudah online, lalu pilih **Seluruh halaman (Whole page)** atau **Pratinjau** -> klik **Sisipkan** -> **Publikasikan**.

---

## Tahap 5: Sinkronisasi Halaman Google Sites & Format Template Soal (Menjodohkan)

### 1. Sinkronisasi Halaman Google Sites ke Supabase
- Pastikan Google Sites Anda sudah dipublikasikan dengan visibilitas **Publik (Anyone with the link / Public)**.
- Di menu Admin **Pengaturan -> Integrasi Google Sites & Sinkronisasi Halaman**, masukkan URL Google Sites Anda (misal `https://sites.google.com/view/cbtsekolah`), lalu klik **Sinkronkan Google Sites**.
- Server akan memindai halaman utama beserta sub-halamannya dan menyimpannya ke tabel `google_sites_pages` di Supabase.

### 2. Menaruh Bank Soal di Halaman Google Sites (`[CBT_SOAL]`)
Tambahkan **Kotak Teks (Text Box)** di salah satu sub-halaman Google Sites (lalu publikasikan), berisi blok JSON `[CBT_SOAL]...[/CBT_SOAL]`:

```text
[CBT_SOAL]
[
  {
    "no_urut": 1,
    "tipe": "Pilihan Ganda",
    "pertanyaan": "Berapakah hasil dari 12 x 8 + 4?",
    "opsi": {"A":"96","B":"100","C":"104","D":"108","E":"112"},
    "kunci": "B",
    "bobot": 2
  },
  {
    "no_urut": 2,
    "tipe": "Menjodohkan",
    "pertanyaan": "Pasangkan bangun datar berikut dengan rumus luasnya!",
    "opsi": {
      "premis": {"P1": "Persegi", "P2": "Segitiga", "P3": "Lingkaran"},
      "respons": {"R1": "phi x r^2", "R2": "sisi x sisi", "R3": "1/2 x alas x tinggi"}
    },
    "kunci": {"P1": "R2", "P2": "R3", "P3": "R1"},
    "bobot": 5
  }
]
[/CBT_SOAL]
```

### 3. Template Excel 5 Tipe Soal (Khususnya Menjodohkan)
Gunakan tombol **Download Template Soal (5 Tipe)** di menu **Bank Soal**. Di dalam file Excel terdapat 3 sheet:
1. **`Template_Soal`**: Template utama berisi 5 contoh tipe soal (`Pilihan Ganda`, `PG Kompleks`, `PG Kompleks Benar/Salah`, `Menjodohkan`, `Essay`).
2. **`Template_Menjodohkan`**: Sheet khusus dengan kolom terpisah `Premis_Kiri (P1..P5)` dan `Respons_Kanan (R1..R8)` sehingga sangat mudah diisi.
3. **`Panduan_5_Tipe_Soal`**: Penjelasan lengkap aturan pengisian dan contoh tiap tipe soal.
