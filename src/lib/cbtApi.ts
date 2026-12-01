import { supabase, isSupabaseConfigured } from './supabase';
import type {
  AdminStats,
  AppConfig,
  AuthSession,
  DashboardAnalytics,
  ExamSoalItem,
  GoogleSitePageItem,
  HasilItem,
  MapelItem,
  SiswaItem,
  SoalItem,
  StudentMapelItem,
  SusulanItem,
  TingkatItem,
} from '../types/cbt';

export const DEFAULT_CONFIG: AppConfig = {
  namaSekolah: 'SMK BINA PROFESIONAL 2026',
  judulKegiatan: 'UJIAN KOMPETENSI SISWA PRO 2026',
  logoId: '',
  antiCheat: 'On',
  fullscreen: 'On',
  tampilNilai: 'Off',
  autoSubmitExit: 'On',
  googleSiteId: 'mahikatech2026',
  googleSiteUrl: 'https://sites.google.com/view/mahikatech2026/untitled-page',
};

export function normalizeTipeSoal(tipeRaw: string | undefined | null): string {
  const t = String(tipeRaw || '').trim().toLowerCase();
  if (t === 'pg' || t === 'pilihan ganda') return 'Pilihan Ganda';
  if (t === 'pg kompleks' || t === 'pgk' || t === 'pilihan ganda kompleks') return 'PG Kompleks';
  if (t === 'pg kategori' || t === 'kategori' || t === 'pg kompleks benar/salah' || t === 'benar/salah') {
    return 'PG Kompleks Benar/Salah';
  }
  if (t === 'opsi menjodohkan' || t === 'menjodohkan') return 'Menjodohkan';
  if (t === 'essay' || t === 'uraian' || t === 'isian') return 'Essay';
  return String(tipeRaw || 'Pilihan Ganda').trim();
}

export function formatDateTimeLocal(val: string | Date | null | undefined): string {
  if (!val) return '';
  if (typeof val === 'string' && val.includes('T')) return val.slice(0, 16);
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  } catch {
    return '';
  }
}

export function sanitizeAnswerCell(val: unknown): string {
  const str = val !== undefined && val !== null ? String(val).trim() : '';
  if (!str || str === '-') return '-';
  if (str.startsWith('{') || str.startsWith('[') || str.startsWith('http') || str.startsWith('data:image')) {
    return str;
  }
  const first = str.charAt(0);
  if (first === '=' || first === '+' || first === '@' || (first === '-' && str.length > 1)) {
    return "'" + str;
  }
  return str;
}

function ensureClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase belum dikonfigurasi. Atur VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY pada Secrets.');
  }
  return supabase;
}

export async function getHealthStatus(): Promise<{
  supabaseConfigured: boolean;
  serverSupabaseConfigured: boolean;
  googleSitesConfigured: boolean;
  defaultGoogleSiteUrl: string;
}> {
  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // ignore
  }
  return {
    supabaseConfigured: isSupabaseConfigured,
    serverSupabaseConfigured: false,
    googleSitesConfigured: false,
    defaultGoogleSiteUrl: '',
  };
}

export async function getInitialConfig(): Promise<{
  success: boolean;
  config: AppConfig;
  hasAnyAdmin: boolean;
  message?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, config: DEFAULT_CONFIG, hasAnyAdmin: true };
  }
  try {
    const [cfgRes, adminCheckRes] = await Promise.all([
      supabase.rpc('get_public_config'),
      supabase.rpc('has_any_admin'),
    ]);
    if (cfgRes.error) {
      return { success: false, config: DEFAULT_CONFIG, hasAnyAdmin: true, message: cfgRes.error.message };
    }
    const c = (cfgRes.data || {}) as Partial<AppConfig>;
    return {
      success: true,
      hasAnyAdmin: adminCheckRes.error ? true : Boolean(adminCheckRes.data),
      config: {
        namaSekolah: c.namaSekolah || DEFAULT_CONFIG.namaSekolah,
        judulKegiatan: c.judulKegiatan || DEFAULT_CONFIG.judulKegiatan,
        logoId: c.logoId || '',
        antiCheat: c.antiCheat === 'Off' ? 'Off' : 'On',
        fullscreen: c.fullscreen === 'Off' ? 'Off' : 'On',
        tampilNilai: c.tampilNilai === 'On' ? 'On' : 'Off',
        autoSubmitExit: c.autoSubmitExit === 'Off' ? 'Off' : 'On',
        googleSiteId: c.googleSiteId || DEFAULT_CONFIG.googleSiteId || '',
        googleSiteUrl: c.googleSiteUrl || DEFAULT_CONFIG.googleSiteUrl || '',
        googleSiteLastSync: c.googleSiteLastSync || '',
      },
    };
  } catch (err) {
    return {
      success: false,
      config: DEFAULT_CONFIG,
      hasAnyAdmin: true,
      message: err instanceof Error ? err.message : 'Gagal memuat konfigurasi awal.',
    };
  }
}

export async function loginAdminWithSupabase(
  email: string,
  password: string
): Promise<{ success: boolean; session?: AuthSession; message?: string }> {
  const client = ensureClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user || !data.session) {
    const rawMsg = error?.message || '';
    if (/email not confirmed/i.test(rawMsg)) {
      return {
        success: false,
        message:
          'Email Admin belum dikonfirmasi. Cek kotak masuk email Anda atau buka Supabase Dashboard -> Authentication -> Users -> klik titik tiga pada akun Anda -> Confirm user.',
      };
    }
    if (/invalid login credentials/i.test(rawMsg)) {
      return {
        success: false,
        message:
          'Email atau password Admin salah. Pastikan Anda memakai email & password yang didaftarkan di Supabase -> Authentication -> Users.',
      };
    }
    return { success: false, message: rawMsg || 'Email atau password Admin salah.' };
  }
  const { data: profile, error: profErr } = await client
    .from('profiles')
    .select('role, nama, email')
    .eq('id', data.user.id)
    .single();

  if (profErr || !profile || profile.role !== 'admin') {
    await client.auth.signOut();
    return { success: false, message: 'Akun ini tidak memiliki hak akses Administrator di tabel public.profiles.' };
  }

  return {
    success: true,
    session: {
      role: 'admin',
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      userData: {
        id: data.user.id,
        email: profile.email || data.user.email || '',
        nama: profile.nama || 'Master Administrator',
      },
    },
  };
}

