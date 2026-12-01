import { useState, type FormEvent } from 'react';
import { BookOpen, ListChecks, RefreshCw, ShieldAlert } from 'lucide-react';
import type { AppConfig, AuthSession, PendingSubmission } from '../types/cbt';
import {
  loginAdminWithSupabase,
  loginStudentWithSupabase,
  registerFirstAdmin,
} from '../lib/cbtApi';
import { isSupabaseConfigured } from '../lib/supabase';
import { showMewahNotif } from '../lib/exportHelpers';
import type { SetupGuideTab } from './SetupGuideModal';

interface LoginPageProps {
  config: AppConfig;
  hasAnyAdmin: boolean;
  pendingQueue: PendingSubmission[];
  onFlushPending: () => void;
  onLoginSuccess: (session: AuthSession) => void;
  onOpenSetupGuide: (tab: SetupGuideTab) => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function LoginPage({
  config,
  hasAnyAdmin,
  pendingQueue,
  onFlushPending,
  onLoginSuccess,
  onOpenSetupGuide,
  onSetLoading,
}: LoginPageProps) {
  const [roleTab, setRoleTab] = useState<'siswa' | 'admin'>('siswa');
  const [isRegisterFirstAdmin, setIsRegisterFirstAdmin] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [adminNama, setAdminNama] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      showMewahNotif(
        'Supabase Belum Terhubung',
        'Atur VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY pada Secrets terlebih dahulu, lalu muat ulang halaman.',
        'warning'
      );
      return;
    }

    onSetLoading(true, 'Memverifikasi Akses...');
    try {
      if (roleTab === 'admin') {
        if (isRegisterFirstAdmin) {
          const res = await registerFirstAdmin(username, password, adminNama);
          onSetLoading(false);
          if (!res.success) {
            showMewahNotif('Gagal Daftar Admin', res.message, 'error');
            return;
          }
          if (res.session) {
            onLoginSuccess(res.session);
          } else {
            showMewahNotif('Admin Terdaftar', res.message, 'info');
            setIsRegisterFirstAdmin(false);
          }
        } else {
          const res = await loginAdminWithSupabase(username, password);
          onSetLoading(false);
          if (res.success && res.session) {
            onLoginSuccess(res.session);
          } else {
            showMewahNotif('Login Admin Gagal', res.message || 'Periksa email dan password Anda.', 'error');
          }
        }
      } else {
        const res = await loginStudentWithSupabase(username, password);
        onSetLoading(false);
        if (res.success && res.session) {
          onLoginSuccess(res.session);
        } else {
          setPassword('');
          showMewahNotif('Akses Gagal', res.message || 'NIS atau Password salah.', 'error');
        }
      }
    } catch (err) {
      onSetLoading(false);
      showMewahNotif(
        'Kesalahan Koneksi',
        err instanceof Error ? err.message : 'Gagal menghubungi server Supabase.',
        'error'
      );
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 w-full fade-in">
      <div className="w-full max-w-md space-y-4">
        {!isSupabaseConfigured && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-left space-y-2">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Konfigurasi Supabase Diperlukan
            </div>
            <p className="text-xs text-amber-800 leading-relaxed">
              Tambahkan <span className="font-mono font-semibold">VITE_SUPABASE_URL</span> dan{' '}
              <span className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</span> pada panel Secrets agar login dan database aktif.
            </p>
            <button
              type="button"
              onClick={() => onOpenSetupGuide('wizard')}
              className="text-xs font-bold text-blue-700 hover:underline flex items-center gap-1"
            >
              <ListChecks className="w-3.5 h-3.5" />
              Buka Wizard 1-Klik Copy-Paste &amp; Langkah Setup
            </button>
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm p-8 w-full border border-slate-200 text-center">
          <div className="mb-6 flex flex-col items-center">
            {config.logoId && (
              <img
                src={config.logoId}
                alt="Logo Sekolah"
                referrerPolicy="no-referrer"
                className="h-20 mb-3 object-contain"
              />
            )}
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              {config.namaSekolah}
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-1">{config.judulKegiatan}</p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setRoleTab('siswa');
                setIsRegisterFirstAdmin(false);
                setUsername('');
                setPassword('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                roleTab === 'siswa' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Peserta (NIS)
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleTab('admin');
                setUsername('');
                setPassword('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                roleTab === 'admin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Administrator
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            {roleTab === 'admin' && isRegisterFirstAdmin && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Nama Lengkap Administrator
                </label>
                <input
                  type="text"
                  required
                  value={adminNama}
                  onChange={(e) => setAdminNama(e.target.value)}
                  placeholder="Master Administrator"
                  className="w-full px-4 py-2.5 border border-slate-300 bg-slate-50 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-600 text-sm font-medium"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                {roleTab === 'admin' ? 'Email Administrator (Supabase Auth)' : 'Nomor Induk Siswa (NIS)'}
              </label>
              <input
                type={roleTab === 'admin' ? 'email' : 'text'}
                required
                autoComplete="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={roleTab === 'admin' ? 'admin@sekolah.sch.id' : 'Masukkan NIS'}
                className="w-full px-4 py-2.5 border border-slate-300 bg-slate-50 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-600 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Password</label>
              <input
                type="password"
                required
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={roleTab === 'admin' ? 'Masukkan Password Admin' : 'Default = NIS Anda'}
                className="w-full px-4 py-2.5 border border-slate-300 bg-slate-50 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-600 text-sm font-medium"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-colors"
            >
              {roleTab === 'admin'
                ? isRegisterFirstAdmin
                  ? 'Daftar Admin Pertama'
                  : 'Masuk Dashboard Admin'
                : 'Masuk ke Ruang Ujian'}
            </button>
          </form>

          {roleTab === 'admin' && isSupabaseConfigured && (
            <div className="mt-4 pt-3 border-t border-slate-100">
              {!hasAnyAdmin ? (
                <button
                  type="button"
                  onClick={() => setIsRegisterFirstAdmin((prev) => !prev)}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  {isRegisterFirstAdmin
                    ? 'Sudah punya akun Admin? Masuk di sini'
                    : 'Belum ada Admin di Supabase? Daftar Admin Pertama'}
                </button>
              ) : (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Akun Admin sudah terdaftar di Supabase. Langsung masuk dengan Email &amp; Password Admin Anda (bila belum konfirmasi email, buka Supabase → Authentication → Users).
                </p>
              )}
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => onOpenSetupGuide('wizard')}
              className="text-blue-700 hover:text-blue-800 font-bold inline-flex items-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5" />
              1-Klik Copy &amp; Langkah
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenSetupGuide('sql')}
              className="hover:text-blue-600 font-medium"
            >
              SQL Supabase
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenSetupGuide('googlesites')}
              className="hover:text-blue-600 font-medium"
            >
              HTML Google Sites
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenSetupGuide('lokasi')}
              className="hover:text-blue-600 font-medium"
            >
              Lokasi Kode &amp; Key
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenSetupGuide('tutorial')}
              className="hover:text-blue-600 font-medium"
            >
              Tutorial Setup
            </button>
          </div>

          {pendingQueue.length > 0 && (
            <div className="mt-5 bg-amber-50 border border-amber-200 rounded-xl p-4 text-left space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900">
                  Antrean Jawaban Belum Terkirim ({pendingQueue.length})
                </span>
              </div>
              <p className="text-xs text-amber-800">
                Ada jawaban ujian yang tersimpan aman secara lokal karena koneksi sempat terputus.
              </p>
              <button
                type="button"
                onClick={onFlushPending}
                className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Kirim Ulang Antrean Sekarang
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
