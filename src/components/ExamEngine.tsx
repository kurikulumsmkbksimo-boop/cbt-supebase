import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Grid,
  LogOut,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AppConfig,
  AuthSession,
  ExamSoalItem,
  PendingSubmission,
} from '../types/cbt';
import { catatPelanggaran, submitExamAnswers } from '../lib/cbtApi';
import { showMewahNotif } from '../lib/exportHelpers';

interface ExamEngineProps {
  session: AuthSession;
  config: AppConfig;
  examData: {
    idMapel: string;
    namaMapel: string;
    durasiDetik: number;
    soal: ExamSoalItem[];
  };
  onQueueOfflineSubmission: (item: PendingSubmission) => void;
  onFinishExam: () => void;
  onForceLogoutBlocked: () => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function ExamEngine({
  session,
  config,
  examData,
  onQueueOfflineSubmission,
  onFinishExam,
  onForceLogoutBlocked,
  onSetLoading,
}: ExamEngineProps) {
  const nis = session.userData.nis || '';
  const backupKey = `cbt_backup_answers_${nis}_${examData.idMapel}`;

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(backupKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [raguSet, setRaguSet] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(examData.durasiDetik || 3600);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [screenshotShield, setScreenshotShield] = useState(false);
  const [zoomImageSrc, setZoomImageSrc] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const isSubmittingRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => {
    try {
      localStorage.setItem(backupKey, JSON.stringify(answers));
    } catch {
      // ignore storage quota errors
    }
  }, [answers, backupKey]);

  const performSubmit = useCallback(
    async (forceAuto: boolean, reasonMessage?: string) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      onSetLoading(
        true,
        forceAuto ? reasonMessage || 'Mengirim Jawaban Otomatis...' : 'Mengirim Jawaban Ujian...'
      );

      const finalAnswers = { ...answersRef.current };
      let lastRes: Awaited<ReturnType<typeof submitExamAnswers>> | null = null;
      const delays = [0, 1000, 2200];

      for (let i = 0; i < delays.length; i++) {
        if (delays[i] > 0) {
          await new Promise((r) => setTimeout(r, delays[i]));
        }
        try {
          lastRes = await submitExamAnswers(nis, examData.idMapel, finalAnswers);
          if (lastRes.success || !lastRes.retryable) break;
        } catch {
          lastRes = { success: false, retryable: true, message: 'Koneksi jaringan terputus.' };
        }
      }

      onSetLoading(false);

      if (lastRes?.success) {
        try {
          localStorage.removeItem(backupKey);
        } catch {
          // ignore
        }
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        const nilaiInfo =
          config.tampilNilai === 'On' && lastRes.skor !== undefined
            ? ` Nilai Anda: ${lastRes.skor}`
            : '';
        await showMewahNotif(
          'Ujian Selesai',
          `${lastRes.message || 'Jawaban Anda berhasil disimpan ke server.'}${nilaiInfo}`,
          'success'
        );
        onFinishExam();
      } else {
        onQueueOfflineSubmission({
          nis,
          idMapel: examData.idMapel,
          namaMapel: examData.namaMapel,
          jawaban: finalAnswers,
          createdAt: new Date().toISOString(),
        });
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        await showMewahNotif(
          'Disimpan di Antrean Offline',
          'Koneksi ke server sedang bermasalah. Jawaban Anda sudah diamankan di perangkat dan akan dikirim ulang otomatis.',
          'warning'
        );
        onFinishExam();
      }
    },
    [
      backupKey,
      config.tampilNilai,
      examData.idMapel,
      examData.namaMapel,
      nis,
      onFinishExam,
      onQueueOfflineSubmission,
      onSetLoading,
    ]
  );

  // Countdown timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void performSubmit(true, 'Waktu Ujian Habis! Mengirim Jawaban...');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [performSubmit]);