export async function registerFirstAdmin(
  email: string,
  password: string,
  nama: string
): Promise<{ success: boolean; session?: AuthSession; message: string }> {
  const client = ensureClient();
  const { data: hasAdmin } = await client.rpc('has_any_admin');
  if (hasAdmin) {
    return {
      success: false,
      message:
        'Akun Admin utama sudah terdaftar di database. Silakan langsung login dengan email & password Admin Anda (bila belum verifikasi, cek email atau menu Authentication -> Users di Supabase).',
    };
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { nama: nama.trim() || 'Master Administrator' },
    },
  });
  if (error) {
    if (/already registered/i.test(error.message)) {
      return {
        success: false,
        message: 'Email ini sudah terdaftar di Supabase Auth. Silakan langsung login di form Masuk Dashboard Admin.',
      };
    }
    return { success: false, message: error.message };
  }
  if (!data.session) {
    return {
      success: true,
      message:
        'Akun Admin berhasil dibuat! Karena Confirm Email di Supabase masih aktif, silakan cek email Anda untuk konfirmasi atau buka Supabase -> Authentication -> Users -> Confirm user, lalu login.',
    };
  }
  return {
    success: true,
    message: 'Akun Admin pertama berhasil dibuat dan aktif.',
    session: {
      role: 'admin',
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      userData: {
        id: data.user?.id,
        email: data.user?.email || email,
        nama: nama.trim() || 'Master Administrator',
      },
    },
  };
}

export async function loginStudentWithSupabase(
  nis: string,
  password: string
): Promise<{ success: boolean; session?: AuthSession; message?: string }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('verify_student_login', {
    p_nis: nis.trim(),
    p_password: password.trim(),
  });
  if (error) {
    return { success: false, message: error.message };
  }
  const res = data as {
    success: boolean;
    message?: string;
    userData?: { nis: string; nama: string; kelas: string; tingkat: string; konsentrasi: string };
  };
  if (!res || !res.success || !res.userData) {
    return { success: false, message: res?.message || 'NIS atau Password siswa salah.' };
  }
  return {
    success: true,
    session: {
      role: 'siswa',
      userData: res.userData,
    },
  };
}

export async function restoreAdminSession(
  savedSession?: AuthSession | null
): Promise<AuthSession | null> {
  if (!isSupabaseConfigured || !supabase) {
    return savedSession?.role === 'admin' ? savedSession : null;
  }

  let activeSession = (await supabase.auth.getSession()).data.session;

  const isExpiringSoon =
    Boolean(activeSession?.expires_at) &&
    Number(activeSession?.expires_at) * 1000 < Date.now() + 90_000;

  let lastAuthErrMsg = '';

  if (!activeSession?.user || isExpiringSoon) {
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.data.session?.user) {
      activeSession = refreshed.data.session;
    } else if (refreshed.error) {
      lastAuthErrMsg = refreshed.error.message || '';
    }
  }

  if (
    !activeSession?.user &&
    savedSession?.role === 'admin' &&
    savedSession.accessToken &&
    savedSession.refreshToken
  ) {
    const recovered = await supabase.auth.setSession({
      access_token: savedSession.accessToken,
      refresh_token: savedSession.refreshToken,
    });
    if (recovered.data.session?.user) {
      activeSession = recovered.data.session;
    } else if (recovered.error) {
      lastAuthErrMsg = recovered.error.message || '';
    }
  }

  if (!activeSession?.user) {
    // Jika gagal hanya karena gangguan jaringan / offline sementara, jangan paksa logout
    const isNetworkIssue =
      !navigator.onLine ||
      /fetch|network|timeout|502|503|504/i.test(lastAuthErrMsg);
    if (isNetworkIssue && savedSession?.role === 'admin') {
      return savedSession;
    }
    return null;
  }

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('role, nama, email')
    .eq('id', activeSession.user.id)
    .maybeSingle();

  if (!profErr && profile && profile.role !== 'admin') {
    await supabase.auth.signOut();
    return null;
  }

  const fallbackMeta = activeSession.user.user_metadata as Record<string, unknown> | undefined;
  return {
    role: 'admin',
    accessToken: activeSession.access_token,
    refreshToken: activeSession.refresh_token,
    userData: {
      id: activeSession.user.id,
      email:
        profile?.email ||
        activeSession.user.email ||
        savedSession?.userData?.email ||
        '',
      nama:
        profile?.nama ||
        savedSession?.userData?.nama ||
        (typeof fallbackMeta?.nama === 'string' ? fallbackMeta.nama : '') ||
        'Master Administrator',
    },
  };
}

async function fetchAllRows(
  buildPage: (from: number, to: number) => PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>
): Promise<{ data: Record<string, unknown>[]; error: { message: string } | null }> {
  const pageSize = 1000;
  const all: Record<string, unknown>[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildPage(from, from + pageSize - 1);
    if (error) return { data: all, error };
    const chunk = data || [];
    all.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return { data: all, error: null };
}

export async function signOutAdmin(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut();
  }
}

