import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  ListChecks,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { SetupGuideTab } from './SetupGuideModal';
import type {
  AppConfig,
  GoogleSitePageItem,
  HasilItem,
  MapelItem,
  SusulanItem,
  TingkatItem,
} from '../types/cbt';
import {
  getDaftarSusulanData,
  getHasilLengkap,
  importSoalFromGoogleSitePage,
  saveGlobalConfig,
  syncGoogleSitePages,
  uploadImageAsset,
} from '../lib/cbtApi';
import {
  exportHasilCsv,
  exportSusulanExcelFile,
  exportSusulanPdfFile,
  showMewahNotif,
  showToast,
} from '../lib/exportHelpers';

interface AdminHasilProps {
  mapel: MapelItem[];
  tingkat: TingkatItem[];
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function AdminHasilView({ mapel, tingkat, onSetLoading }: AdminHasilProps) {
  const [hasilList, setHasilList] = useState<HasilItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMapel, setFilterMapel] = useState('');
  const [filterTingkat, setFilterTingkat] = useState('');
  const [filterKelas, setFilterKelas] = useState('');

  const loadHasil = async (showSpinner = false) => {
    if (showSpinner) onSetLoading(true, 'Memuat Hasil Ujian...');
    try {
      const res = await getHasilLengkap();
      if (res.success) {
        setHasilList(res.data);
      } else if (res.message) {
        showToast(res.message, 'error');
      }
    } finally {
      if (showSpinner) onSetLoading(false);
    }
  };

  useEffect(() => {
    void loadHasil(false);
  }, []);

