-- ============================================================================
-- CBT PRO 2026 - SUPABASE POSTGRESQL SCHEMA, AUTH, RLS, STORAGE & RPC ENGINE
-- Jalankan seluruh skrip ini di Supabase -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. EKSTENSI KEAMANAN (PGCRYPTO UNTUK HASH PASSWORD SISWA)
DO $$
BEGIN
  CREATE SCHEMA IF NOT EXISTS extensions;
  CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
EXCEPTION WHEN OTHERS THEN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Lewati setup pgcrypto: %', SQLERRM;
  END;
END $$;

-- 2. TABEL PROFILES (TERHUBUNG KE SUPABASE AUTH.USERS)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  nama text NOT NULL DEFAULT 'Pengguna',
  role text NOT NULL DEFAULT 'siswa' CHECK (role IN ('admin', 'guru', 'siswa')),
  nis text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. TABEL MASTER TINGKAT
CREATE TABLE IF NOT EXISTS public.tingkat (
  id_tingkat text PRIMARY KEY,
  nama_tingkat text NOT NULL,
  urutan integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Tidak Aktif')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. TABEL MASTER SISWA
CREATE TABLE IF NOT EXISTS public.siswa (
  nis text PRIMARY KEY,
  nama text NOT NULL,
  kelas text NOT NULL DEFAULT '',
  tingkat text NOT NULL REFERENCES public.tingkat(id_tingkat) ON UPDATE CASCADE ON DELETE RESTRICT,
  konsentrasi text NOT NULL DEFAULT '',
  status_blokir text NOT NULL DEFAULT '',
  pelanggaran integer NOT NULL DEFAULT 0,
  password_hash text NOT NULL DEFAULT '',
  auth_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_id_fkey') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'siswa_auth_user_id_fkey') THEN
    ALTER TABLE public.siswa ADD CONSTRAINT siswa_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Lewati FK auth.users (opsional): %', SQLERRM;
END $$;

-- 5. TABEL MATA PELAJARAN (MAPEL)
CREATE TABLE IF NOT EXISTS public.mapel (
  id_mapel text PRIMARY KEY,
  nama_mapel text NOT NULL,
  tingkat text NOT NULL REFERENCES public.tingkat(id_tingkat) ON UPDATE CASCADE ON DELETE RESTRICT,
  jadwal text NOT NULL DEFAULT '',
  jadwal_selesai text NOT NULL DEFAULT '',
  durasi integer NOT NULL DEFAULT 60,
  acak_soal text NOT NULL DEFAULT 'Acak' CHECK (acak_soal IN ('Acak', 'Tidak')),
  status_aktif text NOT NULL DEFAULT 'Aktif' CHECK (status_aktif IN ('Aktif', 'Tidak Aktif')),
  auto_jadwal text NOT NULL DEFAULT 'Manual' CHECK (auto_jadwal IN ('Manual', 'Otomatis')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. TABEL BANK SOAL (5 TIPE SOAL)
CREATE TABLE IF NOT EXISTS public.soal (
  id bigserial PRIMARY KEY,
  no_urut integer NOT NULL DEFAULT 1,
  id_mapel text NOT NULL REFERENCES public.mapel(id_mapel) ON UPDATE CASCADE ON DELETE CASCADE,
  tingkat text NOT NULL REFERENCES public.tingkat(id_tingkat) ON UPDATE CASCADE ON DELETE RESTRICT,
  tipe text NOT NULL DEFAULT 'Pilihan Ganda',
  pertanyaan text NOT NULL,
  opsi jsonb NOT NULL DEFAULT '{}'::jsonb,
  kunci text NOT NULL DEFAULT '',
  bobot numeric NOT NULL DEFAULT 1,
  gambar text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. TABEL HASIL UJIAN (UNIQUE PER NIS + ID_MAPEL)
CREATE TABLE IF NOT EXISTS public.hasil (
  id bigserial PRIMARY KEY,
  nis text NOT NULL REFERENCES public.siswa(nis) ON UPDATE CASCADE ON DELETE CASCADE,
  nama text NOT NULL DEFAULT '-',
  kelas text NOT NULL DEFAULT '-',
  tingkat text NOT NULL DEFAULT '-',
  id_mapel text NOT NULL REFERENCES public.mapel(id_mapel) ON UPDATE CASCADE ON DELETE CASCADE,
  skor numeric NOT NULL DEFAULT 0,
  waktu_selesai timestamptz NOT NULL DEFAULT now(),
  jawaban_detail jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (nis, id_mapel)
);

-- 8. TABEL SESI UJIAN
CREATE TABLE IF NOT EXISTS public.sesi_ujian (
  id bigserial PRIMARY KEY,
  nis text NOT NULL REFERENCES public.siswa(nis) ON UPDATE CASCADE ON DELETE CASCADE,
  id_mapel text NOT NULL REFERENCES public.mapel(id_mapel) ON UPDATE CASCADE ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'Sedang Mengerjakan',
  waktu_mulai timestamptz NOT NULL DEFAULT now(),
  waktu_selesai timestamptz
);

-- 9. TABEL ASET GAMBAR
CREATE TABLE IF NOT EXISTS public.aset_gambar (
  id bigserial PRIMARY KEY,
  file_path text NOT NULL,
  nama_file text NOT NULL,
  tipe_ref text NOT NULL DEFAULT 'SOAL',
  ref_id text NOT NULL DEFAULT '',
  url_direct text NOT NULL,
  tanggal_upload timestamptz NOT NULL DEFAULT now()
);

-- 10. TABEL CONFIG GLOBAL & INTEGRASI GOOGLE SITES
CREATE TABLE IF NOT EXISTS public.config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  nama_sekolah text NOT NULL DEFAULT 'SMK BINA PROFESIONAL 2026',
  judul_kegiatan text NOT NULL DEFAULT 'UJIAN KOMPETENSI SISWA PRO 2026',
  logo_id text NOT NULL DEFAULT '',
  anti_cheat text NOT NULL DEFAULT 'On' CHECK (anti_cheat IN ('On', 'Off')),
  fullscreen text NOT NULL DEFAULT 'On' CHECK (fullscreen IN ('On', 'Off')),
  tampil_nilai text NOT NULL DEFAULT 'Off' CHECK (tampil_nilai IN ('On', 'Off')),
  auto_submit_exit text NOT NULL DEFAULT 'On' CHECK (auto_submit_exit IN ('On', 'Off')),
  google_site_id text NOT NULL DEFAULT '',
  google_site_url text NOT NULL DEFAULT '',
  google_site_last_sync timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Pastikan kolom Google Sites ada bila tabel config sudah dibuat sebelumnya
ALTER TABLE public.config ADD COLUMN IF NOT EXISTS google_site_id text NOT NULL DEFAULT '';
ALTER TABLE public.config ADD COLUMN IF NOT EXISTS google_site_url text NOT NULL DEFAULT '';
ALTER TABLE public.config ADD COLUMN IF NOT EXISTS google_site_last_sync timestamptz;

-- 11. TABEL SINKRONISASI HALAMAN GOOGLE SITES
CREATE TABLE IF NOT EXISTS public.google_sites_pages (
  id bigserial PRIMARY KEY,
  page_id text UNIQUE NOT NULL,
  site_url text NOT NULL DEFAULT '',
  title text NOT NULL,
  url text NOT NULL DEFAULT '',
  content_html text NOT NULL DEFAULT '',
  excerpt text NOT NULL DEFAULT '',
  synced_at timestamptz NOT NULL DEFAULT now()
);

-- INDEKS PERFORMA TINGGI (OPTIMAL UNTUK 3000+ SISWA KONKUREN)
CREATE INDEX IF NOT EXISTS idx_siswa_tingkat ON public.siswa(tingkat);
CREATE INDEX IF NOT EXISTS idx_mapel_tingkat_aktif ON public.mapel(tingkat, status_aktif);
CREATE INDEX IF NOT EXISTS idx_soal_mapel_urut ON public.soal(id_mapel, no_urut, id);
CREATE INDEX IF NOT EXISTS idx_hasil_nis_mapel ON public.hasil(nis, id_mapel);
CREATE INDEX IF NOT EXISTS idx_hasil_mapel_tingkat ON public.hasil(id_mapel, tingkat);
CREATE INDEX IF NOT EXISTS idx_google_sites_pages_synced ON public.google_sites_pages(synced_at DESC);

-- ============================================================================
-- TRIGGER OTOMATIS: HASH PASSWORD DEFAULT SISWA (= NIS) & PROFIL AUTH ADMIN
-- ============================================================================

CREATE OR REPLACE FUNCTION public.trg_siswa_default_password()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.password_hash IS NULL OR btrim(NEW.password_hash) = '' THEN
    NEW.password_hash := crypt(NEW.nis, gen_salt('bf', 4));
  ELSIF NEW.password_hash NOT LIKE '$2%' THEN
    NEW.password_hash := crypt(NEW.password_hash, gen_salt('bf', 4));
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS before_siswa_upsert_password ON public.siswa;
CREATE TRIGGER before_siswa_upsert_password
  BEFORE INSERT OR UPDATE ON public.siswa
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_siswa_default_password();

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_admin boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') INTO v_has_admin;
  INSERT INTO public.profiles (id, email, nama, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'nama', split_part(COALESCE(NEW.email, 'Admin'), '@', 1)),
    CASE WHEN NOT v_has_admin THEN 'admin' ELSE 'siswa' END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
  CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_auth_user();
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Lewati trigger auth.users: %', SQLERRM;
END $$;

-- ============================================================================
-- FUNGSI HELPER & RPC BACKEND (KEAMANAN & LOGIKA UJIAN DI SERVER DATABASE)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin');
$$;

CREATE OR REPLACE FUNCTION public.get_public_config()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c public.config%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.config WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'namaSekolah', 'SMK BINA PROFESIONAL 2026',
      'judulKegiatan', 'UJIAN KOMPETENSI SISWA PRO 2026',
      'logoId', '',
      'antiCheat', 'On',
      'fullscreen', 'On',
      'tampilNilai', 'Off',
      'autoSubmitExit', 'On',
      'googleSiteId', '',
      'googleSiteUrl', ''
    );
  END IF;
  RETURN jsonb_build_object(
    'namaSekolah', c.nama_sekolah,
    'judulKegiatan', c.judul_kegiatan,
    'logoId', c.logo_id,
    'antiCheat', c.anti_cheat,
    'fullscreen', c.fullscreen,
    'tampilNilai', c.tampil_nilai,
    'autoSubmitExit', c.auto_submit_exit,
    'googleSiteId', COALESCE(c.google_site_id, ''),
    'googleSiteUrl', COALESCE(c.google_site_url, ''),
    'googleSiteLastSync', c.google_site_last_sync
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_student_login(p_nis text, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_nis text := btrim(COALESCE(p_nis, ''));
  v_pwd text := btrim(COALESCE(p_password, ''));
  v_siswa public.siswa%ROWTYPE;
BEGIN
  IF v_nis = '' OR v_pwd = '' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Username/NIS dan Password wajib diisi.');
  END IF;

  SELECT * INTO v_siswa FROM public.siswa WHERE nis = v_nis;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses Gagal! NIS atau Password salah.');
  END IF;

  IF crypt(v_pwd, v_siswa.password_hash) <> v_siswa.password_hash THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses Gagal! NIS atau Password salah.');
  END IF;

  IF v_siswa.status_blokir = 'Blokir' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses Ditolak! Akun Anda terblokir karena pelanggaran keamanan. Hubungi Admin.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'role', 'siswa',
    'userData', jsonb_build_object(
      'nis', v_siswa.nis,
      'nama', v_siswa.nama,
      'kelas', v_siswa.kelas,
      'tingkat', v_siswa.tingkat,
      'konsentrasi', v_siswa.konsentrasi
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_jadwal_ujian_otomatis()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_start timestamptz;
  v_end timestamptz;
  v_target text;
  v_updated integer := 0;
BEGIN
  FOR r IN SELECT id_mapel, jadwal, jadwal_selesai, status_aktif FROM public.mapel WHERE auto_jadwal = 'Otomatis'
  LOOP
    v_start := NULL;
    v_end := NULL;
    BEGIN
      IF btrim(COALESCE(r.jadwal, '')) <> '' THEN
        v_start := (r.jadwal::timestamp AT TIME ZONE 'Asia/Jakarta');
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_start := NULL;
    END;
    BEGIN
      IF btrim(COALESCE(r.jadwal_selesai, '')) <> '' THEN
        v_end := (r.jadwal_selesai::timestamp AT TIME ZONE 'Asia/Jakarta');
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_end := NULL;
    END;

    IF v_start IS NULL THEN
      v_target := 'Tidak Aktif';
    ELSIF v_end IS NOT NULL THEN
      IF now() >= v_start AND now() <= v_end THEN
        v_target := 'Aktif';
      ELSE
        v_target := 'Tidak Aktif';
      END IF;
    ELSE
      IF now() >= v_start THEN
        v_target := 'Aktif';
      ELSE
        v_target := 'Tidak Aktif';
      END IF;
    END IF;

    IF r.status_aktif <> v_target THEN
      UPDATE public.mapel SET status_aktif = v_target, updated_at = now() WHERE id_mapel = r.id_mapel;
      v_updated := v_updated + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'updated', v_updated, 'message', v_updated || ' jadwal mapel diperbarui otomatis.');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_student_workspace(p_nis text, p_tingkat text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg jsonb;
  v_tampil_nilai text;
  v_mapel jsonb;
BEGIN
  PERFORM public.sync_jadwal_ujian_otomatis();
  v_cfg := public.get_public_config();
  v_tampil_nilai := COALESCE(v_cfg->>'tampilNilai', 'Off');

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'idMapel', m.id_mapel,
      'namaMapel', m.nama_mapel,
      'durasi', m.durasi::text,
      'jadwal', m.jadwal,
      'jadwalSelesai', m.jadwal_selesai,
      'autoJadwal', m.auto_jadwal,
      'sudahDikerjakan', (h.id IS NOT NULL),
      'skor', CASE WHEN h.id IS NOT NULL AND v_tampil_nilai = 'On' THEN h.skor::text ELSE '0' END
    ) ORDER BY m.jadwal ASC, m.id_mapel ASC
  ), '[]'::jsonb)
  INTO v_mapel
  FROM public.mapel m
  LEFT JOIN public.hasil h ON h.id_mapel = m.id_mapel AND h.nis = btrim(p_nis)
  WHERE m.tingkat = btrim(p_tingkat) AND m.status_aktif = 'Aktif';

  RETURN jsonb_build_object(
    'success', true,
    'mapel', v_mapel,
    'config', v_cfg
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_exam_questions(p_nis text, p_id_mapel text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nis text := btrim(COALESCE(p_nis, ''));
  v_mapel_id text := btrim(COALESCE(p_id_mapel, ''));
  v_siswa public.siswa%ROWTYPE;
  v_mapel public.mapel%ROWTYPE;
  v_soal jsonb;
BEGIN
  PERFORM public.sync_jadwal_ujian_otomatis();

  SELECT * INTO v_siswa FROM public.siswa WHERE nis = v_nis;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Data siswa tidak ditemukan.');
  END IF;
  IF v_siswa.status_blokir = 'Blokir' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akun Anda terblokir! Hubungi Admin.');
  END IF;

  IF EXISTS (SELECT 1 FROM public.hasil WHERE nis = v_nis AND id_mapel = v_mapel_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Keamanan Sistem: Anda terdeteksi sudah menyelesaikan ujian ini!');
  END IF;

  SELECT * INTO v_mapel FROM public.mapel WHERE id_mapel = v_mapel_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Mata pelajaran tidak ditemukan di Database.');
  END IF;

  IF v_mapel.status_aktif <> 'Aktif' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Ujian belum dibuka sesuai jadwal atau sedang dinonaktifkan.');
  END IF;

  SELECT CASE WHEN v_mapel.acak_soal = 'Acak' THEN
    COALESCE(jsonb_agg(q_obj ORDER BY random()), '[]'::jsonb)
  ELSE
    COALESCE(jsonb_agg(q_obj ORDER BY q_no_urut ASC, q_id ASC), '[]'::jsonb)
  END
  INTO v_soal
  FROM (
    SELECT
      s.id AS q_id,
      s.no_urut AS q_no_urut,
      jsonb_build_object(
        'indexInternal', s.id,
        'noUrut', s.no_urut::text,
        'tipe', s.tipe,
        'pertanyaan', s.pertanyaan,
        'opsi', s.opsi::text,
        'gambar', s.gambar
      ) AS q_obj
    FROM public.soal s
    WHERE s.id_mapel = v_mapel_id
  ) sub;

  IF jsonb_array_length(v_soal) = 0 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Butir soal belum diinput oleh Admin atau data tidak tersedia.');
  END IF;

  INSERT INTO public.sesi_ujian (nis, id_mapel, status, waktu_mulai)
  VALUES (v_nis, v_mapel_id, 'Sedang Mengerjakan', now());

  RETURN jsonb_build_object(
    'success', true,
    'namaMapel', v_mapel.nama_mapel,
    'durasiDetik', GREATEST(1, COALESCE(v_mapel.durasi, 60)) * 60,
    'soal', v_soal
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_exam_answers(p_nis text, p_id_mapel text, p_jawaban jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nis text := btrim(COALESCE(p_nis, ''));
  v_mapel_id text := btrim(COALESCE(p_id_mapel, ''));
  v_existing public.hasil%ROWTYPE;
  v_siswa public.siswa%ROWTYPE;
  v_total_bobot numeric := 0;
  v_total_benar numeric := 0;
  v_answers_arr jsonb := '[]'::jsonb;
  r record;
  v_ans_raw text;
  v_tipe text;
  v_bobot numeric;
  v_benar boolean;
  v_k_json jsonb;
  v_j_json jsonb;
  v_k_key text;
  v_k_val text;
  v_j_val text;
  v_k_pgk text;
  v_j_pgk text;
  v_skor numeric := 0;
  v_count_soal integer := 0;
  v_now timestamptz := now();
BEGIN
  IF v_nis = '' OR v_mapel_id = '' THEN
    RETURN jsonb_build_object('success', false, 'retryable', false, 'message', 'Identitas siswa atau mapel tidak valid.');
  END IF;

  SELECT * INTO v_existing FROM public.hasil WHERE nis = v_nis AND id_mapel = v_mapel_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'alreadySubmitted', true,
      'retryable', false,
      'message', 'Hasil ujian sudah tersimpan sebelumnya.',
      'skor', v_existing.skor,
      'nis', v_nis,
      'idMapel', v_mapel_id
    );
  END IF;

  SELECT * INTO v_siswa FROM public.siswa WHERE nis = v_nis;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'retryable', false, 'message', 'Data siswa tidak ditemukan.');
  END IF;

  FOR r IN
    SELECT id, tipe, kunci, COALESCE(bobot, 1) AS bobot
    FROM public.soal
    WHERE id_mapel = v_mapel_id
    ORDER BY no_urut ASC, id ASC
  LOOP
    v_count_soal := v_count_soal + 1;
    v_ans_raw := btrim(COALESCE(p_jawaban->>(r.id::text), ''));
    v_tipe := lower(btrim(COALESCE(r.tipe, 'Pilihan Ganda')));
    v_bobot := COALESCE(r.bobot, 1);
    v_total_bobot := v_total_bobot + v_bobot;
    v_benar := false;

    IF v_ans_raw <> '' THEN
      IF v_tipe IN ('menjodohkan', 'opsi menjodohkan', 'pg kompleks benar/salah', 'pg kategori', 'kategori', 'benar/salah') THEN
        BEGIN
          v_k_json := r.kunci::jsonb;
          v_j_json := v_ans_raw::jsonb;
          IF jsonb_typeof(v_k_json) = 'object' AND jsonb_typeof(v_j_json) = 'object' THEN
            SELECT count(*) > 0 INTO v_benar FROM jsonb_each_text(v_k_json);
            IF v_benar THEN
              FOR v_k_key, v_k_val IN SELECT key, value FROM jsonb_each_text(v_k_json)
              LOOP
                v_j_val := btrim(COALESCE(v_j_json->>v_k_key, ''));
                IF lower(btrim(v_k_val)) <> lower(v_j_val) THEN
                  v_benar := false;
                  EXIT;
                END IF;
              END LOOP;
            END IF;
            IF v_benar THEN
              FOR v_k_key, v_j_val IN SELECT key, value FROM jsonb_each_text(v_j_json)
              LOOP
                v_k_val := btrim(COALESCE(v_k_json->>v_k_key, ''));
                IF lower(btrim(v_k_val)) <> lower(btrim(v_j_val)) THEN
                  v_benar := false;
                  EXIT;
                END IF;
              END LOOP;
            END IF;
          END IF;
        EXCEPTION WHEN OTHERS THEN
          v_benar := false;
        END;
      ELSIF v_tipe IN ('pg kompleks', 'pgk', 'pilihan ganda kompleks') THEN
        SELECT string_agg(part, ',' ORDER BY part) INTO v_k_pgk
        FROM (SELECT lower(btrim(x)) AS part FROM unnest(string_to_array(COALESCE(r.kunci, ''), ',')) AS x WHERE btrim(x) <> '') t1;
        SELECT string_agg(part, ',' ORDER BY part) INTO v_j_pgk
        FROM (SELECT lower(btrim(x)) AS part FROM unnest(string_to_array(v_ans_raw, ',')) AS x WHERE btrim(x) <> '') t2;
        v_benar := (COALESCE(v_k_pgk, '') <> '' AND v_k_pgk = COALESCE(v_j_pgk, ''));
      ELSE
        v_benar := (btrim(COALESCE(r.kunci, '')) <> '' AND lower(v_ans_raw) = lower(btrim(r.kunci)));
      END IF;
    END IF;

    IF v_benar THEN
      v_total_benar := v_total_benar + v_bobot;
    END IF;

    v_answers_arr := v_answers_arr || jsonb_build_array(CASE WHEN v_ans_raw = '' THEN '-' ELSE v_ans_raw END);
  END LOOP;

  IF v_count_soal = 0 THEN
    RETURN jsonb_build_object('success', false, 'retryable', false, 'message', 'Data soal untuk mapel ' || v_mapel_id || ' tidak ditemukan.');
  END IF;

  IF v_total_bobot > 0 THEN
    v_skor := round((v_total_benar / v_total_bobot) * 100);
  ELSE
    v_skor := 0;
  END IF;

  INSERT INTO public.hasil (nis, nama, kelas, tingkat, id_mapel, skor, waktu_selesai, jawaban_detail)
  VALUES (v_nis, v_siswa.nama, v_siswa.kelas, v_siswa.tingkat, v_mapel_id, v_skor, v_now, v_answers_arr)
  ON CONFLICT (nis, id_mapel) DO NOTHING;

  INSERT INTO public.sesi_ujian (nis, id_mapel, status, waktu_mulai, waktu_selesai)
  VALUES (v_nis, v_mapel_id, 'Selesai', v_now, v_now);

  RETURN jsonb_build_object(
    'success', true,
    'alreadySubmitted', false,
    'retryable', false,
    'message', 'Jawaban sukses diunggah & tersimpan. Nilai terkalkulasi otomatis.',
    'skor', v_skor,
    'totalSoal', v_count_soal,
    'waktuSelesai', to_char(v_now AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI'),
    'nis', v_nis,
    'idMapel', v_mapel_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.catat_pelanggaran_siswa(p_nis text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nis text := btrim(COALESCE(p_nis, ''));
  v_count integer := 0;
  v_blokir boolean := false;
BEGIN
  UPDATE public.siswa
  SET
    pelanggaran = COALESCE(pelanggaran, 0) + 1,
    status_blokir = CASE WHEN COALESCE(pelanggaran, 0) + 1 >= 3 THEN 'Blokir' ELSE status_blokir END,
    updated_at = now()
  WHERE nis = v_nis
  RETURNING pelanggaran, (status_blokir = 'Blokir') INTO v_count, v_blokir;

  RETURN jsonb_build_object('success', true, 'count', COALESCE(v_count, 0), 'isBlokir', COALESCE(v_blokir, false));
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_tingkat_sync(p_id_tingkat text, p_mode text DEFAULT 'check', p_replacement text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_siswa integer;
  v_mapel integer;
  v_soal integer;
  v_hasil integer;
  v_total integer;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses ditolak: hanya Admin.');
  END IF;

  SELECT count(*) INTO v_siswa FROM public.siswa WHERE tingkat = p_id_tingkat;
  SELECT count(*) INTO v_mapel FROM public.mapel WHERE tingkat = p_id_tingkat;
  SELECT count(*) INTO v_soal FROM public.soal WHERE tingkat = p_id_tingkat;
  SELECT count(*) INTO v_hasil FROM public.hasil WHERE tingkat = p_id_tingkat;
  v_total := v_siswa + v_mapel + v_soal + v_hasil;

  IF v_total > 0 AND p_mode = 'check' THEN
    RETURN jsonb_build_object(
      'success', false,
      'requiresAction', true,
      'refs', jsonb_build_object('siswa', v_siswa, 'mapel', v_mapel, 'soal', v_soal, 'hasil', v_hasil),
      'message', format('Tingkat "%s" masih digunakan pada %s Siswa, %s Mapel, %s Soal, dan %s Hasil. Pilih Tingkat Pengganti atau hapus semua data terkait.', p_id_tingkat, v_siswa, v_mapel, v_soal, v_hasil)
    );
  END IF;

  IF v_total > 0 AND p_mode = 'reassign' THEN
    IF btrim(COALESCE(p_replacement, '')) = '' OR p_replacement = p_id_tingkat THEN
      RETURN jsonb_build_object('success', false, 'message', 'Tingkat pengganti tidak valid.');
    END IF;
    UPDATE public.siswa SET tingkat = p_replacement WHERE tingkat = p_id_tingkat;
    UPDATE public.mapel SET tingkat = p_replacement WHERE tingkat = p_id_tingkat;
    UPDATE public.soal SET tingkat = p_replacement WHERE tingkat = p_id_tingkat;
    UPDATE public.hasil SET tingkat = p_replacement WHERE tingkat = p_id_tingkat;
  ELSIF v_total > 0 AND p_mode = 'cascade' THEN
    DELETE FROM public.hasil WHERE tingkat = p_id_tingkat;
    DELETE FROM public.soal WHERE tingkat = p_id_tingkat;
    DELETE FROM public.mapel WHERE tingkat = p_id_tingkat;
    DELETE FROM public.siswa WHERE tingkat = p_id_tingkat;
  END IF;

  DELETE FROM public.tingkat WHERE id_tingkat = p_id_tingkat;
  RETURN jsonb_build_object('success', true, 'message', format('Tingkat "%s" berhasil dihapus dan disinkronkan!', p_id_tingkat));
END;
$$;

CREATE OR REPLACE FUNCTION public.duplicate_mapel_with_soal(p_old_id text, p_new_id text, p_new_nama text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old public.mapel%ROWTYPE;
  v_copied integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses ditolak: hanya Admin.');
  END IF;

  IF EXISTS (SELECT 1 FROM public.mapel WHERE id_mapel = btrim(p_new_id)) THEN
    RETURN jsonb_build_object('success', false, 'message', 'ID Mapel Baru sudah terdaftar. Gunakan ID yang berbeda.');
  END IF;

  SELECT * INTO v_old FROM public.mapel WHERE id_mapel = btrim(p_old_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Data Mapel asal tidak ditemukan.');
  END IF;

  INSERT INTO public.mapel (id_mapel, nama_mapel, tingkat, jadwal, jadwal_selesai, durasi, acak_soal, status_aktif, auto_jadwal)
  VALUES (btrim(p_new_id), btrim(p_new_nama), v_old.tingkat, v_old.jadwal, v_old.jadwal_selesai, v_old.durasi, v_old.acak_soal, v_old.status_aktif, v_old.auto_jadwal);

  INSERT INTO public.soal (no_urut, id_mapel, tingkat, tipe, pertanyaan, opsi, kunci, bobot, gambar)
  SELECT no_urut, btrim(p_new_id), tingkat, tipe, pertanyaan, opsi, kunci, bobot, gambar
  FROM public.soal
  WHERE id_mapel = btrim(p_old_id)
  ORDER BY no_urut ASC, id ASC;

  GET DIAGNOSTICS v_copied = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'message', format('Berhasil! Mapel dan %s butir soal berhasil diduplikat.', v_copied));
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_semua_blokir_siswa()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses ditolak: hanya Admin.');
  END IF;

  SELECT count(*) INTO v_count FROM public.siswa WHERE status_blokir = 'Blokir';
  UPDATE public.siswa SET status_blokir = '', pelanggaran = 0, updated_at = now()
  WHERE status_blokir = 'Blokir' OR COALESCE(pelanggaran, 0) > 0;

  RETURN jsonb_build_object(
    'success', true,
    'count', v_count,
    'message', CASE WHEN v_count > 0
      THEN format('Berhasil membuka blokir %s siswa sekaligus tanpa menghapus jawaban mereka.', v_count)
      ELSE 'Tidak ada siswa terblokir saat ini (poin pelanggaran dipastikan 0).'
    END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.bulk_import_siswa(p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
SET statement_timeout = '60s'
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses ditolak: hanya Admin.');
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Data siswa kosong.');
  END IF;

  INSERT INTO public.siswa (nis, nama, kelas, tingkat, konsentrasi, password_hash, status_blokir, pelanggaran)
  SELECT
    btrim(r.nis),
    btrim(r.nama),
    COALESCE(btrim(r.kelas), ''),
    COALESCE(NULLIF(btrim(r.tingkat), ''), '10'),
    COALESCE(btrim(r.konsentrasi), ''),
    crypt(btrim(r.nis), gen_salt('bf', 4)),
    '',
    0
  FROM jsonb_to_recordset(p_rows) AS r(nis text, nama text, kelas text, tingkat text, konsentrasi text)
  WHERE btrim(COALESCE(r.nis, '')) <> '' AND btrim(COALESCE(r.nama, '')) <> ''
  ON CONFLICT (nis) DO UPDATE SET
    nama = EXCLUDED.nama,
    kelas = EXCLUDED.kelas,
    tingkat = EXCLUDED.tingkat,
    konsentrasi = EXCLUDED.konsentrasi,
    updated_at = now();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'count', v_count, 'message', format('%s siswa diproses.', v_count));
END;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tingkat ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.siswa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mapel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soal ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hasil ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sesi_ujian ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aset_gambar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_sites_pages ENABLE ROW LEVEL SECURITY;

-- PROFILES: user baca profil sendiri, admin baca semua
DROP POLICY IF EXISTS "profiles_self_or_admin_read" ON public.profiles;
CREATE POLICY "profiles_self_or_admin_read" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

-- TINGKAT: publik baca tingkat aktif, admin kelola penuh
DROP POLICY IF EXISTS "tingkat_read_all" ON public.tingkat;
CREATE POLICY "tingkat_read_all" ON public.tingkat FOR SELECT USING (true);
DROP POLICY IF EXISTS "tingkat_admin_write" ON public.tingkat;
CREATE POLICY "tingkat_admin_write" ON public.tingkat FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- CONFIG: admin kelola penuh (siswa akses lewat RPC get_public_config)
DROP POLICY IF EXISTS "config_read_all" ON public.config;
CREATE POLICY "config_read_all" ON public.config FOR SELECT USING (true);
DROP POLICY IF EXISTS "config_admin_write" ON public.config;
CREATE POLICY "config_admin_write" ON public.config FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- SISWA, MAPEL, SOAL, HASIL, SESI_UJIAN, ASET_GAMBAR, GOOGLE_SITES_PAGES: hanya Admin (siswa pakai RPC aman)
DROP POLICY IF EXISTS "siswa_admin_all" ON public.siswa;
CREATE POLICY "siswa_admin_all" ON public.siswa FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "mapel_admin_all" ON public.mapel;
CREATE POLICY "mapel_admin_all" ON public.mapel FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "soal_admin_all" ON public.soal;
CREATE POLICY "soal_admin_all" ON public.soal FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "hasil_admin_all" ON public.hasil;
CREATE POLICY "hasil_admin_all" ON public.hasil FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "sesi_admin_all" ON public.sesi_ujian;
CREATE POLICY "sesi_admin_all" ON public.sesi_ujian FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "aset_admin_all" ON public.aset_gambar;
CREATE POLICY "aset_admin_all" ON public.aset_gambar FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "google_sites_pages_read_all" ON public.google_sites_pages;
CREATE POLICY "google_sites_pages_read_all" ON public.google_sites_pages FOR SELECT USING (true);
DROP POLICY IF EXISTS "google_sites_pages_admin_write" ON public.google_sites_pages;
CREATE POLICY "google_sites_pages_admin_write" ON public.google_sites_pages FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- IZINKAN EKSEKUSI RPC DARI ANON & AUTHENTICATED
GRANT EXECUTE ON FUNCTION public.has_any_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_config() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_student_login(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_jadwal_ujian_otomatis() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_workspace(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_exam_questions(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_exam_answers(text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catat_pelanggaran_siswa(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_tingkat_sync(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.duplicate_mapel_with_soal(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_semua_blokir_siswa() TO authenticated;
GRANT EXECUTE ON FUNCTION public.bulk_import_siswa(jsonb) TO authenticated;

-- ============================================================================
-- SUPABASE STORAGE BUCKET UNTUK LOGO & GAMBAR SOAL
-- ============================================================================

DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('cbt-assets', 'cbt-assets', true)
  ON CONFLICT (id) DO NOTHING;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Lewati pembuatan bucket cbt-assets (buat manual di menu Storage jika belum ada): %', SQLERRM;
END $$;

DO $$
BEGIN
  EXECUTE 'DROP POLICY IF EXISTS "cbt_assets_public_read" ON storage.objects';
  EXECUTE 'CREATE POLICY "cbt_assets_public_read" ON storage.objects FOR SELECT USING (bucket_id = ''cbt-assets'')';

  EXECUTE 'DROP POLICY IF EXISTS "cbt_assets_admin_insert" ON storage.objects';
  EXECUTE 'CREATE POLICY "cbt_assets_admin_insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = ''cbt-assets'' AND public.is_admin())';

  EXECUTE 'DROP POLICY IF EXISTS "cbt_assets_admin_update" ON storage.objects';
  EXECUTE 'CREATE POLICY "cbt_assets_admin_update" ON storage.objects FOR UPDATE USING (bucket_id = ''cbt-assets'' AND public.is_admin())';

  EXECUTE 'DROP POLICY IF EXISTS "cbt_assets_admin_delete" ON storage.objects';
  EXECUTE 'CREATE POLICY "cbt_assets_admin_delete" ON storage.objects FOR DELETE USING (bucket_id = ''cbt-assets'' AND public.is_admin())';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Lewati policy storage.objects (atur di Storage -> Policies jika diperlukan): %', SQLERRM;
END $$;

-- ============================================================================
-- REALTIME PUBLICATION (SINKRONISASI REAL-TIME KE BROWSER)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'hasil'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.hasil, public.mapel, public.siswa, public.soal, public.tingkat, public.config;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'google_sites_pages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.google_sites_pages;
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- ============================================================================
-- DATA AWAL (SEED DEFAULT)
-- ============================================================================

INSERT INTO public.tingkat (id_tingkat, nama_tingkat, urutan, status) VALUES
  ('10', 'Tingkat 10', 1, 'Aktif'),
  ('11', 'Tingkat 11', 2, 'Aktif'),
  ('12', 'Tingkat 12', 3, 'Aktif')
ON CONFLICT (id_tingkat) DO NOTHING;

INSERT INTO public.config (id, nama_sekolah, judul_kegiatan, logo_id, anti_cheat, fullscreen, tampil_nilai, auto_submit_exit)
VALUES (1, 'SMK BINA PROFESIONAL 2026', 'UJIAN KOMPETENSI SISWA PRO 2026', '', 'On', 'On', 'Off', 'On')
ON CONFLICT (id) DO NOTHING;