export async function uploadImageAsset(
  file: File,
  prefix: string,
  refType: string,
  refId: string
): Promise<{ url: string; filePath: string }> {
  const client = ensureClient();
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type.toLowerCase())) {
    throw new Error('Format gambar harus JPG, PNG, WEBP, atau GIF.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const safeRef = refId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'asset';
  const fileName = `${prefix}_${safeRef}_${Date.now()}.${ext}`;
  const filePath = `${refType.toLowerCase()}/${fileName}`;

  const { error: upErr } = await client.storage.from('cbt-assets').upload(filePath, file, {
    cacheControl: '3600',
    upsert: true,
  });
  if (upErr) {
    throw new Error('Gagal upload ke Supabase Storage: ' + upErr.message);
  }
  const { data: pub } = client.storage.from('cbt-assets').getPublicUrl(filePath);
  const publicUrl = pub.publicUrl;

  await client.from('aset_gambar').insert({
    file_path: filePath,
    nama_file: fileName,
    tipe_ref: refType,
    ref_id: refId,
    url_direct: publicUrl,
  });

  return { url: publicUrl, filePath };
}

export async function getDashboardAnalyticsData(
  listTingkatOpt?: TingkatItem[],
  listMapelOpt?: MapelItem[]
): Promise<DashboardAnalytics> {
  const client = ensureClient();
  const [tingkatRes, mapelRes, hasilRes] = await Promise.all([
    listTingkatOpt ? Promise.resolve({ data: null }) : client.from('tingkat').select('*').order('urutan'),
    listMapelOpt ? Promise.resolve({ data: null }) : client.from('mapel').select('*'),
    fetchAllRows((from, to) => client.from('hasil').select('tingkat, id_mapel, skor').range(from, to)),
  ]);

  const tingkatList: TingkatItem[] =
    listTingkatOpt ||
    (tingkatRes.data || []).map((t: Record<string, unknown>) => ({
      idTingkat: String(t.id_tingkat),
      namaTingkat: String(t.nama_tingkat),
      urutan: Number(t.urutan) || 1,
      status: t.status === 'Tidak Aktif' ? 'Tidak Aktif' : 'Aktif',
    }));

  const mapelList: MapelItem[] =
    listMapelOpt ||
    (mapelRes.data || []).map((m: Record<string, unknown>) => ({
      idMapel: String(m.id_mapel),
      namaMapel: String(m.nama_mapel),
      tingkat: String(m.tingkat),
      jadwal: String(m.jadwal || ''),
      jadwalSelesai: String(m.jadwal_selesai || ''),
      durasi: String(m.durasi || 60),
      acakSoal: m.acak_soal === 'Tidak' ? 'Tidak' : 'Acak',
      statusAktif: m.status_aktif === 'Tidak Aktif' ? 'Tidak Aktif' : 'Aktif',
      autoJadwal: m.auto_jadwal === 'Otomatis' ? 'Otomatis' : 'Manual',
    }));

  const tingkatNameMap: Record<string, string> = {};
  tingkatList.forEach((t) => {
    tingkatNameMap[t.idTingkat] = t.namaTingkat;
  });

  const mapelInfoMap: Record<string, { namaMapel: string; tingkat: string }> = {};
  mapelList.forEach((m) => {
    mapelInfoMap[m.idMapel] = { namaMapel: m.namaMapel, tingkat: m.tingkat };
  });

  const aggTingkat: Record<
    string,
    { tingkat: string; namaTingkat: string; jumlah: number; totalSkor: number; tertinggi: number | null; terendah: number | null }
  > = {};
  const aggMapel: Record<
    string,
    { idMapel: string; namaMapel: string; tingkat: string; jumlah: number; totalSkor: number; tertinggi: number | null; terendah: number | null }
  > = {};

  tingkatList.forEach((t) => {
    aggTingkat[t.idTingkat] = {
      tingkat: t.idTingkat,
      namaTingkat: t.namaTingkat,
      jumlah: 0,
      totalSkor: 0,
      tertinggi: null,
      terendah: null,
    };
  });

  mapelList.forEach((m) => {
    aggMapel[m.idMapel] = {
      idMapel: m.idMapel,
      namaMapel: m.namaMapel,
      tingkat: m.tingkat,
      jumlah: 0,
      totalSkor: 0,
      tertinggi: null,
      terendah: null,
    };
  });

  (hasilRes.data || []).forEach((row: Record<string, unknown>) => {
    const t = String(row.tingkat || '-');
    const idM = String(row.id_mapel || '-');
    const skorNum = Number(row.skor);
    if (Number.isNaN(skorNum)) return;

    if (!aggTingkat[t]) {
      aggTingkat[t] = {
        tingkat: t,
        namaTingkat: tingkatNameMap[t] || `Tingkat ${t}`,
        jumlah: 0,
        totalSkor: 0,
        tertinggi: null,
        terendah: null,
      };
    }
    const tb = aggTingkat[t];
    tb.jumlah += 1;
    tb.totalSkor += skorNum;
    if (tb.tertinggi === null || skorNum > tb.tertinggi) tb.tertinggi = skorNum;
    if (tb.terendah === null || skorNum < tb.terendah) tb.terendah = skorNum;

    if (!aggMapel[idM]) {
      const mInfo = mapelInfoMap[idM];
      aggMapel[idM] = {
        idMapel: idM,
        namaMapel: mInfo ? mInfo.namaMapel : idM,
        tingkat: mInfo ? mInfo.tingkat : t,
        jumlah: 0,
        totalSkor: 0,
        tertinggi: null,
        terendah: null,
      };
    }
    const mb = aggMapel[idM];
    mb.jumlah += 1;
    mb.totalSkor += skorNum;
    if (mb.tertinggi === null || skorNum > mb.tertinggi) mb.tertinggi = skorNum;
    if (mb.terendah === null || skorNum < mb.terendah) mb.terendah = skorNum;
  });

  return {
    perTingkat: Object.values(aggTingkat).map((b) => ({
      tingkat: b.tingkat,
      namaTingkat: b.namaTingkat,
      jumlah: b.jumlah,
      rataRata: b.jumlah > 0 ? Math.round((b.totalSkor / b.jumlah) * 100) / 100 : 0,
      tertinggi: b.tertinggi ?? 0,
      terendah: b.terendah ?? 0,
    })),
    perMapel: Object.values(aggMapel).map((b) => ({
      idMapel: b.idMapel,
      namaMapel: b.namaMapel,
      tingkat: b.tingkat,
      jumlah: b.jumlah,
      rataRata: b.jumlah > 0 ? Math.round((b.totalSkor / b.jumlah) * 100) / 100 : 0,
      tertinggi: b.tertinggi ?? 0,
      terendah: b.terendah ?? 0,
    })),
  };
}

export async function getAdminWorkspaceData(): Promise<{
  stats: AdminStats;
  tingkat: TingkatItem[];
  siswa: SiswaItem[];
  mapel: MapelItem[];
  soal: SoalItem[];
  config: AppConfig;
  dashboardAnalytics: DashboardAnalytics;
  googleSitePages: GoogleSitePageItem[];
}> {
  const client = ensureClient();
  await client.rpc('sync_jadwal_ujian_otomatis');

  const [tingkatRes, siswaRes, mapelRes, soalRes, cfgRes, gsRes] = await Promise.all([
    client.from('tingkat').select('*').order('urutan', { ascending: true }),
    fetchAllRows((from, to) =>
      client
        .from('siswa')
        .select('nis, nama, kelas, tingkat, konsentrasi, status_blokir, pelanggaran')
        .order('nis')
        .range(from, to)
    ),
    client.from('mapel').select('*').order('id_mapel'),
    fetchAllRows((from, to) =>
      client.from('soal').select('*').order('id_mapel').order('no_urut').order('id').range(from, to)
    ),
    client.from('config').select('*').eq('id', 1).maybeSingle(),
    client.from('google_sites_pages').select('*').order('synced_at', { ascending: false }),
  ]);

  if (tingkatRes.error) throw new Error(tingkatRes.error.message);
  if (siswaRes.error) throw new Error(siswaRes.error.message);
  if (mapelRes.error) throw new Error(mapelRes.error.message);
  if (soalRes.error) throw new Error(soalRes.error.message);

  const listTingkat: TingkatItem[] = (tingkatRes.data || []).map((t: Record<string, unknown>) => ({
    idTingkat: String(t.id_tingkat),
    namaTingkat: String(t.nama_tingkat),
    urutan: Number(t.urutan) || 1,
    status: t.status === 'Tidak Aktif' ? 'Tidak Aktif' : 'Aktif',
  }));

  const uniqueKelas = new Set<string>();
  const listSiswa: SiswaItem[] = (siswaRes.data || []).map((s: Record<string, unknown>) => {
    const kls = String(s.kelas || '');
    if (kls.trim()) uniqueKelas.add(kls.trim().toLowerCase());
    return {
      nis: String(s.nis),
      nama: String(s.nama),
      kelas: kls,
      tingkat: String(s.tingkat),
      konsentrasi: String(s.konsentrasi || ''),
      statusBlokir: String(s.status_blokir || ''),
      pelanggaran: String(s.pelanggaran ?? 0),
    };
  });

  const mapelSoalCount: Record<string, number> = {};
  const listSoal: SoalItem[] = (soalRes.data || []).map((s: Record<string, unknown>) => {
    const idM = String(s.id_mapel);
    mapelSoalCount[idM] = (mapelSoalCount[idM] || 0) + 1;
    return {
      rowIndex: Number(s.id),
      noUrut: String(s.no_urut || mapelSoalCount[idM]),
      idMapel: idM,
      tingkat: String(s.tingkat),
      tipe: String(s.tipe),
      pertanyaan: String(s.pertanyaan),
      opsi: typeof s.opsi === 'string' ? s.opsi : JSON.stringify(s.opsi || {}),
      kunci: String(s.kunci || ''),
      bobot: String(s.bobot ?? 1),
      gambar: String(s.gambar || ''),
    };
  });

  let aktifCount = 0;
  const listMapel: MapelItem[] = (mapelRes.data || []).map((m: Record<string, unknown>) => {
    const statusAktif = m.status_aktif === 'Tidak Aktif' ? 'Tidak Aktif' : 'Aktif';
    if (statusAktif === 'Aktif') aktifCount += 1;
    return {
      idMapel: String(m.id_mapel),
      namaMapel: String(m.nama_mapel),
      tingkat: String(m.tingkat),
      jadwal: formatDateTimeLocal(String(m.jadwal || '')),
      jadwalSelesai: formatDateTimeLocal(String(m.jadwal_selesai || '')),
      durasi: String(m.durasi ?? 60),
      acakSoal: m.acak_soal === 'Tidak' ? 'Tidak' : 'Acak',
      statusAktif,
      autoJadwal: m.auto_jadwal === 'Otomatis' ? 'Otomatis' : 'Manual',
      jumlahSoal: mapelSoalCount[String(m.id_mapel)] || 0,
    };
  });

  const cfgRow = cfgRes.data as Record<string, unknown> | null;
  const config: AppConfig = {
    namaSekolah: String(cfgRow?.nama_sekolah || DEFAULT_CONFIG.namaSekolah),
    judulKegiatan: String(cfgRow?.judul_kegiatan || DEFAULT_CONFIG.judulKegiatan),
    logoId: String(cfgRow?.logo_id || ''),
    antiCheat: cfgRow?.anti_cheat === 'Off' ? 'Off' : 'On',
    fullscreen: cfgRow?.fullscreen === 'Off' ? 'Off' : 'On',
    tampilNilai: cfgRow?.tampil_nilai === 'On' ? 'On' : 'Off',
    autoSubmitExit: cfgRow?.auto_submit_exit === 'Off' ? 'Off' : 'On',
    googleSiteId: String(cfgRow?.google_site_id || DEFAULT_CONFIG.googleSiteId || ''),
    googleSiteUrl: String(cfgRow?.google_site_url || DEFAULT_CONFIG.googleSiteUrl || ''),
    googleSiteLastSync: cfgRow?.google_site_last_sync ? String(cfgRow.google_site_last_sync) : '',
  };

  const dashboardAnalytics = await getDashboardAnalyticsData(listTingkat, listMapel);

  return {
    stats: {
      totalSiswa: listSiswa.length,
      totalMapel: listMapel.length,
      mapelAktif: aktifCount,
      totalSoal: listSoal.length,
      totalKelas: uniqueKelas.size,
      totalTingkat: listTingkat.length,
    },
    tingkat: listTingkat,
    siswa: listSiswa,
    mapel: listMapel,
    soal: listSoal,
    config,
    dashboardAnalytics,
    googleSitePages: (gsRes.data || []) as GoogleSitePageItem[],
  };
}

export async function upsertTingkat(
  item: TingkatItem,
  isEdit: boolean,
  oldIdTingkat: string
): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const newId = item.idTingkat.trim();
  const nama = item.namaTingkat.trim();
  if (!newId || !nama) return { success: false, message: 'ID Tingkat dan Nama Tingkat wajib diisi!' };

  if (isEdit) {
    const targetOld = oldIdTingkat.trim() || newId;
    if (targetOld !== newId) {
      const { data: dup } = await client.from('tingkat').select('id_tingkat').eq('id_tingkat', newId).maybeSingle();
      if (dup) return { success: false, message: 'ID Tingkat baru sudah digunakan oleh tingkat lain!' };
    }
    const { error } = await client
      .from('tingkat')
      .update({
        id_tingkat: newId,
        nama_tingkat: nama,
        urutan: Number(item.urutan) || 1,
        status: item.status,
      })
      .eq('id_tingkat', targetOld);
    if (error) return { success: false, message: error.message };
    return {
      success: true,
      message:
        targetOld !== newId
          ? 'Tingkat diperbarui & otomatis tersinkron ke Siswa, Mapel, dan Soal!'
          : 'Data Tingkat berhasil diperbarui!',
    };
  }

  const { error } = await client.from('tingkat').insert({
    id_tingkat: newId,
    nama_tingkat: nama,
    urutan: Number(item.urutan) || 1,
    status: item.status,
  });
  if (error) return { success: false, message: error.message };
  return { success: true, message: 'Tingkat baru berhasil ditambahkan!' };
}

