import { useCallback, useEffect, useState } from 'react';
import { Clock, LogOut, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import type {
  AppConfig,
  AuthSession,
  PendingSubmission,
  StudentMapelItem,
} from '../types/cbt';
import { getExamQuestions, getStudentWorkspace } from '../lib/cbtApi';
import { showMewahNotif } from '../lib/exportHelpers';

interface StudentWorkspaceProps {
  session: AuthSession;
  config: AppConfig;
  pendingQueue: PendingSubmission[];
  onFlushPending: () => void;
  onStartExam: (payload: {
    idMapel: string;
    namaMapel: string;
    durasiDetik: number;
    soal: NonNullable<Awaited<ReturnType<typeof getExamQuestions>>['soal']>;
  }) => void;
  onConfigUpdate: (cfg: AppConfig) => void;
  onLogout: () => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function StudentWorkspace({
  session,
  config,
  pendingQueue,
  onFlushPending,
  onStartExam,
  onConfigUpdate,
  onLogout,
  onSetLoading,
}: StudentWorkspaceProps) {
  const [mapelList, setMapelList] = useState<StudentMapelItem[]>([]);
  const nis = session.userData.nis || '';
  const tingkat = session.userData.tingkat || '';

  const loadWorkspace = useCallback(
    async (withLoader = false) => {
      if (!nis || !tingkat) return;
      if (withLoader) onSetLoading(true, 'Memuat Ruang Ujian Siswa...');
      try {
        const res = await getStudentWorkspace(nis, tingkat);
        if (res.success) {
          setMapelList(res.mapel || []);
          if (res.config) onConfigUpdate(res.config);
        } else if (res.message) {
          showMewahNotif('Gagal Memuat Ruang Ujian', res.message, 'error');
        }
      } finally {
        if (withLoader) onSetLoading(false);
      }
    },
    [nis, tingkat, onConfigUpdate, onSetLoading]
  );

  useEffect(() => {
    void loadWorkspace(true);
  }, []);

  const studentQueue = pendingQueue.filter((q) => q.nis === nis);

  const handleLaunchExam = async (item: StudentMapelItem) => {
    if (item.sudahDikerjakan) return;
    if (config.fullscreen === 'On' && document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // user browser may require secondary click inside exam engine
      }
    }
    onSetLoading(true, `Menyiapkan Soal ${item.namaMapel}...`);
    try {
      const res = await getExamQuestions(nis, item.idMapel);
      onSetLoading(false);
      if (!res.success || !res.soal || res.soal.length === 0) {
        showMewahNotif(
          'Tidak Dapat Memulai',
          res.message || 'Soal untuk mata pelajaran ini belum tersedia.',
          'warning'
        );
        return;
      }
      onStartExam({
        idMapel: item.idMapel,
        namaMapel: res.namaMapel || item.namaMapel,
        durasiDetik: res.durasiDetik || Number(item.durasi) * 60 || 3600,
        soal: res.soal,
      });
    } catch (err) {
      onSetLoading(false);
      showMewahNotif(
        'Gagal Memuat Soal',
        err instanceof Error ? err.message : 'Terjadi gangguan jaringan.',
        'error'
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col fade-in">
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {config.logoId && (
              <img
                src={config.logoId}
                alt="Logo"
                referrerPolicy="no-referrer"
                className="h-10 w-10 object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold text-slate-900 truncate">
                {session.userData.nama}
              </h1>
              <p className="text-xs text-slate-500 font-medium truncate">
                NIS {nis} · {session.userData.kelas || '-'} · Tingkat {tingkat}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadWorkspace(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-6 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-wrap justify-between items-center gap-4">
          <div>
            <p className="text-xs font-bold text-blue-600 uppercase tracking-wider">
              {config.namaSekolah}
            </p>
            <h2 className="text-lg font-extrabold text-slate-900 mt-1">{config.judulKegiatan}</h2>
            <p className="text-xs text-slate-500 mt-1">
              Pilih mata pelajaran aktif di bawah ini untuk memulai sesi ujian.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 text-xs">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
            <div className="space-y-0.5 text-slate-600">
              <div className="font-bold text-slate-800">Status Keamanan Ujian</div>
              <div>
                Anti-Cheat: <span className="font-semibold text-slate-900">{config.antiCheat}</span> ·
                Fullscreen: <span className="font-semibold text-slate-900">{config.fullscreen}</span> ·
                Auto-Submit: <span className="font-semibold text-slate-900">{config.autoSubmitExit}</span>
              </div>
            </div>
          </div>
        </div>

        {studentQueue.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-amber-900">
                Ada {studentQueue.length} Jawaban Belum Terkirim ke Server
              </h3>
              <p className="text-xs text-amber-800 mt-0.5">
                Jawaban tersimpan aman di perangkat Anda saat koneksi terputus. Kirim ulang sekarang agar nilai tercatat.
              </p>
            </div>
            <button
              type="button"
              onClick={onFlushPending}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Kirim Ulang Sekarang
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mapelList.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              Belum ada mata pelajaran ujian aktif untuk Tingkat {tingkat}. Silakan klik Refresh atau hubungi pengawas.
            </div>
          ) : (
            mapelList.map((m) => (
              <div
                key={m.idMapel}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-500">{m.idMapel}</span>
                    <span
                      className={`font-bold ${
                        m.sudahDikerjakan ? 'text-emerald-600' : 'text-blue-600'
                      }`}
                    >
                      {m.sudahDikerjakan ? 'Sudah Dikerjakan' : 'Siap Dikerjakan'}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">{m.namaMapel}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      {m.durasi} Menit
                    </span>
                    {m.jadwal && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Mulai: {m.jadwal.replace('T', ' ')}</span>
                      </>
                    )}
                  </div>
                  {m.sudahDikerjakan && config.tampilNilai === 'On' && (
                    <div className="pt-2 text-xs font-bold text-slate-700">
                      Nilai Akhir:{' '}
                      <span className="text-base font-extrabold text-emerald-700 tabular-nums">
                        {m.skor || '0'}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={m.sudahDikerjakan}
                  onClick={() => void handleLaunchExam(m)}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                    m.sudahDikerjakan
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  {m.sudahDikerjakan ? 'Sudah Dikerjakan' : 'Mulai Ujian Sekarang'}
                </button>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
