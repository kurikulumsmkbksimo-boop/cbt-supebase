import { useState, type ChangeEvent, type FormEvent } from 'react';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import type { MapelItem, SiswaItem, TingkatItem } from '../types/cbt';
import {
  deleteMapel,
  deleteSiswa,
  deleteTingkat,
  duplicateMapel,
  importSiswaMassal,
  resetBlokirSiswa,
  resetSemuaBlokirSiswa,
  syncJadwalOtomatis,
  upsertMapel,
  upsertSiswa,
  upsertTingkat,
} from '../lib/cbtApi';
import { downloadTemplateSiswaExcel, showMewahNotif, showToast } from '../lib/exportHelpers';

interface AdminTingkatProps {
  tingkat: TingkatItem[];
  onReload: () => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function AdminTingkatView({ tingkat, onReload, onSetLoading }: AdminTingkatProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [oldId, setOldId] = useState('');
  const [form, setForm] = useState<TingkatItem>({
    idTingkat: '',
    namaTingkat: '',
    urutan: 1,
    status: 'Aktif',
  });

  const openModal = (edit: boolean, item?: TingkatItem) => {
    setIsEdit(edit);
    if (edit && item) {
      setOldId(item.idTingkat);
      setForm({ ...item });
    } else {
      setOldId('');
      setForm({ idTingkat: '', namaTingkat: '', urutan: tingkat.length + 1, status: 'Aktif' });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    onSetLoading(true, 'Menyimpan & Menyinkronkan Tingkat...');
    const res = await upsertTingkat(form, isEdit, oldId);
    onSetLoading(false);
    if (res.success) {
      setModalOpen(false);
      showToast(
        isEdit ? 'Data Tingkat Diperbarui' : 'Tingkat Baru Ditambahkan',
        'success',
        `${form.namaTingkat} (${form.idTingkat})`
      );
      onReload();
    } else {
      showMewahNotif('Gagal Simpan Tingkat', res.message, 'error');
    }
  };

  const handleDelete = async (idTingkat: string) => {
    const confirm = await Swal.fire({
      title: `Hapus Tingkat ${idTingkat}?`,
      text: 'Sistem akan memeriksa keterkaitan tingkat ini dengan data Siswa, Mapel, Soal, dan Hasil.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Periksa & Hapus',
    });
    if (!confirm.isConfirmed) return;

    onSetLoading(true, 'Memeriksa Keterkaitan Data...');
    const check = await deleteTingkat(idTingkat, 'check', '');
    onSetLoading(false);

    if (check.success) {
      showToast(check.message, 'success');
      onReload();
      return;
    }

    if (check.requiresAction) {
      const others = tingkat.filter((t) => t.idTingkat !== idTingkat);
      const optionsHtml = others
        .map((t) => `<option value="${t.idTingkat}">${t.namaTingkat} (${t.idTingkat})</option>`)
        .join('');

      const act = await Swal.fire({
        title: 'Data Terkait Ditemukan!',
        html: `<div class="text-left text-xs space-y-3"><p class="text-slate-600">${check.message}</p><div><label class="block font-bold text-slate-700 mb-1">Pindahkan seluruh data terkait ke Tingkat lain:</label><select id="swal-reassign-tingkat" class="w-full p-2.5 border rounded-xl font-bold bg-slate-50">${optionsHtml || '<option value="">-- Tidak ada tingkat lain --</option>'}</select></div></div>`,
        icon: 'question',
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: 'Pindahkan & Hapus',
        denyButtonText: 'Hapus Semua Data Terkait',
        cancelButtonText: 'Batal',
        confirmButtonColor: '#2563eb',
        denyButtonColor: '#dc2626',
      });

      if (act.isConfirmed) {
        const repEl = document.getElementById('swal-reassign-tingkat') as HTMLSelectElement | null;
        const targetRep = repEl?.value || '';
        if (!targetRep) {
          showMewahNotif('Tidak Valid', 'Tambahkan tingkat pengganti terlebih dahulu.', 'error');
          return;
        }
        onSetLoading(true, 'Memindahkan Data & Menghapus Tingkat...');
        const rr = await deleteTingkat(idTingkat, 'reassign', targetRep);
        onSetLoading(false);
        if (rr.success) {
          showToast(rr.message, 'success');
          onReload();
        } else {
          showMewahNotif('Error', rr.message, 'error');
        }
      } else if (act.isDenied) {
        onSetLoading(true, 'Menghapus Tingkat & Data Terkait...');
        const rr = await deleteTingkat(idTingkat, 'cascade', '');
        onSetLoading(false);
        if (rr.success) {
          showToast(rr.message, 'success');
          onReload();
        } else {
          showMewahNotif('Error', rr.message, 'error');
        }
      }
    } else {
      showMewahNotif('Error', check.message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Manajemen Tingkat Kelas</h2>
          <p className="text-xs text-slate-500">
            Perubahan atau penghapusan tingkat otomatis disinkronkan ke Siswa, Mapel, Soal, dan Hasil.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(false)}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2.5 px-4 rounded-lg whitespace-nowrap shrink-0"
        >
          + Tingkat Baru
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700 text-xs font-bold border-b border-slate-200">
            <tr>
              <th className="p-4">ID Tingkat</th>
              <th className="p-4">Nama Tingkat</th>
              <th className="p-4 text-center">Urutan</th>
              <th className="p-4 text-center">Status</th>
              <th className="p-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {tingkat.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center p-6 text-slate-400">
                  Belum ada data tingkat.
                </td>
              </tr>
            ) : (
              tingkat.map((t) => (
                <tr key={t.idTingkat} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4 font-mono font-bold text-xs text-blue-600">{t.idTingkat}</td>
                  <td className="p-4 font-bold text-slate-800">{t.namaTingkat}</td>
                  <td className="p-4 text-center text-xs font-bold text-slate-500 tabular-nums">{t.urutan}</td>
                  <td className="p-4 text-center text-xs font-bold">
                    <span className={t.status === 'Aktif' ? 'text-emerald-700' : 'text-red-600'}>
                      {t.status}
                    </span>
                  </td>
                  <td className="p-4 text-center space-x-2">
                    <button
                      type="button"
                      onClick={() => openModal(true, t)}
                      className="bg-amber-500 hover:bg-amber-600 text-slate-900 text-xs font-bold px-3 py-1 rounded-lg"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(t.idTingkat)}
                      className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1 rounded-lg"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 fade-in">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {isEdit ? 'Edit Data Tingkat (Auto-Sinkronisasi)' : 'Tambah Tingkat Baru'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold text-slate-700">
              <div>
                <label className="block mb-1 text-slate-500">ID / Kode Tingkat (Misal: 10, 11, 12)</label>
                <input
                  type="text"
                  required
                  value={form.idTingkat}
                  onChange={(e) => setForm({ ...form, idTingkat: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Nama Tingkat</label>
                <input
                  type="text"
                  required
                  value={form.namaTingkat}
                  onChange={(e) => setForm({ ...form, namaTingkat: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-slate-500">Urutan Tampil</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.urutan}
                    onChange={(e) => setForm({ ...form, urutan: Number(e.target.value) || 1 })}
                    className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as 'Aktif' | 'Tidak Aktif' })
                    }
                    className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm bg-slate-50"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Tidak Aktif">Tidak Aktif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 rounded-xl text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface AdminSiswaProps {
  siswa: SiswaItem[];
  tingkat: TingkatItem[];
  onReload: () => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function AdminSiswaView({ siswa, tingkat, onReload, onSetLoading }: AdminSiswaProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [form, setForm] = useState({
    nis: '',
    nama: '',
    tingkat: tingkat[0]?.idTingkat || '10',
    kelas: '',
    konsentrasi: '',
  });

  const blockedCount = siswa.filter((s) => s.statusBlokir === 'Blokir').length;
  const filtered = siswa.filter(
    (s) =>
      s.nama.toLowerCase().includes(search.toLowerCase()) ||
      s.nis.toLowerCase().includes(search.toLowerCase())
  );

  const openModal = (edit: boolean, item?: SiswaItem) => {
    setIsEdit(edit);
    if (edit && item) {
      setForm({
        nis: item.nis,
        nama: item.nama,
        tingkat: item.tingkat,
        kelas: item.kelas,
        konsentrasi: item.konsentrasi,
      });
    } else {
      setForm({
        nis: '',
        nama: '',
        tingkat: tingkat.find((t) => t.status === 'Aktif')?.idTingkat || tingkat[0]?.idTingkat || '10',
        kelas: '',
        konsentrasi: '',
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    onSetLoading(true, 'Menyimpan Data Siswa...');
    const res = await upsertSiswa(form, isEdit);
    onSetLoading(false);
    if (res.success) {
      setModalOpen(false);
      showToast(
        isEdit ? 'Data Siswa Diperbarui' : 'Siswa Baru Ditambahkan',
        'success',
        `${form.nama} (${form.nis}) · ${form.kelas}`
      );
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleDelete = async (nis: string) => {
    const conf = await Swal.fire({
      title: 'Hapus Siswa?',
      text: `Data siswa ${nis} akan dihapus permanen!`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus',
    });
    if (!conf.isConfirmed) return;
    onSetLoading(true, 'Menghapus Siswa...');
    const res = await deleteSiswa(nis);
    onSetLoading(false);
    if (res.success) {
      showToast(res.message, 'success');
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleUnblock = async (nis: string) => {
    const conf = await Swal.fire({
      title: 'Reset / Buka Blokir Siswa?',
      text: 'Tindakan ini HANYA membuka blokir akun & mereset pelanggaran menjadi 0. Jawaban dan hasil ujian TIDAK dihapus.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Ya, Buka Blokir',
    });
    if (!conf.isConfirmed) return;
    onSetLoading(true, 'Membuka Blokir Siswa...');
    const res = await resetBlokirSiswa(nis);
    onSetLoading(false);
    if (res.success) {
      showToast(res.message, 'success');
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleUnblockAll = async () => {
    const conf = await Swal.fire({
      title: 'Reset All (Buka Semua Blokir)?',
      text: 'Semua akun siswa terblokir akan dibuka sekaligus dan pelanggaran direset ke 0 tanpa menghapus jawaban.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Ya, Buka Semua Blokir',
    });
    if (!conf.isConfirmed) return;
    onSetLoading(true, 'Membuka Blokir Seluruh Siswa...');
    const res = await resetSemuaBlokirSiswa();
    onSetLoading(false);
    if (res.success) {
      showMewahNotif('Reset All Berhasil', res.message, 'success', {
        badge: 'Semua Blokir Dibuka',
      });
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleImportExcel = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(new Uint8Array(ev.target?.result as ArrayBuffer), { type: 'array' });
        const targetSheetName =
          wb.SheetNames.find((n) => !/^panduan/i.test(n.trim())) || wb.SheetNames[0];
        const excelData = XLSX.utils.sheet_to_json(wb.Sheets[targetSheetName], {
          header: 1,
          defval: '',
        }) as unknown[][];

        if (!excelData || excelData.length < 2) {
          showMewahNotif('Data Kosong!', 'Pastikan file Excel memiliki baris header dan minimal 1 baris data siswa.', 'error');
          return;
        }

        // Deteksi otomatis baris header (mendukung jika ada judul di baris 1 atau kolom No di kolom A)
        let headerIdx = 0;
        for (let i = 0; i < Math.min(5, excelData.length); i++) {
          const cells = (excelData[i] || []).map((c) => String(c || '').trim().toLowerCase());
          if (cells.some((c) => ['nis', 'nisn', 'nomor induk', 'nama', 'nama siswa', 'nama lengkap'].includes(c))) {
            headerIdx = i;
            break;
          }
        }

        const headers = (excelData[headerIdx] || []).map((h) =>
          String(h || '')
            .trim()
            .toLowerCase()
            .replace(/[_-]+/g, ' ')
        );
        const findCol = (aliases: string[]) =>
          headers.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

        const iNo = findCol(['no', 'nomor', 'no urut']);
        const iNis = findCol(['nis', 'nisn', 'no induk', 'nomor induk']);
        const iNama = findCol(['nama lengkap', 'nama siswa', 'nama peserta', 'nama']);
        const iKelas = findCol(['nama kelas', 'rombel', 'kelas']);
        const iTingkat = findCol(['tingkat', 'jenjang', 'level']);
        const iJurusan = findCol(['konsentrasi keahlian', 'konsentrasi', 'kompetensi keahlian', 'jurusan', 'prodi']);

        const hasNamedHeaders = iNis !== -1 && iNama !== -1;
        const offset = !hasNamedHeaders && iNo === 0 ? 1 : 0;

        const formatted: Array<[string, string, string, string, string]> = [];
        excelData.slice(headerIdx + 1).forEach((row) => {
          if (!row || !row.length) return;
          const nis = String(row[hasNamedHeaders ? iNis : offset] ?? '').trim();
          const nama = String(row[hasNamedHeaders ? iNama : offset + 1] ?? '').trim();
          if (!nis || !nama) return;
          const kelas = String((hasNamedHeaders ? (iKelas !== -1 ? row[iKelas] : '') : row[offset + 2]) ?? '').trim();
          const tingkatVal = String((hasNamedHeaders ? (iTingkat !== -1 ? row[iTingkat] : '') : row[offset + 3]) ?? '').trim();
          const jurusan = String((hasNamedHeaders ? (iJurusan !== -1 ? row[iJurusan] : '') : row[offset + 4]) ?? '').trim();
          formatted.push([nis, nama, kelas, tingkatVal, jurusan]);
        });

        if (!formatted.length) {
          showMewahNotif(
            'Data Kosong!',
            'Pastikan kolom NIS dan Nama terisi sesuai template (contoh kolom: NIS, Nama, Kelas, Tingkat, Konsentrasi_Keahlian).',
            'error'
          );
          return;
        }

        const sampleHtml = formatted
          .slice(0, 3)
          .map(
            (r) =>
              `<div class="text-[11px] font-mono bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200 truncate">${r[0]} · ${r[1]} · ${r[2] || '-'} · Tingkat ${r[3] || '(auto)'}</div>`
          )
          .join('');

        const conf = await Swal.fire({
          title: 'Konfirmasi Import Siswa',
          html: `<div class="text-left space-y-2"><p class="text-sm text-slate-700">Terdeteksi <b>${formatted.length}</b> data siswa siap diimpor ke Supabase:</p>${sampleHtml}${formatted.length > 3 ? `<div class="text-[11px] text-slate-400">...dan ${formatted.length - 3} siswa lainnya.</div>` : ''}</div>`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonColor: '#2563eb',
          confirmButtonText: 'Ya, Import Sekarang',
        });
        if (!conf.isConfirmed) return;

        onSetLoading(true, `Mengimpor 0 / ${formatted.length} Data Siswa ke Supabase...`);
        const res = await importSiswaMassal(formatted, (done, total) => {
          const pct = total > 0 ? Math.round((done / total) * 100) : 0;
          onSetLoading(true, `Mengimpor Siswa: ${done} / ${total} (${pct}%)...`);
        });
        onSetLoading(false);
        if (res.success) {
          showMewahNotif('Import Siswa Berhasil!', res.message, 'success', {
            badge: `${formatted.length.toLocaleString('id-ID')} Siswa Tersimpan`,
          });
          onReload();
        } else {
          showMewahNotif('Gagal Import', res.message, 'error');
        }
      } catch (err) {
        onSetLoading(false);
        showMewahNotif(
          'File Tidak Valid!',
          err instanceof Error ? err.message : 'Gunakan format .xlsx, .xls, atau .csv sesuai template.',
          'error'
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari Nama / NIS Siswa..."
          className="px-4 py-2 border border-slate-300 rounded-lg text-sm w-full lg:w-64 outline-none focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex gap-2 flex-wrap items-center">
          <button
            type="button"
            onClick={downloadTemplateSiswaExcel}
            className="bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs py-2 px-3.5 rounded-lg whitespace-nowrap shrink-0"
          >
            Template Siswa
          </button>
          <label className="bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs py-2 px-3.5 rounded-lg cursor-pointer m-0 whitespace-nowrap shrink-0">
            Import Siswa (Excel)
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportExcel} />
          </label>
          <button
            type="button"
            onClick={handleUnblockAll}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2 px-4 rounded-lg whitespace-nowrap shrink-0"
          >
            {blockedCount > 0 ? `Reset All (${blockedCount} Terblokir)` : 'Reset All'}
          </button>
          <button
            type="button"
            onClick={() => openModal(false)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2 px-4 rounded-lg whitespace-nowrap shrink-0"
          >
            + Siswa Baru
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700 text-xs font-bold border-b border-slate-200">
            <tr>
              <th className="p-4">NIS</th>
              <th className="p-4">Nama Lengkap</th>
              <th className="p-4">Kelas</th>
              <th className="p-4">Jurusan</th>
              <th className="p-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center p-6 text-slate-400">
                  Belum ada data siswa.
                </td>
              </tr>
            ) : (
              filtered.map((s) => {
                const isBlocked = s.statusBlokir === 'Blokir';
                return (
                  <tr key={s.nis} className="hover:bg-slate-50 transition-colors">
                    <td className="p-4 font-mono font-bold text-xs tabular-nums">{s.nis}</td>
                    <td className="p-4 font-bold text-slate-800">
                      {s.nama}
                      {isBlocked && (
                        <span className="ml-2 text-xs font-bold text-red-600">· Terblokir</span>
                      )}
                      {!isBlocked && Number(s.pelanggaran) > 0 && (
                        <span className="ml-2 text-xs font-semibold text-amber-700">
                          · Pelanggaran: {s.pelanggaran}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-xs font-semibold text-slate-600">{s.kelas}</td>
                    <td className="p-4 text-xs font-semibold text-slate-500">{s.konsentrasi}</td>
                    <td className="p-4 text-center space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleUnblock(s.nis)}
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                          isBlocked
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-200 hover:bg-emerald-600 hover:text-white text-slate-700'
                        }`}
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal(true, s)}
                        className="bg-amber-500 hover:bg-amber-600 text-slate-900 text-xs font-bold px-2.5 py-1 rounded-lg"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(s.nis)}
                        className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-2.5 py-1 rounded-lg"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 fade-in">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {isEdit ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold text-slate-700">
              <div>
                <label className="block mb-1 text-slate-500">Nomor Induk Siswa (NIS)</label>
                <input
                  type="text"
                  required
                  readOnly={isEdit}
                  value={form.nis}
                  onChange={(e) => setForm({ ...form, nis: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Nama Lengkap Siswa</label>
                <input
                  type="text"
                  required
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Tingkat Kelas</label>
                <select
                  required
                  value={form.tingkat}
                  onChange={(e) => setForm({ ...form, tingkat: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm bg-slate-50"
                >
                  {tingkat
                    .filter((t) => t.status === 'Aktif')
                    .map((t) => (
                      <option key={t.idTingkat} value={t.idTingkat}>
                        {t.namaTingkat}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Nama Kelas (Misal: XII RPL 1)</label>
                <input
                  type="text"
                  required
                  value={form.kelas}
                  onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Konsentrasi Keahlian</label>
                <input
                  type="text"
                  required
                  value={form.konsentrasi}
                  onChange={(e) => setForm({ ...form, konsentrasi: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 rounded-xl text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface AdminMapelProps {
  mapel: MapelItem[];
  tingkat: TingkatItem[];
  onReload: () => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function AdminMapelView({ mapel, tingkat, onReload, onSetLoading }: AdminMapelProps) {
  const [search, setSearch] = useState('');
  const [filterTingkat, setFilterTingkat] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [form, setForm] = useState<MapelItem>({
    idMapel: '',
    namaMapel: '',
    tingkat: tingkat[0]?.idTingkat || '10',
    jadwal: '',
    jadwalSelesai: '',
    durasi: '60',
    acakSoal: 'Acak',
    statusAktif: 'Aktif',
    autoJadwal: 'Manual',
  });

  const filtered = mapel.filter(
    (m) =>
      (!filterTingkat || m.tingkat === filterTingkat) &&
      (m.namaMapel.toLowerCase().includes(search.toLowerCase()) ||
        m.idMapel.toLowerCase().includes(search.toLowerCase()))
  );

  const openModal = (edit: boolean, item?: MapelItem) => {
    setIsEdit(edit);
    if (edit && item) {
      setForm({ ...item });
    } else {
      setForm({
        idMapel: '',
        namaMapel: '',
        tingkat: tingkat.find((t) => t.status === 'Aktif')?.idTingkat || tingkat[0]?.idTingkat || '10',
        jadwal: '',
        jadwalSelesai: '',
        durasi: '60',
        acakSoal: 'Acak',
        statusAktif: 'Aktif',
        autoJadwal: 'Manual',
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    onSetLoading(true, 'Menyimpan Data Mapel...');
    const res = await upsertMapel(form, isEdit);
    onSetLoading(false);
    if (res.success) {
      setModalOpen(false);
      showToast(
        isEdit ? 'Mata Pelajaran Diperbarui' : 'Mapel Baru Ditambahkan',
        'success',
        `${form.namaMapel} (${form.idMapel})`
      );
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleSyncJadwal = async () => {
    onSetLoading(true, 'Menyinkronkan Jadwal Otomatis...');
    const res = await syncJadwalOtomatis();
    onSetLoading(false);
    if (res.success) {
      showToast('Jadwal Ujian Tersinkron', 'success', res.message || 'Status jadwal diperbarui');
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleDelete = async (idMapel: string) => {
    const conf = await Swal.fire({
      title: 'Hapus Mapel?',
      text: `Mata pelajaran ${idMapel} beserta soalnya akan dihapus!`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus',
    });
    if (!conf.isConfirmed) return;
    onSetLoading(true, 'Menghapus Mapel...');
    const res = await deleteMapel(idMapel);
    onSetLoading(false);
    if (res.success) {
      showToast(res.message, 'success');
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleDuplicate = async (oldId: string, oldNama: string) => {
    const result = await Swal.fire({
      title: 'Duplikat Mapel & Soal',
      html: `<div class="text-left text-xs font-semibold space-y-3"><p class="text-slate-500">Duplikat Mapel <b>${oldNama} (${oldId})</b> beserta seluruh butir soalnya.</p><div><label class="block mb-1 text-slate-700">ID Mapel Baru (Unik)</label><input type="text" id="dup-new-id" value="${oldId}_COPY" class="w-full p-2.5 border rounded-xl font-bold"></div><div><label class="block mb-1 text-slate-700">Nama Mapel Baru</label><input type="text" id="dup-new-nama" value="${oldNama} (Salinan)" class="w-full p-2.5 border rounded-xl font-bold"></div></div>`,
      showCancelButton: true,
      confirmButtonText: 'Proses Duplikat',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#2563eb',
      preConfirm: () => {
        const newId = (document.getElementById('dup-new-id') as HTMLInputElement).value.trim();
        const newNama = (document.getElementById('dup-new-nama') as HTMLInputElement).value.trim();
        if (!newId || !newNama) {
          Swal.showValidationMessage('ID Baru dan Nama Baru wajib diisi!');
          return false;
        }
        return { newId, newNama };
      },
    });
    if (!result.isConfirmed || !result.value) return;
    onSetLoading(true, 'Menduplikasi Mapel & Soal...');
    const res = await duplicateMapel(oldId, result.value.newId, result.value.newNama);
    onSetLoading(false);
    if (res.success) {
      showMewahNotif('Duplikat Mapel Berhasil!', res.message, 'success', {
        badge: `${result.value.newId} · ${result.value.newNama}`,
      });
      onReload();
    } else {
      showMewahNotif('Gagal Duplikat', res.message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari Kode/Nama..."
            className="px-4 py-2 border border-slate-300 rounded-lg text-sm w-48 outline-none"
          />
          <select
            value={filterTingkat}
            onChange={(e) => setFilterTingkat(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold bg-slate-50"
          >
            <option value="">Semua Tingkat</option>
            {tingkat.map((t) => (
              <option key={t.idTingkat} value={t.idTingkat}>
                {t.namaTingkat}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSyncJadwal}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2 px-3 rounded-lg whitespace-nowrap shrink-0"
          >
            Sinkronkan Jadwal
          </button>
          <button
            type="button"
            onClick={() => openModal(false)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2 px-4 rounded-lg whitespace-nowrap shrink-0"
          >
            + Mapel Baru
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700 text-xs font-bold border-b border-slate-200">
            <tr>
              <th className="p-4">ID Mapel</th>
              <th className="p-4">Mata Pelajaran</th>
              <th className="p-4">Tingkat</th>
              <th className="p-4">Durasi & Jadwal</th>
              <th className="p-4 text-center">Status</th>
              <th className="p-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center p-6 text-slate-400">
                  Belum ada data mata pelajaran.
                </td>
              </tr>
            ) : (
              filtered.map((m) => {
                const jadwalDisp =
                  (m.jadwal ? m.jadwal.replace('T', ' ') : '-') +
                  (m.jadwalSelesai ? ` s/d ${m.jadwalSelesai.replace('T', ' ')}` : '');
                return (
                  <tr key={m.idMapel} className="hover:bg-slate-50 transition-colors">
                    <td className="p-4 font-mono font-bold text-xs text-blue-600">{m.idMapel}</td>
                    <td className="p-4 font-bold text-slate-800">
                      {m.namaMapel}
                      {m.autoJadwal === 'Otomatis' && (
                        <span className="ml-2 text-xs font-semibold text-blue-600">· Auto</span>
                      )}
                    </td>
                    <td className="p-4 text-xs font-semibold text-slate-500">Kls {m.tingkat}</td>
                    <td className="p-4 text-xs font-semibold text-slate-500 tabular-nums">
                      {m.durasi} Mnt
                      <div className="text-[11px] text-slate-400 font-mono">{jadwalDisp}</div>
                    </td>
                    <td className="p-4 text-center text-xs font-bold">
                      <span className={m.statusAktif === 'Aktif' ? 'text-emerald-700' : 'text-red-600'}>
                        {m.statusAktif}
                      </span>
                    </td>
                    <td className="p-4 text-center space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(m.idMapel, m.namaMapel)}
                        className="bg-blue-500 hover:bg-blue-600 text-white text-xs font-bold px-2.5 py-1 rounded-lg"
                      >
                        Duplikat
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal(true, m)}
                        className="bg-amber-500 hover:bg-amber-600 text-slate-900 text-xs font-bold px-2.5 py-1 rounded-lg"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(m.idMapel)}
                        className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-2.5 py-1 rounded-lg"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 fade-in max-h-[92vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {isEdit ? 'Edit Mata Pelajaran' : 'Tambah Mapel Baru'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold text-slate-700">
              <div>
                <label className="block mb-1 text-slate-500">ID Mapel Unik</label>
                <input
                  type="text"
                  required
                  readOnly={isEdit}
                  value={form.idMapel}
                  onChange={(e) => setForm({ ...form, idMapel: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Nama Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  value={form.namaMapel}
                  onChange={(e) => setForm({ ...form, namaMapel: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-slate-500">Target Tingkat</label>
                  <select
                    required
                    value={form.tingkat}
                    onChange={(e) => setForm({ ...form, tingkat: e.target.value })}
                    className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm bg-slate-50"
                  >
                    {tingkat
                      .filter((t) => t.status === 'Aktif')
                      .map((t) => (
                        <option key={t.idTingkat} value={t.idTingkat}>
                          {t.namaTingkat}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Durasi (Menit)</label>
                  <input
                    type="number"
                    required
                    value={form.durasi}
                    onChange={(e) => setForm({ ...form, durasi: e.target.value })}
                    className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Mode Aktivasi Jadwal</label>
                <select
                  value={form.autoJadwal}
                  onChange={(e) =>
                    setForm({ ...form, autoJadwal: e.target.value as 'Manual' | 'Otomatis' })
                  }
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm bg-blue-50 text-blue-900"
                >
                  <option value="Manual">Manual (Kontrol Admin)</option>
                  <option value="Otomatis">Otomatis Sesuai Jadwal Mulai & Selesai</option>
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Jadwal Mulai Pelaksanaan</label>
                <input
                  type="datetime-local"
                  required
                  value={form.jadwal}
                  onChange={(e) => setForm({ ...form, jadwal: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Jadwal Selesai / Tutup (Opsional)</label>
                <input
                  type="datetime-local"
                  value={form.jadwalSelesai}
                  onChange={(e) => setForm({ ...form, jadwalSelesai: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-slate-500">Distribusi</label>
                  <select
                    value={form.acakSoal}
                    onChange={(e) => setForm({ ...form, acakSoal: e.target.value as 'Acak' | 'Tidak' })}
                    className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm bg-slate-50"
                  >
                    <option value="Acak">Acak Soal</option>
                    <option value="Tidak">Urut Database</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Status</label>
                  <select
                    disabled={form.autoJadwal === 'Otomatis'}
                    value={form.statusAktif}
                    onChange={(e) =>
                      setForm({ ...form, statusAktif: e.target.value as 'Aktif' | 'Tidak Aktif' })
                    }
                    className="w-full p-3 border border-slate-300 rounded-xl font-bold text-sm bg-slate-50 disabled:opacity-60"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Tidak Aktif">Tidak Aktif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 rounded-xl text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