export async function deleteTingkat(
  idTingkat: string,
  mode: 'check' | 'reassign' | 'cascade',
  replacement: string
): Promise<{ success: boolean; requiresAction?: boolean; message: string }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('delete_tingkat_sync', {
    p_id_tingkat: idTingkat,
    p_mode: mode,
    p_replacement: replacement || '',
  });
  if (error) return { success: false, message: error.message };
  return data as { success: boolean; requiresAction?: boolean; message: string };
}

export async function upsertSiswa(
  sObj: { nis: string; nama: string; kelas: string; tingkat: string; konsentrasi: string },
  isEdit: boolean
): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const nis = sObj.nis.trim();
  const nama = sObj.nama.trim();
  if (!nis || !nama) return { success: false, message: 'NIS dan Nama Siswa wajib diisi!' };

  if (isEdit) {
    const { error } = await client
      .from('siswa')
      .update({
        nama,
        kelas: sObj.kelas.trim(),
        tingkat: sObj.tingkat.trim(),
        konsentrasi: sObj.konsentrasi.trim(),
      })
      .eq('nis', nis);
    if (error) return { success: false, message: error.message };
    return { success: true, message: 'Siswa berhasil diperbarui!' };
  }

  const { data: existing } = await client.from('siswa').select('nis').eq('nis', nis).maybeSingle();
  if (existing) return { success: false, message: 'NIS sudah terdaftar!' };

  const { error } = await client.from('siswa').insert({
    nis,
    nama,
    kelas: sObj.kelas.trim(),
    tingkat: sObj.tingkat.trim(),
    konsentrasi: sObj.konsentrasi.trim(),
    status_blokir: '',
    pelanggaran: 0,
  });
  if (error) return { success: false, message: error.message };
  return { success: true, message: 'Siswa baru ditambahkan! (Password default = NIS)' };
}