  // Wake Lock API
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    const reqWake = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // ignore unsupported browser
      }
    };
    void reqWake();
    return () => {
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
    };
  }, []);

  // Anti-cheat event listeners
  useEffect(() => {
    if (config.antiCheat !== 'On') return;

    const handleViolation = async (source: string) => {
      if (isSubmittingRef.current) return;
      if (config.autoSubmitExit === 'On') {
        await performSubmit(true, `Terdeteksi keluar ujian (${source}). Jawaban dikirim otomatis.`);
        return;
      }
      const res = await catatPelanggaran(nis);
      if (res.isBlokir) {
        isSubmittingRef.current = true;
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        await showMewahNotif(
          'Akun Diblokir',
          'Batas pelanggaran anti-cheat (3x) telah tercapai. Hubungi Pengawas/Admin untuk membuka blokir.',
          'error'
        );
        onForceLogoutBlocked();
      } else {
        await showMewahNotif(
          'Peringatan Anti-Cheat',
          `Terdeteksi pelanggaran (${source}). Pelanggaran ke-${res.count}/3. Pada pelanggaran ke-3 akun akan diblokir otomatis.`,
          'warning'
        );
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) void handleViolation('Pindah Tab/Aplikasi');
    };
    const onBlur = () => {
      void handleViolation('Kehilangan Fokus Layar');
    };
    const onFullscreenChange = () => {
      if (config.fullscreen === 'On' && !document.fullscreenElement && !isSubmittingRef.current) {
        void handleViolation('Keluar Fullscreen');
      }
    };
    const blockAction = (e: Event) => {
      e.preventDefault();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        (e.ctrlKey && ['c', 'x', 'v', 'u', 'p', 's'].includes(e.key.toLowerCase())) ||
        (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase()))
      ) {
        e.preventDefault();
        if (e.key === 'PrintScreen') {
          setScreenshotShield(true);
          setTimeout(() => setScreenshotShield(false), 1800);
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('contextmenu', blockAction);
    document.addEventListener('copy', blockAction);
    document.addEventListener('cut', blockAction);
    document.addEventListener('paste', blockAction);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('contextmenu', blockAction);
      document.removeEventListener('copy', blockAction);
      document.removeEventListener('cut', blockAction);
      document.removeEventListener('paste', blockAction);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    config.antiCheat,
    config.autoSubmitExit,
    config.fullscreen,
    nis,
    onForceLogoutBlocked,
    performSubmit,
  ]);

  const currentSoal = examData.soal[currentIdx];
  const answeredCount = useMemo(
    () => examData.soal.filter((s) => Boolean(answers[String(s.indexInternal)]?.trim())).length,
    [examData.soal, answers]
  );

  const formattedTime = useMemo(() => {
    const hrs = Math.floor(secondsLeft / 3600);
    const mins = Math.floor((secondsLeft % 3600) / 60);
    const secs = secondsLeft % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }, [secondsLeft]);

  const setAnswerForCurrent = (val: string) => {
    if (!currentSoal) return;
    setAnswers((prev) => ({
      ...prev,
      [String(currentSoal.indexInternal)]: val,
    }));
  };

  const toggleRagu = () => {
    setRaguSet((prev) => {
      const next = new Set(prev);
      if (next.has(currentIdx)) next.delete(currentIdx);
      else next.add(currentIdx);
      return next;
    });
  };

  const handleFinishClick = async () => {
    const unanswered = examData.soal.length - answeredCount;
    const confirm = await Swal.fire({
      title: 'Akhiri & Kirim Ujian?',
      text:
        unanswered > 0
          ? `Masih ada ${unanswered} soal belum dijawab. Yakin ingin mengakhiri ujian sekarang?`
          : 'Semua soal telah terjawab. Kirim jawaban ujian sekarang?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Ya, Kirim Jawaban',
      cancelButtonText: 'Kembali Mengerjakan',
      confirmButtonColor: '#2563eb',
    });
    if (confirm.isConfirmed) {
      await performSubmit(false);
    }
  };

  const parsedOpsi = useMemo(() => {
    if (!currentSoal) return {} as Record<string, unknown>;
    try {
      return typeof currentSoal.opsi === 'string'
        ? (JSON.parse(currentSoal.opsi || '{}') as Record<string, unknown>)
        : ((currentSoal.opsi || {}) as Record<string, unknown>);
    } catch {
      return {} as Record<string, unknown>;
    }
  }, [currentSoal]);

  const currentVal = currentSoal ? answers[String(currentSoal.indexInternal)] || '' : '';

  const renderAnswerUI = () => {
    if (!currentSoal) return null;
    const tipe = currentSoal.tipe;

    if (tipe === 'Pilihan Ganda') {
      return (
        <div className="space-y-3">
          {['A', 'B', 'C', 'D', 'E']
            .filter((k) => parsedOpsi[k])
            .map((k) => {
              const checked = currentVal === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAnswerForCurrent(k)}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 ${
                    checked
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      checked ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {k}
                  </span>
                  <span className="text-sm font-medium text-slate-800 pt-0.5">
                    {String(parsedOpsi[k])}
                  </span>
                </button>
              );
            })}
        </div>
      );
    }

    if (tipe === 'PG Kompleks') {
      const selected = currentVal
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const toggleOpt = (k: string) => {
        const next = selected.includes(k)
          ? selected.filter((x) => x !== k)
          : [...selected, k].sort();
        setAnswerForCurrent(next.join(','));
      };
      return (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-blue-700">
            Pilih lebih dari satu jawaban yang benar:
          </p>
          {['A', 'B', 'C', 'D', 'E']
            .filter((k) => parsedOpsi[k])
            .map((k) => {
              const checked = selected.includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => toggleOpt(k)}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 ${
                    checked
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      checked ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {k}
                  </span>
                  <span className="text-sm font-medium text-slate-800 pt-0.5">
                    {String(parsedOpsi[k])}
                  </span>
                </button>
              );
            })}
        </div>
      );
    }

    if (tipe === 'PG Kompleks Benar/Salah') {
      let currentObj: Record<string, string> = {};
      try {
        currentObj = currentVal ? JSON.parse(currentVal) : {};
      } catch {
        currentObj = {};
      }
      const keys = Object.keys(parsedOpsi).filter((k) => parsedOpsi[k]);
      const setChoice = (sKey: string, val: 'Benar' | 'Salah') => {
        const next = { ...currentObj, [sKey]: val };
        setAnswerForCurrent(JSON.stringify(next));
      };
      return (
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                <th className="p-3.5">Pernyataan</th>
                <th className="p-3.5 text-center w-24">Benar</th>
                <th className="p-3.5 text-center w-24">Salah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {keys.map((sKey) => (
                <tr key={sKey}>
                  <td className="p-3.5 font-medium text-slate-800">{String(parsedOpsi[sKey])}</td>
                  <td className="p-3.5 text-center">
                    <input
                      type="radio"
                      name={`bs-${currentSoal.indexInternal}-${sKey}`}
                      checked={currentObj[sKey] === 'Benar'}
                      onChange={() => setChoice(sKey, 'Benar')}
                      className="w-4 h-4 text-blue-600 cursor-pointer"
                    />
                  </td>
                  <td className="p-3.5 text-center">
                    <input
                      type="radio"
                      name={`bs-${currentSoal.indexInternal}-${sKey}`}
                      checked={currentObj[sKey] === 'Salah'}
                      onChange={() => setChoice(sKey, 'Salah')}
                      className="w-4 h-4 text-rose-600 cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (tipe === 'Menjodohkan') {
      const premisObj = (parsedOpsi.premis || {}) as Record<string, string>;
      const responsObj = (parsedOpsi.respons || {}) as Record<string, string>;
      let pairMap: Record<string, string> = {};
      try {
        pairMap = currentVal ? JSON.parse(currentVal) : {};
      } catch {
        pairMap = {};
      }
      const pKeys = Object.keys(premisObj).filter((k) => premisObj[k]);
      const rKeys = Object.keys(responsObj).filter((k) => responsObj[k]);
      const updatePair = (pKey: string, rKey: string) => {
        const next = { ...pairMap, [pKey]: rKey };
        if (!rKey) delete next[pKey];
        setAnswerForCurrent(Object.keys(next).length ? JSON.stringify(next) : '');
      };
      return (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-blue-700">
            Pasangkan setiap premis di sebelah kiri dengan respons yang sesuai di kanan:
          </p>
          {pKeys.map((pKey) => (
            <div
              key={pKey}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50 grid grid-cols-1 md:grid-cols-2 gap-3 items-center"
            >
              <div className="text-sm font-semibold text-slate-800">
                <span className="font-mono text-xs text-blue-700 mr-2">{pKey}.</span>
                {premisObj[pKey]}
              </div>
              <select
                value={pairMap[pKey] || ''}
                onChange={(e) => updatePair(pKey, e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 bg-white rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">-- Pilih Pasangan --</option>
                {rKeys.map((rKey) => (
                  <option key={rKey} value={rKey}>
                    {rKey}. {responsObj[rKey]}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-2">
          Tuliskan Jawaban Uraian / Essay Anda:
        </label>
        <textarea
          rows={6}
          value={currentVal}
          onChange={(e) => setAnswerForCurrent(e.target.value)}
          placeholder="Ketik jawaban lengkap Anda di sini..."
          className="w-full p-4 border border-slate-300 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
    );
  };

  return (
    <div
      className={`min-h-screen bg-slate-50 flex flex-col relative ${
        config.antiCheat === 'On' ? 'unselectable' : ''
      }`}
    >
      {/* Dynamic Watermark */}
      <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center overflow-hidden opacity-[0.04]">
        <div className="-rotate-45 text-2xl md:text-4xl font-extrabold tracking-widest text-slate-900 select-none whitespace-nowrap">
          {session.userData.nama} · {nis} · CBT PRO 2026
        </div>
      </div>

      {/* Screenshot Shield */}
      {screenshotShield && (
        <div className="fixed inset-0 bg-slate-950 z-[200] flex items-center justify-center text-white text-center p-6">
          <div>
            <p className="text-lg font-bold">Proteksi Layar Aktif</p>
            <p className="text-xs text-slate-400 mt-1">Tangkapan layar dinonaktifkan selama ujian berlangsung.</p>
          </div>
        </div>
      )}

      {/* Exam Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 md:px-6 py-3.5 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-700 uppercase tracking-wider shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              LIVE
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold text-slate-900 truncate">{examData.namaMapel}</h1>
              <p className="text-xs text-slate-500 truncate">
                {session.userData.nama} · NIS {nis}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="text-xs font-bold text-slate-600 tabular-nums hidden sm:inline">
              Terjawab {answeredCount}/{examData.soal.length}
            </span>

            <button
              type="button"
              onClick={() => setNavDrawerOpen(true)}
              className="lg:hidden px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Grid className="w-3.5 h-3.5" />
              Daftar No
            </button>

            <div
              className={`px-3.5 py-2 rounded-xl font-mono text-sm font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                secondsLeft <= 300
                  ? 'bg-rose-100 text-rose-700 border border-rose-200'
                  : 'bg-slate-900 text-white'
              }`}
            >
              {formattedTime}
            </div>

            <button
              type="button"
              onClick={() => void handleFinishClick()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Selesai
            </button>
          </div>
        </div>
      </header>

      {/* Main Exam Layout */}
      <main className="relative z-20 flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
          {currentSoal && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-extrabold tabular-nums">
                    Soal No. {currentIdx + 1}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{currentSoal.tipe}</span>
                </div>
                {raguSet.has(currentIdx) && (
                  <span className="text-xs font-bold text-amber-600">Ditandai Ragu-ragu</span>
                )}
              </div>

              {currentSoal.gambar && (
                <div className="relative inline-block group">
                  <img
                    src={currentSoal.gambar}
                    alt={`Gambar Soal ${currentIdx + 1}`}
                    referrerPolicy="no-referrer"
                    onClick={() => {
                      setZoomImageSrc(currentSoal.gambar);
                      setZoomScale(1);
                      setPanOffset({ x: 0, y: 0 });
                    }}
                    className="max-h-72 rounded-xl border border-slate-200 cursor-zoom-in object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setZoomImageSrc(currentSoal.gambar);
                      setZoomScale(1);
                      setPanOffset({ x: 0, y: 0 });
                    }}
                    className="mt-2 text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Perbesar Gambar
                  </button>
                </div>
              )}

              <div className="text-base font-medium text-slate-900 leading-relaxed whitespace-pre-wrap">
                {currentSoal.pertanyaan}
              </div>

              <div>{renderAnswerUI()}</div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Sebelumnya
                </button>

                <button
                  type="button"
                  onClick={toggleRagu}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    raguSet.has(currentIdx)
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {raguSet.has(currentIdx) ? 'Hapus Ragu-ragu' : 'Ragu-ragu'}
                </button>

                {currentIdx < examData.soal.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => Math.min(examData.soal.length - 1, i + 1))}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    Selanjutnya
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleFinishClick()}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Akhiri & Kirim Ujian
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        {/* Desktop Question Number Grid */}
        <aside className="hidden lg:block lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sticky top-24 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Navigasi Nomor Soal</h3>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {answeredCount}/{examData.soal.length} Terjawab
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2 max-h-80 overflow-y-auto cbt-scroll pr-1">
            {examData.soal.map((s, idx) => {
              const answered = Boolean(answers[String(s.indexInternal)]?.trim());
              const ragu = raguSet.has(idx);
              const active = idx === currentIdx;
              let cls = 'bg-slate-100 text-slate-700 border-slate-200';
              if (answered) cls = 'bg-emerald-600 text-white border-emerald-600';
              if (ragu) cls = 'bg-amber-400 text-slate-950 border-amber-500';
              return (
                <button
                  key={s.indexInternal}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-10 rounded-xl border text-xs font-extrabold tabular-nums transition-all ${cls} ${
                    active ? 'ring-2 ring-blue-600 ring-offset-1' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-[11px] font-semibold text-slate-600">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-600 shrink-0" />
              Dijawab
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-400 shrink-0" />
              Ragu-ragu
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-200 shrink-0" />
              Kosong
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleFinishClick()}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            Akhiri & Kirim Ujian
          </button>
        </aside>
      </main>

      {/* Mobile Question Navigation Modal */}
      {navDrawerOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 lg:hidden"
          onClick={() => setNavDrawerOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Daftar Nomor Soal</h3>
              <button
                type="button"
                onClick={() => setNavDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2 max-h-72 overflow-y-auto">
              {examData.soal.map((s, idx) => {
                const answered = Boolean(answers[String(s.indexInternal)]?.trim());
                const ragu = raguSet.has(idx);
                const active = idx === currentIdx;
                let cls = 'bg-slate-100 text-slate-700 border-slate-200';
                if (answered) cls = 'bg-emerald-600 text-white border-emerald-600';
                if (ragu) cls = 'bg-amber-400 text-slate-950 border-amber-500';
                return (
                  <button
                    key={s.indexInternal}
                    type="button"
                    onClick={() => {
                      setCurrentIdx(idx);
                      setNavDrawerOpen(false);
                    }}
                    className={`h-10 rounded-xl border text-xs font-extrabold tabular-nums ${cls} ${
                      active ? 'ring-2 ring-blue-600' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom & Pan Modal */}
      {zoomImageSrc && (
        <div
          className="fixed inset-0 bg-slate-950/90 z-[120] flex flex-col p-4"
          onClick={() => setZoomImageSrc(null)}
        >
          <div
            className="flex items-center justify-between text-white pb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(4, +(s + 0.35).toFixed(2)))}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                Perbesar
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(0.5, +(s - 0.35).toFixed(2)))}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1"
              >
                <ZoomOut className="w-3.5 h-3.5" />
                Perkecil
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomScale(1);
                  setPanOffset({ x: 0, y: 0 });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
            <button
              type="button"
              onClick={() => setZoomImageSrc(null)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-bold flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Tutup
            </button>
          </div>

          <div
            className="flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => {
              e.preventDefault();
              setZoomScale((s) =>
                Math.min(4, Math.max(0.5, +(s + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2)))
              );
            }}
            onMouseDown={(e) => {
              dragStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
            }}
            onMouseMove={(e) => {
              if (!dragStartRef.current) return;
              setPanOffset({
                x: e.clientX - dragStartRef.current.x,
                y: e.clientY - dragStartRef.current.y,
              });
            }}
            onMouseUp={() => {
              dragStartRef.current = null;
            }}
            onMouseLeave={() => {
              dragStartRef.current = null;
            }}
          >
            <img
              src={zoomImageSrc}
              alt="Zoom Preview"
              referrerPolicy="no-referrer"
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomScale})`,
                transition: dragStartRef.current ? 'none' : 'transform 120ms ease-out',
              }}
              className="max-w-full max-h-full select-none pointer-events-none rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
