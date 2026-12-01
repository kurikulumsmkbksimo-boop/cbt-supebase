export type UserRole = 'admin' | 'siswa';

export interface AppConfig {
  namaSekolah: string;
  judulKegiatan: string;
  logoId: string;
  antiCheat: 'On' | 'Off';
  fullscreen: 'On' | 'Off';
  tampilNilai: 'On' | 'Off';
  autoSubmitExit: 'On' | 'Off';
  googleSiteId?: string;
  googleSiteUrl?: string;
  googleSiteLastSync?: string;
}

export interface TingkatItem {
  idTingkat: string;
  namaTingkat: string;
  urutan: number;
  status: 'Aktif' | 'Tidak Aktif';
}

export interface SiswaItem {
  nis: string;
  nama: string;
  kelas: string;
  tingkat: string;
  konsentrasi: string;
  statusBlokir: string;
  pelanggaran: string;
}

export interface MapelItem {
  idMapel: string;
  namaMapel: string;
  tingkat: string;
  jadwal: string;
  jadwalSelesai: string;
  durasi: string;
  acakSoal: 'Acak' | 'Tidak';
  statusAktif: 'Aktif' | 'Tidak Aktif';
  autoJadwal: 'Manual' | 'Otomatis';
  jumlahSoal?: number;
}

export type SoalTipe =
  | 'Pilihan Ganda'
  | 'PG Kompleks'
  | 'PG Kompleks Benar/Salah'
  | 'Menjodohkan'
  | 'Essay';

export interface SoalItem {
  rowIndex: number;
  noUrut: string;
  idMapel: string;
  tingkat: string;
  tipe: SoalTipe | string;
  pertanyaan: string;
  opsi: string;
  kunci: string;
  bobot: string;
  gambar: string;
}

export interface ExamSoalItem {
  indexInternal: number;
  noUrut: string;
  tipe: string;
  pertanyaan: string;
  opsi: string;
  gambar: string;
}

export interface HasilItem {
  nis: string;
  nama: string;
  kelas: string;
  tingkat: string;
  idMapel: string;
  skor: string;
  waktu: string;
  jawabanList: string[];
}

export interface SusulanItem {
  nis: string;
  nama: string;
  tingkat: string;
  kelas: string;
  idMapel: string;
  namaMapel: string;
  statusMapel: string;
}

export interface AnalyticsBucketTingkat {
  tingkat: string;
  namaTingkat: string;
  jumlah: number;
  rataRata: number;
  tertinggi: number;
  terendah: number;
}

export interface AnalyticsBucketMapel {
  idMapel: string;
  namaMapel: string;
  tingkat: string;
  jumlah: number;
  rataRata: number;
  tertinggi: number;
  terendah: number;
}

export interface DashboardAnalytics {
  perTingkat: AnalyticsBucketTingkat[];
  perMapel: AnalyticsBucketMapel[];
}

export interface AdminStats {
  totalSiswa: number;
  totalMapel: number;
  mapelAktif: number;
  totalSoal: number;
  totalKelas: number;
  totalTingkat: number;
}

export interface GoogleSitePageItem {
  id: number;
  page_id: string;
  site_url: string;
  title: string;
  url: string;
  content_html: string;
  excerpt: string;
  synced_at: string;
}

export interface StudentMapelItem {
  idMapel: string;
  namaMapel: string;
  durasi: string;
  jadwal: string;
  jadwalSelesai: string;
  autoJadwal: string;
  sudahDikerjakan: boolean;
  skor: string;
}

export interface AuthSession {
  role: UserRole;
  accessToken?: string;
  refreshToken?: string;
  userData: {
    id?: string;
    email?: string;
    nis?: string;
    nama: string;
    kelas?: string;
    tingkat?: string;
    konsentrasi?: string;
  };
}

export interface PendingSubmission {
  nis: string;
  idMapel: string;
  namaMapel: string;
  jawaban: Record<string, string>;
  createdAt: string;
}