function inferTingkatFromText(rawTingkat: string, rawKelas: string, existingIds: Set<string>): string {
  const cleanNum = (val: string) => val.replace(/\.0+$/, '').trim();
  const rawT = cleanNum(rawTingkat);

  if (rawT && existingIds.has(rawT)) return rawT;

  const upperT = rawT.toUpperCase().replace(/^KELAS\s+|^KLS\s+/i, '').trim();
  const romanToNum: Record<string, string> = { X: '10', XI: '11', XII: '12', VII: '7', VIII: '8', IX: '9' };

  if (upperT) {
    if (existingIds.has(upperT)) return upperT;
    if (romanToNum[upperT] && existingIds.has(romanToNum[upperT])) return romanToNum[upperT];
    const numMatch = upperT.match(/^(10|11|12|7|8|9)\b/);
    if (numMatch) {
      return existingIds.has(numMatch[1]) ? numMatch[1] : numMatch[1];
    }
    if (romanToNum[upperT]) return romanToNum[upperT];
    return rawT;
  }

  // Jika kolom Tingkat kosong, coba deteksi dari kolom Kelas (misal "XII RPL 1" -> "12", "X TKJ" -> "10")
  const upperK = rawKelas.toUpperCase().trim();
  const kelasRoman = upperK.match(/^(XII|XI|X|IX|VIII|VII)\b/);
  if (kelasRoman && romanToNum[kelasRoman[1]]) {
    return romanToNum[kelasRoman[1]];
  }
  const kelasNum = upperK.match(/^(10|11|12|7|8|9)\b/);
  if (kelasNum) {
    return kelasNum[1];
  }

  return existingIds.values().next().value || '10';
}