  const kelasOptions = useMemo(() => {
    const set = new Set<string>();
    hasilList.forEach((h) => {
      if (!filterTingkat || h.tingkat === filterTingkat) {
        if (h.kelas) set.add(h.kelas);
      }
    });
    return Array.from(set).sort();
  }, [hasilList, filterTingkat]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hasilList.filter(
      (h) =>
        (!filterMapel || h.idMapel === filterMapel) &&
        (!filterTingkat || h.tingkat === filterTingkat) &&
        (!filterKelas || h.kelas === filterKelas) &&
        (!q || h.nama.toLowerCase().includes(q) || h.nis.toLowerCase().includes(q))
    );
  }, [hasilList, filterMapel, filterTingkat, filterKelas, searchQuery]);

  const maxSoal = useMemo(() => {
    let m = 0;
    filtered.forEach((item) => {
      if (item.jawabanList.length > m) m = item.jawabanList.length;
    });
    return m;
  }, [filtered]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-6 border-b border-slate-200 flex flex-wrap justify-between items-center gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Rekapitulasi & Analisis Nilai Ujian</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Daftar hasil pengerjaan siswa beserta rincian jawaban per nomor soal secara real-time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadHasil(true)}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Data
          </button>
          <button
            type="button"
            onClick={() => exportHasilCsv(filtered, filterMapel)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari Nama / NIS..."
          className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
        />
        <select
          value={filterMapel}
          onChange={(e) => setFilterMapel(e.target.value)}
          className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Semua Mata Pelajaran</option>
          {mapel.map((m) => (
            <option key={m.idMapel} value={m.idMapel}>
              {m.namaMapel} ({m.idMapel})
            </option>
          ))}
        </select>
        <select
          value={filterTingkat}
          onChange={(e) => {
            setFilterTingkat(e.target.value);
            setFilterKelas('');
          }}
          className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Semua Tingkat</option>
          {tingkat.map((t) => (
            <option key={t.idTingkat} value={t.idTingkat}>
              {t.namaTingkat}
            </option>
          ))}
        </select>
        <select
          value={filterKelas}
          onChange={(e) => setFilterKelas(e.target.value)}
          className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Semua Kelas</option>
          {kelasOptions.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto cbt-scroll">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold tracking-wider">
              <th className="p-3.5 whitespace-nowrap">NIS</th>
              <th className="p-3.5 whitespace-nowrap">Nama Siswa</th>
              <th className="p-3.5 whitespace-nowrap">Kelas</th>
              <th className="p-3.5 whitespace-nowrap">Tingkat</th>
              <th className="p-3.5 whitespace-nowrap">ID Mapel</th>
              <th className="p-3.5 whitespace-nowrap text-center">Skor</th>
              <th className="p-3.5 whitespace-nowrap">Waktu Selesai</th>
              {Array.from({ length: maxSoal }, (_, idx) => (
                <th key={idx} className="p-3.5 whitespace-nowrap text-center">
                  Soal {idx + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7 + maxSoal} className="p-8 text-center text-slate-400">
                  Belum ada hasil ujian yang sesuai filter.
                </td>
              </tr>
            ) : (
              filtered.map((item, idx) => (
                <tr key={`${item.nis}-${item.idMapel}-${idx}`} className="hover:bg-slate-50/80">
                  <td className="p-3.5 font-mono font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                    {item.nis}
                  </td>
                  <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">{item.nama}</td>
                  <td className="p-3.5 text-slate-600 whitespace-nowrap">{item.kelas}</td>
                  <td className="p-3.5 text-slate-600 whitespace-nowrap tabular-nums">{item.tingkat}</td>
                  <td className="p-3.5 font-mono text-blue-700 font-semibold whitespace-nowrap">{item.idMapel}</td>
                  <td className="p-3.5 text-center font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                    {item.skor}
                  </td>
                  <td className="p-3.5 text-slate-500 whitespace-nowrap tabular-nums">
                    {item.waktu ? item.waktu.replace('T', ' ') : '-'}
                  </td>
                  {Array.from({ length: maxSoal }, (_, qIdx) => (
                    <td
                      key={qIdx}
                      className="p-3.5 text-center font-mono text-slate-600 max-w-[160px] truncate"
                      title={item.jawabanList[qIdx] || '-'}
                    >
                      {item.jawabanList[qIdx] || '-'}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface AdminSusulanProps {
  config: AppConfig;
  mapel: MapelItem[];
  tingkat: TingkatItem[];
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function AdminSusulanView({ config, mapel, tingkat, onSetLoading }: AdminSusulanProps) {
  const [susulanList, setSusulanList] = useState<SusulanItem[]>([]);
  const [filterMapel, setFilterMapel] = useState('');
  const [filterTingkat, setFilterTingkat] = useState('');
  const [filterKelas, setFilterKelas] = useState('');

  const loadSusulan = async (showSpinner = false) => {
    if (showSpinner) onSetLoading(true, 'Menghitung Daftar Susulan...');
    try {
      const res = await getDaftarSusulanData();
      if (res.success) {
        setSusulanList(res.data);
      } else if (res.message) {
        showToast(res.message, 'error');
      }
    } finally {
      if (showSpinner) onSetLoading(false);
    }
  };

  useEffect(() => {
    void loadSusulan(false);
  }, []);

  const kelasOptions = useMemo(() => {
    const set = new Set<string>();
    susulanList.forEach((s) => {
      if (!filterTingkat || s.tingkat === filterTingkat) {
        if (s.kelas) set.add(s.kelas);
      }
    });
    return Array.from(set).sort();
  }, [susulanList, filterTingkat]);

  const filtered = useMemo(() => {
    return susulanList.filter(
      (s) =>
        (!filterMapel || s.idMapel === filterMapel) &&
        (!filterTingkat || s.tingkat === filterTingkat) &&
        (!filterKelas || s.kelas === filterKelas)
    );
  }, [susulanList, filterMapel, filterTingkat, filterKelas]);

  const filterLabels = useMemo(() => {
    const foundM = mapel.find((m) => m.idMapel === filterMapel);
    const foundT = tingkat.find((t) => t.idTingkat === filterTingkat);
    return {
      mapelLabel: foundM ? foundM.namaMapel : 'Semua Mapel',
      tingkatLabel: foundT ? foundT.namaTingkat : 'Semua Tingkat',
      kelasLabel: filterKelas || 'Semua Kelas',
    };
  }, [mapel, tingkat, filterMapel, filterTingkat, filterKelas]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-6 border-b border-slate-200 flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="text-base font-bold text-slate-900">Daftar Peserta Susulan Ujian</h3>
            <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg tabular-nums">
              {filtered.length} Siswa
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Peserta terdaftar sesuai tingkat yang belum memiliki riwayat penyelesaian pada mata pelajaran terkait.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSusulan(true)}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => exportSusulanExcelFile(filtered, config, filterLabels)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => exportSusulanPdfFile(filtered, config, filterLabels)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3">
        <select
          value={filterMapel}
          onChange={(e) => setFilterMapel(e.target.value)}
          className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Semua Mata Pelajaran</option>
          {mapel.map((m) => (
            <option key={m.idMapel} value={m.idMapel}>
              {m.namaMapel} ({m.idMapel})
            </option>
          ))}
        </select>
        <select
          value={filterTingkat}
          onChange={(e) => {
            setFilterTingkat(e.target.value);
            setFilterKelas('');
          }}
          className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Semua Tingkat</option>
          {tingkat.map((t) => (
            <option key={t.idTingkat} value={t.idTingkat}>
              {t.namaTingkat}
            </option>
          ))}
        </select>
        <select
          value={filterKelas}
          onChange={(e) => setFilterKelas(e.target.value)}
          className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Semua Kelas</option>
          {kelasOptions.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto cbt-scroll">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold tracking-wider">
              <th className="p-3.5 w-12 text-center">No</th>
              <th className="p-3.5">NIS</th>
              <th className="p-3.5">Nama Siswa</th>
              <th className="p-3.5">Tingkat</th>
              <th className="p-3.5">Kelas</th>
              <th className="p-3.5">Mata Pelajaran</th>
              <th className="p-3.5">Status Mapel</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-400">
                  Semua peserta pada filter ini telah menyelesaikan ujian.
                </td>
              </tr>
            ) : (
              filtered.map((item, idx) => (
                <tr key={`${item.nis}-${item.idMapel}`} className="hover:bg-slate-50/80">
                  <td className="p-3.5 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                  <td className="p-3.5 font-mono font-semibold text-slate-700 tabular-nums">{item.nis}</td>
                  <td className="p-3.5 font-bold text-slate-900">{item.nama}</td>
                  <td className="p-3.5 text-slate-600 tabular-nums">{item.tingkat}</td>
                  <td className="p-3.5 text-slate-600">{item.kelas}</td>
                  <td className="p-3.5 font-semibold text-blue-700">
                    {item.namaMapel} ({item.idMapel})
                  </td>
                  <td className="p-3.5 font-semibold text-slate-600">{item.statusMapel}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface AdminPengaturanProps {
  config: AppConfig;
  mapel: MapelItem[];
  tingkat: TingkatItem[];
  googleSitePages: GoogleSitePageItem[];
  accessToken?: string;
  onReload: () => void;
  onConfigSaved: (cfg: AppConfig) => void;
  onOpenSetupGuide: (tab: SetupGuideTab) => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function AdminPengaturanView({
  config,
  mapel,
  tingkat,
  googleSitePages,
  accessToken,
  onReload,
  onConfigSaved,
  onOpenSetupGuide,
  onSetLoading,
}: AdminPengaturanProps) {
  const [form, setForm] = useState<AppConfig>(config);
  const [siteTargetInput, setSiteTargetInput] = useState(
    config.googleSiteUrl || ''
  );
  const [importTargetMapel, setImportTargetMapel] = useState(mapel[0]?.idMapel || '');
  const [importTargetTingkat, setImportTargetTingkat] = useState(tingkat[0]?.idTingkat || '10');
  const [logoUploadMsg, setLogoUploadMsg] = useState('');

  useEffect(() => {
    setForm(config);
    setSiteTargetInput(config.googleSiteUrl || '');
  }, [config]);

  useEffect(() => {
    if (!importTargetMapel && mapel.length > 0) {
      setImportTargetMapel(mapel[0].idMapel);
      setImportTargetTingkat(mapel[0].tingkat);
    }
  }, [mapel, importTargetMapel]);

  const handleUploadLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploadMsg('Mengunggah logo ke Supabase Storage...');
    try {
      const res = await uploadImageAsset(file, 'logo', 'LOGO', 'sekolah');
      setForm((prev) => ({ ...prev, logoId: res.url }));
      setLogoUploadMsg('');
      showToast('Logo Sekolah Diperbarui', 'success', 'Tersimpan di Supabase Storage');
    } catch (err) {
      setLogoUploadMsg(err instanceof Error ? err.message : 'Gagal unggah logo.');
      showToast('Gagal Unggah Logo', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    onSetLoading(true, 'Menyimpan Pengaturan...');
    const res = await saveGlobalConfig(form);
    onSetLoading(false);
    if (res.success) {
      onConfigSaved(form);
      showMewahNotif('Pengaturan Berhasil Disimpan', res.message, 'success', {
        badge: form.namaSekolah || 'Konfigurasi Global',
      });
      onReload();
    } else {
      showMewahNotif('Gagal Menyimpan', res.message, 'error');
    }
  };

  const handleSyncGoogleSites = async () => {
    if (!accessToken) {
      showMewahNotif('Sesi Admin Tidak Ditemukan', 'Silakan login ulang sebagai Administrator.', 'warning');
      return;
    }
    const target = siteTargetInput.trim() || form.googleSiteUrl || '';
    if (!target) {
      showMewahNotif(
        'URL Google Sites Kosong',
        'Masukkan alamat Google Sites Anda (contoh: https://sites.google.com/view/cbtsekolah) terlebih dahulu.',
        'warning'
      );
      return;
    }
    onSetLoading(true, 'Menyinkronkan Halaman Google Sites ke Supabase...');
    const res = await syncGoogleSitePages(target, accessToken);
    onSetLoading(false);
    if (res.success) {
      showMewahNotif('Sinkronisasi Google Sites Selesai', res.message, 'success', {
        badge: 'Google Sites Sync',
      });
      onReload();
    } else {
      showMewahNotif('Sinkronisasi Gagal', res.message, 'error');
    }
  };

  const handleImportPageSoal = async (page: GoogleSitePageItem) => {
    if (!accessToken) {
      showMewahNotif('Sesi Admin Tidak Ditemukan', 'Silakan login ulang sebagai Administrator.', 'warning');
      return;
    }
    if (!importTargetMapel) {
      showMewahNotif('Pilih Mapel Tujuan', 'Tambahkan atau pilih mata pelajaran tujuan terlebih dahulu.', 'warning');
      return;
    }
    onSetLoading(true, 'Mengimpor Soal dari Halaman Google Sites...');
    const res = await importSoalFromGoogleSitePage(
      page.page_id,
      importTargetMapel,
      importTargetTingkat,
      accessToken
    );
    onSetLoading(false);
    if (res.success) {
      showMewahNotif('Impor Soal Berhasil!', res.message, 'success', {
        badge: `Mapel ${importTargetMapel}`,
      });
      onReload();
    } else {
      showMewahNotif('Impor Gagal', res.message, 'warning');
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveConfig}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"
      >
        <div className="flex flex-wrap justify-between items-center gap-4 border-b border-slate-100 pb-4">
          <h3 className="text-base font-bold text-slate-900">Pengaturan Identitas &amp; Keamanan Ujian</h3>
          <button
            type="submit"
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap shrink-0"
          >
            Simpan Pengaturan
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Sekolah / Instansi</label>
            <input
              type="text"
              value={form.namaSekolah}
              onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Judul Kegiatan Ujian</label>
            <input
              type="text"
              value={form.judulKegiatan}
              onChange={(e) => setForm({ ...form, judulKegiatan: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Proteksi Anti-Cheat</label>
              <select
                value={form.antiCheat}
                onChange={(e) => setForm({ ...form, antiCheat: e.target.value as 'On' | 'Off' })}
                className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs font-semibold"
              >
                <option value="On">On (Aktif)</option>
                <option value="Off">Off (Nonaktif)</option>
              </select>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Wajib Fullscreen</label>
              <select
                value={form.fullscreen}
                onChange={(e) => setForm({ ...form, fullscreen: e.target.value as 'On' | 'Off' })}
                className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs font-semibold"
              >
                <option value="On">On (Aktif)</option>
                <option value="Off">Off (Nonaktif)</option>
              </select>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Auto-Submit Saat Keluar</label>
              <select
                value={form.autoSubmitExit}
                onChange={(e) => setForm({ ...form, autoSubmitExit: e.target.value as 'On' | 'Off' })}
                className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs font-semibold"
              >
                <option value="On">On (Kirim Otomatis)</option>
                <option value="Off">Off (Peringatan 3x)</option>
              </select>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Tampilkan Nilai ke Siswa</label>
              <select
                value={form.tampilNilai}
                onChange={(e) => setForm({ ...form, tampilNilai: e.target.value as 'On' | 'Off' })}
                className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs font-semibold"
              >
                <option value="Off">Off (Sembunyikan)</option>
                <option value="On">On (Tampilkan)</option>
              </select>
            </div>
          </div>

          <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Logo Sekolah (URL / Upload Storage)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={form.logoId}
                  onChange={(e) => setForm({ ...form, logoId: e.target.value })}
                  placeholder="https://..."
                  className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                />
                <label className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Logo
                  <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                </label>
              </div>
              {logoUploadMsg && <p className="text-[11px] text-blue-600 mt-1 font-medium">{logoUploadMsg}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Slug / ID Google Sites</label>
                <input
                  type="text"
                  value={form.googleSiteId || ''}
                  onChange={(e) => setForm({ ...form, googleSiteId: e.target.value })}
                  placeholder="Contoh: view/cbt-smkbp"
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">URL Google Sites</label>
                <input
                  type="text"
                  value={form.googleSiteUrl || ''}
                  onChange={(e) => setForm({ ...form, googleSiteUrl: e.target.value })}
                  placeholder="https://sites.google.com/view/cbtsekolah"
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap justify-between items-center gap-4 border-b border-slate-100 pb-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-600" />
            Integrasi Google Sites &amp; Sinkronisasi Halaman
          </h3>
          {config.googleSiteLastSync && (
            <span className="text-xs text-slate-500 font-medium tabular-nums">
              {new Date(config.googleSiteLastSync).toLocaleString('id-ID')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={siteTargetInput}
            onChange={(e) => setSiteTargetInput(e.target.value)}
            placeholder="Masukkan URL https://sites.google.com/view/cbtsekolah"
            className="flex-1 min-w-[260px] px-4 py-2.5 border border-slate-300 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="button"
            onClick={handleSyncGoogleSites}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sinkronkan Google Sites
          </button>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-700">Target Impor Soal dari Halaman:</span>
          <select
            value={importTargetMapel}
            onChange={(e) => {
              setImportTargetMapel(e.target.value);
              const found = mapel.find((m) => m.idMapel === e.target.value);
              if (found) setImportTargetTingkat(found.tingkat);
            }}
            className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs font-semibold"
          >
            <option value="">-- Pilih Mapel Tujuan --</option>
            {mapel.map((m) => (
              <option key={m.idMapel} value={m.idMapel}>
                {m.namaMapel} ({m.idMapel})
              </option>
            ))}
          </select>
          <select
            value={importTargetTingkat}
            onChange={(e) => setImportTargetTingkat(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs font-semibold"
          >
            {tingkat.map((t) => (
              <option key={t.idTingkat} value={t.idTingkat}>
                {t.namaTingkat}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold">
                <th className="p-3.5">Judul Halaman Google Sites</th>
                <th className="p-3.5">URL Halaman</th>
                <th className="p-3.5">Disinkronkan</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {googleSitePages.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-400">
                    Belum ada halaman Google Sites tersinkronisasi.
                  </td>
                </tr>
              ) : (
                googleSitePages.map((page) => (
                  <tr key={page.page_id} className="hover:bg-slate-50/80">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{page.title}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{page.excerpt}</div>
                    </td>
                    <td className="p-3.5 text-slate-600 max-w-[200px] truncate font-mono text-[11px]">
                      {page.url || '-'}
                    </td>
                    <td className="p-3.5 text-slate-500 whitespace-nowrap tabular-nums">
                      {page.synced_at ? new Date(page.synced_at).toLocaleDateString('id-ID') : '-'}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {page.url && (
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold rounded-lg inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Buka
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleImportPageSoal(page)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                        >
                          Impor Soal
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <h3 className="text-base font-bold text-slate-900">Berkas Setup Supabase &amp; Embed Google Sites</h3>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSetupGuide('wizard')}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ListChecks className="w-3.5 h-3.5" />
            Wizard 1-Klik Copy-Paste
          </button>
          <button
            type="button"
            onClick={() => onOpenSetupGuide('sql')}
            className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5 text-blue-600" />
            Lihat SQL Supabase
          </button>
          <button
            type="button"
            onClick={() => onOpenSetupGuide('googlesites')}
            className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5 text-indigo-600" />
            Lihat HTML Google Sites
          </button>
          <button
            type="button"
            onClick={() => onOpenSetupGuide('lokasi')}
            className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5 text-emerald-600" />
            Lokasi Kode &amp; API Key
          </button>
          <button
            type="button"
            onClick={() => onOpenSetupGuide('tutorial')}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Buka Tutorial Lengkap
          </button>
        </div>
      </div>
    </div>
  );
}
