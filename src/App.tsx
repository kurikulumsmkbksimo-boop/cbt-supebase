import { useCallback, useEffect, useState } from 'react';
import type {
  AppConfig,
  AuthSession,
  ExamSoalItem,
  PendingSubmission,
} from './types/cbt';
import {
  DEFAULT_CONFIG,
  getInitialConfig,
  restoreAdminSession,
  signOutAdmin,
  submitExamAnswers,
} from './lib/cbtApi';
import { safeStorage, supabase } from './lib/supabase';
import { showMewahNotif, showToast } from './lib/exportHelpers';
import { LoginPage } from './components/LoginPage';
import { AdminWorkspace } from './components/AdminWorkspace';
import { StudentWorkspace } from './components/StudentWorkspace';
import { ExamEngine } from './components/ExamEngine';
import { SetupGuideModal, type SetupGuideTab } from './components/SetupGuideModal';

const PENDING_QUEUE_KEY = 'cbt_pending_submit_queue';
const ACTIVE_SESSION_KEY = 'cbt_active_session_v1';

function readStoredSession(): AuthSession | null {
  try {
    const raw = safeStorage.getItem(ACTIVE_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && (parsed.role === 'admin' || parsed.role === 'siswa') && parsed.userData) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function writeStoredSession(sess: AuthSession | null) {
  try {
    if (sess) {
      safeStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(sess));
    } else {
      safeStorage.removeItem(ACTIVE_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

function readPendingQueue(): PendingSubmission[] {
  try {
    const raw = safeStorage.getItem(PENDING_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as PendingSubmission[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [hasAnyAdmin, setHasAnyAdmin] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(() => readStoredSession());
  const [activeExam, setActiveExam] = useState<{
    idMapel: string;
    namaMapel: string;
    durasiDetik: number;
    soal: ExamSoalItem[];
  } | null>(null);
  const [pendingQueue, setPendingQueue] = useState<PendingSubmission[]>(() => readPendingQueue());

  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('Memuat Sistem...');
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupTab, setSetupTab] = useState<SetupGuideTab>('wizard');

  const updateSession = useCallback((next: AuthSession | null) => {
    writeStoredSession(next);
    setSession(next);
  }, []);

  const handleSetLoading = useCallback((isLoading: boolean, text?: string) => {
    setLoading(isLoading);
    if (text) setLoadingText(text);
  }, []);

  const persistQueue = useCallback((next: PendingSubmission[]) => {
    setPendingQueue(next);
    try {
      safeStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const handleQueueOfflineSubmission = useCallback(
    (item: PendingSubmission) => {
      const current = readPendingQueue();
      const filtered = current.filter(
        (x) => !(x.nis === item.nis && x.idMapel === item.idMapel)
      );
      persistQueue([...filtered, item]);
    },
    [persistQueue]
  );

  const flushPendingQueue = useCallback(
    async (silent = false) => {
      const queue = readPendingQueue();
      if (!queue.length) return;
      if (!silent) handleSetLoading(true, 'Mengirim Ulang Antrean Jawaban...');

      const remaining: PendingSubmission[] = [];
      let sentCount = 0;

      for (const item of queue) {
        try {
          const res = await submitExamAnswers(item.nis, item.idMapel, item.jawaban);
          if (res.success || !res.retryable) {
            sentCount += 1;
          } else {
            remaining.push(item);
          }
        } catch {
          remaining.push(item);
        }
      }

      persistQueue(remaining);
      if (!silent) {
        handleSetLoading(false);
        if (sentCount > 0 && remaining.length === 0) {
          showMewahNotif(
            'Antrean Terkirim',
            `${sentCount} paket jawaban berhasil dikirim ke server Supabase.`,
            'success'
          );
        } else if (remaining.length > 0) {
          showToast(`Masih ada ${remaining.length} antrean gagal terkirim.`, 'warning');
        }
      }
    },
    [handleSetLoading, persistQueue]
  );

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const saved = readStoredSession();
      const [cfgRes, adminSess] = await Promise.all([
        getInitialConfig(),
        saved?.role === 'siswa' ? Promise.resolve(null) : restoreAdminSession(saved),
      ]);
      if (!active) return;
      setConfig(cfgRes.config);
      setHasAnyAdmin(cfgRes.hasAnyAdmin);

      if (saved?.role === 'siswa') {
        updateSession(saved);
      } else if (adminSess) {
        updateSession(adminSess);
      } else if (saved?.role === 'admin') {
        updateSession(null);
      }

      if (navigator.onLine && readPendingQueue().length > 0) {
        void flushPendingQueue(true);
      }
    };
    void bootstrap();

    const authSub = supabase?.auth.onAuthStateChange((event, sbSession) => {
      if (!active) return;
      if (
        (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION') &&
        sbSession?.user
      ) {
        setSession((prev) => {
          if (prev?.role === 'siswa') return prev;
          const next: AuthSession = prev?.role === 'admin'
            ? {
                ...prev,
                accessToken: sbSession.access_token,
                refreshToken: sbSession.refresh_token,
              }
            : {
                role: 'admin',
                accessToken: sbSession.access_token,
                refreshToken: sbSession.refresh_token,
                userData: {
                  id: sbSession.user.id,
                  email: sbSession.user.email || '',
                  nama:
                    (typeof sbSession.user.user_metadata?.nama === 'string'
                      ? sbSession.user.user_metadata.nama
                      : '') || 'Master Administrator',
                },
              };
          writeStoredSession(next);
          return next;
        });
      } else if (event === 'SIGNED_OUT') {
        setSession((prev) => {
          if (prev?.role === 'siswa') return prev;
          writeStoredSession(null);
          return null;
        });
      }
    });

    const onOnline = () => {
      if (readPendingQueue().length > 0) {
        void flushPendingQueue(true);
      }
    };
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      authSub?.data.subscription.unsubscribe();
      window.removeEventListener('online', onOnline);
    };
  }, [flushPendingQueue, updateSession]);

  const handleOpenSetupGuide = useCallback((tab: SetupGuideTab) => {
    setSetupTab(tab);
    setSetupOpen(true);
  }, []);

  const handleLogout = useCallback(async () => {
    if (session?.role === 'admin') {
      await signOutAdmin();
    }
    setActiveExam(null);
    updateSession(null);
  }, [session?.role, updateSession]);

  return (
    <>
      {loading && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-[2px] z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl px-6 py-5 shadow-2xl border border-slate-200 flex items-center gap-3.5 max-w-sm w-full">
            <div className="w-6 h-6 border-[3px] border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />
            <span className="text-xs font-bold text-slate-800">{loadingText}</span>
          </div>
        </div>
      )}

      {!session && (
        <LoginPage
          config={config}
          hasAnyAdmin={hasAnyAdmin}
          pendingQueue={pendingQueue}
          onFlushPending={() => void flushPendingQueue(false)}
          onLoginSuccess={(nextSession) => updateSession(nextSession)}
          onOpenSetupGuide={handleOpenSetupGuide}
          onSetLoading={handleSetLoading}
        />
      )}

      {session?.role === 'admin' && (
        <AdminWorkspace
          session={session}
          config={config}
          onConfigUpdate={setConfig}
          onLogout={() => void handleLogout()}
          onOpenSetupGuide={handleOpenSetupGuide}
          onSetLoading={handleSetLoading}
        />
      )}

      {session?.role === 'siswa' && !activeExam && (
        <StudentWorkspace
          session={session}
          config={config}
          pendingQueue={pendingQueue}
          onFlushPending={() => void flushPendingQueue(false)}
          onStartExam={(exam) => setActiveExam(exam)}
          onConfigUpdate={setConfig}
          onLogout={() => void handleLogout()}
          onSetLoading={handleSetLoading}
        />
      )}

      {session?.role === 'siswa' && activeExam && (
        <ExamEngine
          session={session}
          config={config}
          examData={activeExam}
          onQueueOfflineSubmission={handleQueueOfflineSubmission}
          onFinishExam={() => setActiveExam(null)}
          onForceLogoutBlocked={() => void handleLogout()}
          onSetLoading={handleSetLoading}
        />
      )}

      <SetupGuideModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        initialTab={setupTab}
      />
    </>
  );
}