export async function importSiswaMassal(
  rows: Array<[string, string, string, string, string]>,
  onProgress?: (done: number, total: number) => void
): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();

  const { data: tingkatRows, error: tingkatErr } = await client
    .from('tingkat')
    .select('id_tingkat')
    .order('urutan', { ascending: true });
  if (tingkatErr) {
    return { success: false, message: 'Gagal memeriksa data Master Tingkat: ' + tingkatErr.message };
  }

  const existingTingkatIds = new Set<string>((tingkatRows || []).map((t: Record<string, unknown>) => String(t.id_tingkat)));
  const dedupMap = new Map<string, { nis: string; nama: string; kelas: string; tingkat: string; konsentrasi: string }>();

  rows.forEach((r) => {
    const nis = String(r[0] || '').trim();
    const nama = String(r[1] || '').trim();
    if (!nis || !nama) return;
    const kelas = String(r[2] || '').trim();
    const tingkat = inferTingkatFromText(String(r[3] || ''), kelas, existingTingkatIds);
    dedupMap.set(nis, {
      nis,
      nama,
      kelas,
      tingkat,
      konsentrasi: String(r[4] || '').trim(),
    });
  });

  const payload = Array.from(dedupMap.values());
  if (payload.length === 0) {
    return { success: false, message: 'Tidak ada baris siswa valid (NIS dan Nama wajib terisi).' };
  }

  // Pastikan setiap Tingkat yang dipakai di Excel sudah terdaftar agar tidak error Foreign Key
  const missingTingkat = Array.from(new Set(payload.map((p) => p.tingkat))).filter(
    (tid) => tid && !existingTingkatIds.has(tid)
  );
  if (missingTingkat.length > 0) {
    const toInsert = missingTingkat.map((tid, idx) => ({
      id_tingkat: tid,
      nama_tingkat: `Tingkat ${tid}`,
      urutan: existingTingkatIds.size + idx + 1,
      status: 'Aktif',
    }));
    const { error: addTingkatErr } = await client.from('tingkat').upsert(toInsert, { onConflict: 'id_tingkat' });
    if (addTingkatErr) {
      return {
        success: false,
        message: `Tingkat (${missingTingkat.join(', ')}) belum ada di Master Tingkat dan gagal ditambahkan otomatis: ${addTingkatErr.message}`,
      };
    }
  }

  const total = payload.length;
  onProgress?.(0, total);

  // Jalur cepat: RPC bulk_import_siswa (200 siswa per request dengan timeout 60s & bcrypt cost 4)
  let useLegacyUpsert = false;
  let processed = 0;
  const RPC_BATCH = 200;

  while (processed < total && !useLegacyUpsert) {
    const chunk = payload.slice(processed, processed + RPC_BATCH);
    const { data: rpcData, error: rpcErr } = await client.rpc('bulk_import_siswa', { p_rows: chunk });
    if (rpcErr) {
      const msg = rpcErr.message || '';
      if (/bulk_import_siswa|PGRST202|could not find the function|404/i.test(msg)) {
        useLegacyUpsert = true;
        break;
      }
      return {
        success: false,
        message: `Gagal mengimpor data siswa (baris ${processed + 1}-${processed + chunk.length}): ${msg}`,
      };
    }
    const resObj = rpcData as { success?: boolean; message?: string } | null;
    if (resObj && resObj.success === false) {
      return { success: false, message: resObj.message || 'Gagal impor siswa.' };
    }
    processed += chunk.length;
    onProgress?.(processed, total);
  }

  // Fallback jika RPC bulk_import_siswa belum dijalankan di SQL Editor: batch kecil 10 baris agar tidak kena timeout bcrypt trigger
  if (useLegacyUpsert) {
    const SMALL_BATCH = 10;
    for (let i = processed; i < total; i += SMALL_BATCH) {
      const chunk = payload.slice(i, i + SMALL_BATCH);
      let { error } = await client.from('siswa').upsert(chunk, { onConflict: 'nis' });
      if (error && /timeout|fetch|network/i.test(error.message)) {
        const half = Math.ceil(chunk.length / 2);
        const r1 = await client.from('siswa').upsert(chunk.slice(0, half), { onConflict: 'nis' });
        if (r1.error) {
          error = r1.error;
        } else {
          const r2 = await client.from('siswa').upsert(chunk.slice(half), { onConflict: 'nis' });
          error = r2.error;
        }
      }
      if (error) {
        return {
          success: false,
          message: `Gagal mengimpor data siswa (baris ${i + 1}-${i + chunk.length}): ${error.message}`,
        };
      }
      onProgress?.(Math.min(i + chunk.length, total), total);
    }
  }

  const autoNote =
    missingTingkat.length > 0
      ? ` Tingkat baru (${missingTingkat.join(', ')}) otomatis ditambahkan ke Master Tingkat.`
      : '';

  return {
    success: true,
    message: `Import Siswa selesai! ${total} data siswa tersimpan/diperbarui di Supabase (password default = NIS).${autoNote}`,
  };
}

export async function deleteSiswa(nis: string): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { error } = await client.from('siswa').delete().eq('nis', nis.trim());
  if (error) return { success: false, message: error.message };
  return { success: true, message: 'Siswa berhasil dihapus!' };
}

export async function resetBlokirSiswa(nis: string): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { error } = await client
    .from('siswa')
    .update({ status_blokir: '', pelanggaran: 0 })
    .eq('nis', nis.trim());
  if (error) return { success: false, message: error.message };
  return {
    success: true,
    message: 'Blokir siswa berhasil dibuka dan pelanggaran direset menjadi 0. Jawaban & hasil ujian tetap aman.',
  };
}

export async function resetSemuaBlokirSiswa(): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('reset_semua_blokir_siswa');
  if (error) return { success: false, message: error.message };
  return data as { success: boolean; message: string };
}

export async function upsertMapel(
  mObj: MapelItem,
  isEdit: boolean
): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const idMapel = mObj.idMapel.trim();
  const namaMapel = mObj.namaMapel.trim();
  if (!idMapel || !namaMapel) return { success: false, message: 'ID Mapel dan Nama Mapel wajib diisi!' };

  const payload = {
    id_mapel: idMapel,
    nama_mapel: namaMapel,
    tingkat: mObj.tingkat.trim(),
    jadwal: mObj.jadwal || '',
    jadwal_selesai: mObj.jadwalSelesai || '',
    durasi: Number(mObj.durasi) || 60,
    acak_soal: mObj.acakSoal || 'Acak',
    status_aktif: mObj.statusAktif || 'Aktif',
    auto_jadwal: mObj.autoJadwal || 'Manual',
  };

  if (isEdit) {
    const { error } = await client.from('mapel').update(payload).eq('id_mapel', idMapel);
    if (error) return { success: false, message: error.message };
    await client.rpc('sync_jadwal_ujian_otomatis');
    return { success: true, message: 'Mata pelajaran diperbarui!' };
  }

  const { data: dup } = await client.from('mapel').select('id_mapel').eq('id_mapel', idMapel).maybeSingle();
  if (dup) return { success: false, message: 'ID Mapel sudah ada!' };

  const { error } = await client.from('mapel').insert(payload);
  if (error) return { success: false, message: error.message };
  await client.rpc('sync_jadwal_ujian_otomatis');
  return { success: true, message: 'Mata pelajaran ditambahkan!' };
}

export async function deleteMapel(idMapel: string): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { error } = await client.from('mapel').delete().eq('id_mapel', idMapel.trim());
  if (error) return { success: false, message: error.message };
  return { success: true, message: 'Mapel berhasil dihapus!' };
}

