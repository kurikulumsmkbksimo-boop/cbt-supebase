import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Database,
  FilePlus2,
  Layers,
  LogOut,
  Menu,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminStats,
  AppConfig,
  AuthSession,
  DashboardAnalytics,
  GoogleSitePageItem,
  MapelItem,
  SiswaItem,
  SoalItem,
  TingkatItem,
} from '../types/cbt';
import {
  getAdminWorkspaceData,
  getDashboardAnalyticsData,
} from '../lib/cbtApi';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { AdminDashboard } from './AdminDashboard';
import { AdminMapelView, AdminSiswaView, AdminTingkatView } from './AdminMasterViews';
import { AdminBankSoalView, AdminInputSoalView } from './AdminSoalViews';
import {
  AdminHasilView,
  AdminPengaturanView,
  AdminSusulanView,
} from './AdminReportSettings';
import type { SetupGuideTab } from './SetupGuideModal';

export type AdminSection =
  | 'dashboard'
  | 'tingkat'
  | 'siswa'
  | 'mapel'
  | 'inputsoal'
  | 'banksoal'
  | 'hasil'
  | 'susulan'
  | 'pengaturan';

interface AdminWorkspaceProps {
  session: AuthSession;
  config: AppConfig;
  onConfigUpdate: (cfg: AppConfig) => void;
  onLogout: () => void;
  onOpenSetupGuide: (tab: SetupGuideTab) => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

const SECTION_TITLES: Record<AdminSection, string> = {
  dashboard: 'Dashboard Ikhtisar & Analitik Nilai',
  tingkat: 'Manajemen Master Tingkat',
  siswa: 'Manajemen Data Peserta / Siswa',
  mapel: 'Manajemen Mata Pelajaran & Jadwal Ujian',
  inputsoal: 'Editor Input Soal 5 Tipe',
  banksoal: 'Bank Soal & Import Template 5 Tipe',
  hasil: 'Rekapitulasi Hasil & Analisis Jawaban',
  susulan: 'Daftar Peserta Susulan Ujian',
  pengaturan: 'Pengaturan Global, Integrasi Google Sites & Setup',
};

export function AdminWorkspace({
  session,
  config,
  onConfigUpdate,
  onLogout,
  onOpenSetupGuide,
  onSetLoading,
}: AdminWorkspaceProps) {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [stats, setStats] = useState<AdminStats>({
    totalSiswa: 0,
    totalMapel: 0,
    mapelAktif: 0,
    totalSoal: 0,
    totalKelas: 0,
    totalTingkat: 0,
  });
  const [tingkat, setTingkat] = useState<TingkatItem[]>([]);
  const [siswa, setSiswa] = useState<SiswaItem[]>([]);
  const [mapel, setMapel] = useState<MapelItem[]>([]);
  const [soal, setSoal] = useState<SoalItem[]>([]);
  const [analytics, setAnalytics] = useState<DashboardAnalytics>({
    perTingkat: [],
    perMapel: [],
  });
  const [googleSitePages, setGoogleSitePages] = useState<GoogleSitePageItem[]>([]);
  const [editingSoal, setEditingSoal] = useState<SoalItem | null>(null);

  const loadWorkspace = useCallback(
    async (withLoader = false) => {
      if (withLoader) onSetLoading(true, 'Memuat Workspace Admin...');
      try {
        const data = await getAdminWorkspaceData();
        setStats(data.stats);
        setTingkat(data.tingkat);
        setSiswa(data.siswa);
        setMapel(data.mapel);
        setSoal(data.soal);
        setAnalytics(data.dashboardAnalytics);
        setGoogleSitePages(data.googleSitePages);
        onConfigUpdate(data.config);
      } finally {
        if (withLoader) onSetLoading(false);
      }
    },
    [onConfigUpdate, onSetLoading]
  );

  useEffect(() => {
    void loadWorkspace(true);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('cbt-admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hasil' }, () => {
        void loadWorkspace(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'siswa' }, () => {
        void loadWorkspace(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mapel' }, () => {
        void loadWorkspace(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'soal' }, () => {
        void loadWorkspace(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tingkat' }, () => {
        void loadWorkspace(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'google_sites_pages' }, () => {
        void loadWorkspace(false);
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [loadWorkspace]);

  const handleRefreshAnalytics = async () => {
    onSetLoading(true, 'Menghitung Analitik Nilai...');
    try {
      const next = await getDashboardAnalyticsData(tingkat, mapel);
      setAnalytics(next);
    } finally {
      onSetLoading(false);
    }
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof BarChart3 }> = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'tingkat', label: 'Master Tingkat', icon: Layers },
    { id: 'siswa', label: 'Data Peserta', icon: Users },
    { id: 'mapel', label: 'Mata Pelajaran', icon: BookOpen },
    { id: 'inputsoal', label: 'Input Soal Baru', icon: FilePlus2 },
    { id: 'banksoal', label: 'Bank Soal', icon: Database },
    { id: 'hasil', label: 'Hasil & Analisis', icon: ClipboardList },
    { id: 'susulan', label: 'Daftar Susulan', icon: UserCheck },
    { id: 'pengaturan', label: 'Pengaturan & Google Sites', icon: Settings },
  ];

  const handleNavClick = (id: AdminSection) => {
    if (id !== 'inputsoal') {
      setEditingSoal(null);
    }
    setSection(id);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-800">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-white tracking-tight truncate">
              CBT PRO 2026
            </h1>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{config.namaSekolah}</p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1 cbt-scroll">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors text-left ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => onOpenSetupGuide('wizard')}
            className="w-full px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0 text-blue-400" />
            <span className="truncate">Wizard 1-Klik &amp; Google Sites</span>
          </button>
          <div className="px-3 py-2 rounded-xl bg-slate-800/60 text-left">
            <p className="text-xs font-bold text-white truncate">{session.userData.nama}</p>
            <p className="text-[11px] text-slate-400 truncate">{session.userData.email || 'Administrator'}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3.5 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Admin
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Buka Menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 truncate">
                {SECTION_TITLES[section]}
              </h2>
              <p className="text-xs text-slate-500 truncate">{config.judulKegiatan}</p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs text-slate-500 font-semibold whitespace-nowrap shrink-0">
            <span>{stats.totalSiswa} Peserta</span>
            <span aria-hidden="true">·</span>
            <span>{stats.mapelAktif} Mapel Aktif</span>
            <span aria-hidden="true">·</span>
            <span>{stats.totalSoal} Soal</span>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto fade-in">
          {section === 'dashboard' && (
            <AdminDashboard
              stats={stats}
              analytics={analytics}
              onRefreshAnalytics={() => void handleRefreshAnalytics()}
            />
          )}

          {section === 'tingkat' && (
            <AdminTingkatView
              tingkat={tingkat}
              onReload={() => void loadWorkspace(false)}
              onSetLoading={onSetLoading}
            />
          )}

          {section === 'siswa' && (
            <AdminSiswaView
              siswa={siswa}
              tingkat={tingkat}
              onReload={() => void loadWorkspace(false)}
              onSetLoading={onSetLoading}
            />
          )}

          {section === 'mapel' && (
            <AdminMapelView
              mapel={mapel}
              tingkat={tingkat}
              onReload={() => void loadWorkspace(false)}
              onSetLoading={onSetLoading}
            />
          )}

          {section === 'inputsoal' && (
            <AdminInputSoalView
              mapel={mapel}
              tingkat={tingkat}
              editingSoal={editingSoal}
              onClearEdit={() => setEditingSoal(null)}
              onReload={() => {
                setEditingSoal(null);
                void loadWorkspace(false);
              }}
              onSetLoading={onSetLoading}
            />
          )}

          {section === 'banksoal' && (
            <AdminBankSoalView
              soal={soal}
              mapel={mapel}
              tingkat={tingkat}
              onEditSoal={(item) => {
                setEditingSoal(item);
                setSection('inputsoal');
              }}
              onReload={() => void loadWorkspace(false)}
              onSetLoading={onSetLoading}
            />
          )}

          {section === 'hasil' && (
            <AdminHasilView mapel={mapel} tingkat={tingkat} onSetLoading={onSetLoading} />
          )}

          {section === 'susulan' && (
            <AdminSusulanView
              config={config}
              mapel={mapel}
              tingkat={tingkat}
              onSetLoading={onSetLoading}
            />
          )}

          {section === 'pengaturan' && (
            <AdminPengaturanView
              config={config}
              mapel={mapel}
              tingkat={tingkat}
              googleSitePages={googleSitePages}
              accessToken={session.accessToken}
              onReload={() => void loadWorkspace(false)}
              onConfigSaved={onConfigUpdate}
              onOpenSetupGuide={onOpenSetupGuide}
              onSetLoading={onSetLoading}
            />
          )}
        </main>
      </div>
    </div>
  );
}