export async function syncJadwalOtomatis(): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('sync_jadwal_ujian_otomatis');
  if (error) return { success: false, message: error.message };
  return data as { success: boolean; message: string };
}

export async function duplicateMapel(
  oldId: string,
  newId: string,
  newNama: string
): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('duplicate_mapel_with_soal', {
    p_old_id: oldId,
    p_new_id: newId,
    p_new_nama: newNama,
  });
  if (error) return { success: false, message: error.message };
  return data as { success: boolean; message: string };
}

export async function upsertSoal(
  soalObj: {
    noUrut?: string;
    idMapel: string;
    tingkat: string;
    tipe: string;
    pertanyaan: string;
    opsi: string;
    kunci: string;
    bobot: string;
    gambar: string;
  },
  rowId: number | null
): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  if (!soalObj.idMapel.trim() || !soalObj.pertanyaan.trim()) {
    return { success: false, message: 'Mapel dan teks pertanyaan wajib diisi!' };
  }

  let noUrutNum = Number(soalObj.noUrut);
  if (!noUrutNum || Number.isNaN(noUrutNum)) {
    const { data: existing } = await client
      .from('soal')
      .select('no_urut')
      .eq('id_mapel', soalObj.idMapel.trim())
      .order('no_urut', { ascending: false })
      .limit(1);
    const maxNo = existing && existing.length > 0 ? Number(existing[0].no_urut) || 0 : 0;
    noUrutNum = maxNo + 1;
  }

  let opsiJson: unknown = {};
  try {
    opsiJson = JSON.parse(soalObj.opsi || '{}');
  } catch {
    opsiJson = {};
  }

  const payload = {
    no_urut: noUrutNum,
    id_mapel: soalObj.idMapel.trim(),
    tingkat: soalObj.tingkat.trim(),
    tipe: normalizeTipeSoal(soalObj.tipe),
    pertanyaan: soalObj.pertanyaan.trim(),
    opsi: opsiJson,
    kunci: String(soalObj.kunci || '').trim(),
    bobot: Number(soalObj.bobot) || 1,
    gambar: String(soalObj.gambar || '').trim(),
  };

  if (rowId && rowId > 0) {
    const { error } = await client.from('soal').update(payload).eq('id', rowId);
    if (error) return { success: false, message: error.message };
  } else {
    const { error } = await client.from('soal').insert(payload);
    if (error) return { success: false, message: error.message };
  }

  return { success: true, message: 'Butir soal, nomor urut, dan aset gambar berhasil disimpan!' };
}

export async function importSoalMassal(
  rows: Array<{
    idMapel: string;
    tingkat: string;
    tipe: string;
    pertanyaan: string;
    opsi: unknown;
    kunci: string;
    bobot: number;
    gambar?: string;
    noUrut?: number;
  }>
): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  if (!rows.length) return { success: false, message: 'Data import kosong.' };

  const { data: existing } = await client.from('soal').select('id_mapel, no_urut');
  const maxMap: Record<string, number> = {};
  (existing || []).forEach((r: Record<string, unknown>) => {
    const m = String(r.id_mapel);
    const n = Number(r.no_urut) || 0;
    if (n > (maxMap[m] || 0)) maxMap[m] = n;
  });

  const inserts = rows.map((r) => {
    const idM = r.idMapel.trim();
    let noUrut = Number(r.noUrut);
    if (!noUrut || Number.isNaN(noUrut)) {
      maxMap[idM] = (maxMap[idM] || 0) + 1;
      noUrut = maxMap[idM];
    } else if (noUrut > (maxMap[idM] || 0)) {
      maxMap[idM] = noUrut;
    }
    let opsiJson: unknown = r.opsi;
    if (typeof r.opsi === 'string') {
      try {
        opsiJson = JSON.parse(r.opsi || '{}');
      } catch {
        opsiJson = {};
      }
    }
    return {
      id_mapel: idM,
      tingkat: r.tingkat.trim(),
      tipe: normalizeTipeSoal(r.tipe),
      pertanyaan: r.pertanyaan.trim(),
      opsi: opsiJson,
      kunci: String(r.kunci || '').trim(),
      bobot: Number(r.bobot) || 1,
      gambar: String(r.gambar || ''),
      no_urut: noUrut,
    };
  });

  const { error } = await client.from('soal').insert(inserts);
  if (error) return { success: false, message: error.message };
  return { success: true, message: `${inserts.length} Butir soal berhasil diimpor!` };
}

export async function deleteSoal(rowId: number): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { error } = await client.from('soal').delete().eq('id', rowId);
  if (error) return { success: false, message: error.message };
  return { success: true, message: 'Soal berhasil dihapus!' };
}

export async function deleteSoalMassal(rowIds: number[]): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  if (!rowIds.length) return { success: false, message: 'Tidak ada soal dipilih.' };
  const { error } = await client.from('soal').delete().in('id', rowIds);
  if (error) return { success: false, message: error.message };
  return { success: true, message: `${rowIds.length} Soal berhasil dihapus!` };
}

export async function getHasilLengkap(): Promise<{ success: boolean; data: HasilItem[]; message?: string }> {
  const client = ensureClient();
  const { data, error } = await fetchAllRows((from, to) =>
    client.from('hasil').select('*').order('waktu_selesai', { ascending: false }).range(from, to)
  );
  if (error) return { success: false, data: [], message: error.message };

  const mapped: HasilItem[] = (data || []).map((row: Record<string, unknown>) => ({
    nis: String(row.nis),
    nama: String(row.nama || '-'),
    kelas: String(row.kelas || '-'),
    tingkat: String(row.tingkat || '-'),
    idMapel: String(row.id_mapel),
    skor: String(row.skor ?? 0),
    waktu: formatDateTimeLocal(String(row.waktu_selesai || '')),
    jawabanList: Array.isArray(row.jawaban_detail) ? row.jawaban_detail.map((x) => String(x)) : [],
  }));
  return { success: true, data: mapped };
}

export async function getDaftarSusulanData(): Promise<{
  success: boolean;
  data: SusulanItem[];
  kelasList: string[];
  message?: string;
}> {
  const client = ensureClient();
  await client.rpc('sync_jadwal_ujian_otomatis');
  const [siswaRes, mapelRes, hasilRes] = await Promise.all([
    fetchAllRows((from, to) => client.from('siswa').select('nis, nama, kelas, tingkat').range(from, to)),
    client.from('mapel').select('id_mapel, nama_mapel, tingkat, status_aktif'),
    fetchAllRows((from, to) => client.from('hasil').select('nis, id_mapel').range(from, to)),
  ]);
  if (siswaRes.error) return { success: false, data: [], kelasList: [], message: siswaRes.error.message };

  const doneSet = new Set<string>();
  (hasilRes.data || []).forEach((h: Record<string, unknown>) => {
    doneSet.add(`${h.nis}::${h.id_mapel}`);
  });

  const kelasSet = new Set<string>();
  const siswaList = (siswaRes.data || []).map((s: Record<string, unknown>) => {
    const kls = String(s.kelas || '');
    if (kls) kelasSet.add(kls);
    return {
      nis: String(s.nis),
      nama: String(s.nama),
      kelas: kls,
      tingkat: String(s.tingkat),
    };
  });

  const susulan: SusulanItem[] = [];
  (mapelRes.data || []).forEach((m: Record<string, unknown>) => {
    const idM = String(m.id_mapel);
    const namaM = String(m.nama_mapel);
    const tingkatM = String(m.tingkat);
    const statusM = String(m.status_aktif);
    siswaList.forEach((s) => {
      if (s.tingkat === tingkatM && !doneSet.has(`${s.nis}::${idM}`)) {
        susulan.push({
          nis: s.nis,
          nama: s.nama,
          tingkat: s.tingkat,
          kelas: s.kelas,
          idMapel: idM,
          namaMapel: namaM,
          statusMapel: statusM,
        });
      }
    });
  });

  susulan.sort((a, b) => {
    const tc = a.tingkat.localeCompare(b.tingkat, undefined, { numeric: true });
    if (tc !== 0) return tc;
    const kc = a.kelas.localeCompare(b.kelas);
    if (kc !== 0) return kc;
    const nc = a.nama.localeCompare(b.nama);
    if (nc !== 0) return nc;
    return a.namaMapel.localeCompare(b.namaMapel);
  });

  return { success: true, data: susulan, kelasList: Array.from(kelasSet).sort() };
}

export async function saveGlobalConfig(cfg: AppConfig): Promise<{ success: boolean; message: string }> {
  const client = ensureClient();
  const { error } = await client
    .from('config')
    .upsert({
      id: 1,
      nama_sekolah: cfg.namaSekolah.trim(),
      judul_kegiatan: cfg.judulKegiatan.trim(),
      logo_id: cfg.logoId || '',
      anti_cheat: cfg.antiCheat,
      fullscreen: cfg.fullscreen,
      tampil_nilai: cfg.tampilNilai,
      auto_submit_exit: cfg.autoSubmitExit,
      google_site_id: (cfg.googleSiteId || '').trim(),
      google_site_url: (cfg.googleSiteUrl || '').trim(),
      updated_at: new Date().toISOString(),
    });
  if (error) return { success: false, message: error.message };
  return { success: true, message: 'Pengaturan global, keamanan, dan konfigurasi Google Sites berhasil disimpan!' };
}

export async function getStudentWorkspace(
  nis: string,
  tingkat: string
): Promise<{ success: boolean; mapel: StudentMapelItem[]; config: AppConfig; message?: string }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('get_student_workspace', {
    p_nis: nis,
    p_tingkat: tingkat,
  });
  if (error) return { success: false, mapel: [], config: DEFAULT_CONFIG, message: error.message };
  return data as { success: boolean; mapel: StudentMapelItem[]; config: AppConfig; message?: string };
}

export async function getExamQuestions(
  nis: string,
  idMapel: string
): Promise<{ success: boolean; namaMapel?: string; durasiDetik?: number; soal?: ExamSoalItem[]; message?: string }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('get_exam_questions', {
    p_nis: nis,
    p_id_mapel: idMapel,
  });
  if (error) return { success: false, message: error.message };
  return data as {
    success: boolean;
    namaMapel?: string;
    durasiDetik?: number;
    soal?: ExamSoalItem[];
    message?: string;
  };
}

export async function submitExamAnswers(
  nis: string,
  idMapel: string,
  jawabanObj: Record<string, string>
): Promise<{
  success: boolean;
  alreadySubmitted?: boolean;
  retryable?: boolean;
  skor?: number;
  message?: string;
}> {
  const client = ensureClient();
  const { data, error } = await client.rpc('submit_exam_answers', {
    p_nis: nis,
    p_id_mapel: idMapel,
    p_jawaban: jawabanObj,
  });
  if (error) {
    return { success: false, retryable: true, message: error.message };
  }
  return data as {
    success: boolean;
    alreadySubmitted?: boolean;
    retryable?: boolean;
    skor?: number;
    message?: string;
  };
}

export async function catatPelanggaran(
  nis: string
): Promise<{ success: boolean; count: number; isBlokir: boolean }> {
  const client = ensureClient();
  const { data, error } = await client.rpc('catat_pelanggaran_siswa', { p_nis: nis });
  if (error) return { success: false, count: 0, isBlokir: false };
  return data as { success: boolean; count: number; isBlokir: boolean };
}

export async function syncGoogleSitePages(
  siteUrl: string,
  accessToken: string
): Promise<{ success: boolean; syncedCount?: number; pages?: GoogleSitePageItem[]; message: string }> {
  const res = await fetch('/api/google-sites/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ siteUrl }),
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, message: data.message || 'Gagal sinkronisasi halaman Google Sites.' };
  }
  return data;
}

export async function importSoalFromGoogleSitePage(
  pageId: string,
  targetMapelId: string,
  targetTingkat: string,
  accessToken: string
): Promise<{ success: boolean; importedCount?: number; message: string }> {
  const res = await fetch('/api/google-sites/import-soal', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ pageId, targetMapelId, targetTingkat }),
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, message: data.message || 'Gagal mengimpor soal dari halaman Google Sites.' };
  }
  return data;
}
