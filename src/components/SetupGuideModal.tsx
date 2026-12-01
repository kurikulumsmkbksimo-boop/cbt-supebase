import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FolderSearch,
  KeyRound,
  ListChecks,
  X,
} from 'lucide-react';

export type SetupGuideTab = 'wizard' | 'tutorial' | 'sql' | 'googlesites' | 'lokasi';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: SetupGuideTab;
}

interface FileIndexItem {
  path: string;
  desc: string;
}

const SQL_CHECK_TABLES = `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;`;

const GSITES_CONFIG_SNIPPET = `<script>
  window.CBT_CONFIG = {
    SUPABASE_URL: "https://rbcpjgppwyohfnsawpxi.supabase.co",
    SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJiY3BqZ3Bwd3lvaGZuc2F3cHhpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzI1NDQsImV4cCI6MjExMTcwODU0NH0.mKs2FqYkFhKA2EvzjDhT4P7Yt7awkFyhlLSYEeKEoKA",
    GOOGLE_SITE_URL: "https://sites.google.com/view/mahikatech2026/untitled-page"
  };
</script>`;

const GSITES_SOAL_SNIPPET = `[CBT_SOAL]
[
  {
    "no_urut": 1,
    "tipe": "Pilihan Ganda",
    "pertanyaan": "Berapakah hasil dari 12 x 8 + 4?",
    "opsi": {"A":"96","B":"100","C":"104","D":"108","E":"112"},
    "kunci": "B",
    "bobot": 2
  },
  {
    "no_urut": 2,
    "tipe": "Menjodohkan",
    "pertanyaan": "Pasangkan bangun datar berikut dengan rumus luasnya!",
    "opsi": {
      "premis": {"P1": "Persegi", "P2": "Segitiga", "P3": "Lingkaran"},
      "respons": {"R1": "phi x r^2", "R2": "sisi x sisi", "R3": "1/2 x alas x tinggi"}
    },
    "kunci": {"P1": "R2", "P2": "R3", "P3": "R1"},
    "bobot": 5
  }
]
[/CBT_SOAL]`;

const SECRETS_LIST_TEXT = `VITE_SUPABASE_URL=https://PROJECT_ID_ANDA.supabase.co
VITE_SUPABASE_ANON_KEY=PASTE_ANON_PUBLIC_KEY_ANDA
SUPABASE_URL=https://PROJECT_ID_ANDA.supabase.co
SUPABASE_ANON_KEY=PASTE_ANON_PUBLIC_KEY_ANDA
SUPABASE_SERVICE_ROLE_KEY=PASTE_SERVICE_ROLE_KEY_OPSIONAL
GOOGLE_SITE_URL=https://sites.google.com/view/cbtsekolahanda`;

export function SetupGuideModal({ open, onClose, initialTab = 'wizard' }: SetupGuideModalProps) {
  const [activeTab, setActiveTab] = useState<SetupGuideTab>(initialTab);
  const [sqlSchema, setSqlSchema] = useState('');
  const [gsitesHtml, setGsitesHtml] = useState('');
  const [tutorialMd, setTutorialMd] = useState('');
  const [envExample, setEnvExample] = useState('');
  const [serverTs, setServerTs] = useState('');
  const [fileIndex, setFileIndex] = useState<FileIndexItem[]>([]);
  const [extraCodeView, setExtraCodeView] = useState<'env' | 'server'>('env');
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [doneSteps, setDoneSteps] = useState<Record<number, boolean>>({ 1: true });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch('/api/setup/files')
      .then((r) => r.json())
      .then((res) => {
        if (!active || !res.success) return;
        setSqlSchema(res.sqlSchema || '');
        setGsitesHtml(res.googleSitesEmbedHtml || '');
        setTutorialMd(res.tutorialMd || '');
        setEnvExample(res.envExample || '');
        setServerTs(res.serverTs || '');
        setFileIndex(Array.isArray(res.fileIndex) ? res.fileIndex : []);
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const copyText = async (text: string, key: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const downloadFile = (content: string, filename: string) => {
    if (!content) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const currentContent =
    activeTab === 'sql'
      ? sqlSchema
      : activeTab === 'googlesites'
        ? gsitesHtml
        : activeTab === 'lokasi'
          ? extraCodeView === 'env'
            ? envExample
            : serverTs
          : tutorialMd;

  const currentFilename =
    activeTab === 'sql'
      ? 'supabase_schema.sql'
      : activeTab === 'googlesites'
        ? 'google-sites-embed.html'
        : activeTab === 'lokasi'
          ? extraCodeView === 'env'
            ? '.env.example'
            : 'server.ts'
          : 'TUTORIAL_SUPABASE_GOOGLE_SITES.md';

  const toggleStep = (step: number) => {
    setDoneSteps((prev) => ({ ...prev, [step]: !prev[step] }));
  };

  const copyId = activeTab + (activeTab === 'lokasi' ? extraCodeView : '');

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 z-[90] flex items-center justify-center p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Pusat Kode Supabase + Google Sites &amp; Panduan 1-Klik
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tinggal klik tombol Salin / Unduh di setiap langkah tanpa perlu mencari-cari file secara manual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('wizard')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'wizard' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              1-Klik Copy &amp; Langkah
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sql')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'sql' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              SQL Supabase
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('googlesites')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'googlesites' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              HTML Google Sites
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lokasi')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'lokasi' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderSearch className="w-3.5 h-3.5" />
              Lokasi File &amp; Key
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tutorial')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'tutorial' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Tutorial Lengkap
            </button>
          </div>

          {activeTab !== 'wizard' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyText(currentContent, copyId)}
                disabled={!currentContent}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copiedKey === copyId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === copyId ? 'Tersalin!' : 'Salin Semua'}
              </button>
              <button
                type="button"
                onClick={() => downloadFile(currentContent, currentFilename)}
                disabled={!currentContent}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh {currentFilename}
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-slate-50 cbt-scroll space-y-5">
          {loading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-500">Memuat berkas...</div>
          ) : activeTab === 'wizard' ? (
            <div className="space-y-4">
              {/* LANGKAH 1 */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleStep(1)}
                    className="flex items-center gap-2.5 text-left"
                  >
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 ${doneSteps[1] ? 'text-emerald-600' : 'text-slate-300'}`}
                    />
                    <div>
                      <span className="text-[11px] font-bold text-blue-700 uppercase">Langkah 1 — Database Supabase</span>
                      <h4 className="text-sm font-bold text-slate-900">
                        Jalankan SQL Schema (Aman dijalankan ulang untuk update kolom Google Sites)
                      </h4>
                    </div>
                  </button>
                  <a
                    href="https://supabase.com/dashboard"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    Buka Supabase <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Salin &amp; jalankan skrip SQL di <b>Supabase -&gt; SQL Editor -&gt; New Query -&gt; Run</b>. Aman dijalankan ulang tanpa menghapus data yang sudah ada, dan otomatis menambahkan tabel <code>google_sites_pages</code> serta kolom Google Sites di tabel <code>config</code>.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(sqlSchema, 'w-sql')}
                    disabled={!sqlSchema}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    {copiedKey === 'w-sql' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'w-sql' ? 'SQL Tersalin!' : '1-Klik Copy Semua SQL Schema'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(SQL_CHECK_TABLES, 'w-chk')}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5"
                  >
                    {copiedKey === 'w-chk' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'w-chk' ? 'Query Tersalin!' : 'Copy Query Cek Daftar Tabel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile(sqlSchema, 'supabase_schema.sql')}
                    disabled={!sqlSchema}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Unduh .sql
                  </button>
                </div>
              </div>

              {/* LANGKAH 2 */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <button
                  type="button"
                  onClick={() => toggleStep(2)}
                  className="flex items-center gap-2.5 text-left"
                >
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 ${doneSteps[2] ? 'text-emerald-600' : 'text-slate-300'}`}
                  />
                  <div>
                    <span className="text-[11px] font-bold text-blue-700 uppercase">Langkah 2 — Kunci &amp; Secrets Supabase</span>
                    <h4 className="text-sm font-bold text-slate-900">
                      Ambil Project URL &amp; anon public Key dari Supabase Project Settings
                    </h4>
                  </div>
                </button>
                <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <p>1. Di Supabase, klik ikon roda gigi <b>Project Settings</b> (kiri bawah).</p>
                  <p>2. Klik <b>Data API</b> -&gt; Copy <b>Project URL</b> (contoh: <code>https://xyz.supabase.co</code>).</p>
                  <p>3. Klik <b>API Keys</b> -&gt; Copy <b>anon public</b> (untuk <code>VITE_SUPABASE_ANON_KEY</code> &amp; Embed Google Sites).</p>
                  <p>4. Buka panel <b>Secrets</b> (ikon kunci) di project ini, lalu pasang nama variabel berikut:</p>
                </div>
                <div className="relative">
                  <pre className="bg-slate-900 text-slate-100 p-3.5 rounded-xl text-[11px] font-mono overflow-x-auto">
                    {SECRETS_LIST_TEXT}
                  </pre>
                  <button
                    type="button"
                    onClick={() => void copyText(SECRETS_LIST_TEXT, 'w-env')}
                    className="mt-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {copiedKey === 'w-env' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'w-env' ? 'Daftar Secrets Tersalin!' : '1-Klik Copy Template Secrets (.env)'}
                  </button>
                </div>
              </div>

              {/* LANGKAH 3 */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleStep(3)}
                    className="flex items-center gap-2.5 text-left"
                  >
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 ${doneSteps[3] ? 'text-emerald-600' : 'text-slate-300'}`}
                    />
                    <div>
                      <span className="text-[11px] font-bold text-indigo-700 uppercase">Langkah 3 — Pasang di Google Sites</span>
                      <h4 className="text-sm font-bold text-slate-900">
                        Sematkan Kode (Embed Code) atau Sematkan URL Aplikasi ke Google Sites
                      </h4>
                    </div>
                  </button>
                  <a
                    href="https://sites.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    Buka Google Sites <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="text-xs text-slate-600 space-y-1 bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-200">
                  <p>1. Klik tombol <b>1-Klik Copy Kode HTML Google Sites</b> di bawah.</p>
                  <p>2. Buka <b>Google Sites</b> -&gt; menu kanan <b>Sisipkan (Insert)</b> -&gt; <b>Sematkan (Embed)</b> -&gt; tab <b>Sematkan kode (Embed code)</b>.</p>
                  <p>3. <b>Paste (Ctrl+V)</b> seluruh kode tersebut.</p>
                  <p>4. Ubah bagian paling atas (<code>window.CBT_CONFIG</code>) dengan Project URL, anon key Supabase, &amp; URL Google Sites Anda -&gt; klik <b>Berikutnya</b> -&gt; <b>Sisipkan</b> -&gt; perlebar bingkai -&gt; <b>Publikasikan</b>.</p>
                  <p className="pt-1 text-indigo-900"><i>Alternatif cepat:</i> pilih tab <b>Dengan URL</b> di menu Sematkan Google Sites, lalu tempel URL Aplikasi Web Anda yang sudah online.</p>
                </div>
                <pre className="bg-slate-900 text-amber-200 p-3.5 rounded-xl text-[11px] font-mono overflow-x-auto">
                  {GSITES_CONFIG_SNIPPET}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(gsitesHtml, 'w-html')}
                    disabled={!gsitesHtml}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    {copiedKey === 'w-html' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'w-html' ? 'HTML Google Sites Tersalin!' : '1-Klik Copy Kode HTML Google Sites Lengkap'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile(gsitesHtml, 'google-sites-embed.html')}
                    disabled={!gsitesHtml}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Unduh google-sites-embed.html
                  </button>
                </div>
              </div>

              {/* LANGKAH 4 */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <button
                  type="button"
                  onClick={() => toggleStep(4)}
                  className="flex items-center gap-2.5 text-left"
                >
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 ${doneSteps[4] ? 'text-emerald-600' : 'text-slate-300'}`}
                  />
                  <div>
                    <span className="text-[11px] font-bold text-emerald-700 uppercase">Langkah 4 — Admin Pertama &amp; Impor Soal Halaman Google Sites</span>
                    <h4 className="text-sm font-bold text-slate-900">
                      Daftar Admin Pertama &amp; Contoh Blok Soal Halaman Google Sites ([CBT_SOAL])
                    </h4>
                  </div>
                </button>
                <p className="text-xs text-slate-600">
                  Buka aplikasi Anda -&gt; pilih tab <b>Administrator</b> -&gt; klik <b>Daftar Admin Pertama</b>. Jika ingin menaruh bank soal di sub-halaman Google Sites (lewat Kotak Teks) untuk disinkronkan dan diimpor ke aplikasi, salin contoh format berikut:
                </p>
                <pre className="bg-slate-900 text-emerald-200 p-3.5 rounded-xl text-[11px] font-mono overflow-x-auto">
                  {GSITES_SOAL_SNIPPET}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyText(GSITES_SOAL_SNIPPET, 'w-soal')}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {copiedKey === 'w-soal' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'w-soal' ? 'Contoh Soal Tersalin!' : '1-Klik Copy Contoh [CBT_SOAL] Google Sites'}
                </button>
              </div>
            </div>
          ) : activeTab === 'lokasi' ? (
            <>
              <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FolderSearch className="w-4 h-4 text-blue-600" />
                  1. Peta Lokasi Semua File Kode di Folder Project
                </h4>
                <p className="text-xs text-slate-600">
                  Jika Anda membuka tab <b>Code / Files</b> di panel kanan AI Studio atau mengekstrak file ZIP hasil download, berikut posisi pasti setiap kode:
                </p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                  {fileIndex.map((item) => (
                    <div key={item.path} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
                      <code className="font-mono font-bold text-blue-700 shrink-0 min-w-[230px]">{item.path}</code>
                      <span className="text-slate-600">{item.desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-600" />
                  2. Petunjuk Detail Cara Menemukan URL, API Key Supabase &amp; URL Google Sites
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-900">A. Project URL &amp; Keys (Supabase)</div>
                    <p className="text-slate-600">1. Masuk ke <b>supabase.com</b> -&gt; pilih project Anda.</p>
                    <p className="text-slate-600">2. Klik ikon roda gigi <b>Project Settings</b> (kiri bawah).</p>
                    <p className="text-slate-600">3. Klik <b>Data API</b> -&gt; salin <b>Project URL</b> (<code>https://xxx.supabase.co</code>).</p>
                    <p className="text-slate-600">4. Klik <b>API Keys</b> -&gt; salin <b>anon public</b> (untuk <code>VITE_SUPABASE_ANON_KEY</code> &amp; Embed Google Sites) dan <b>service_role</b> (khusus Secret server).</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-900">B. Alamat Publik Google Sites</div>
                    <p className="text-slate-600">1. Buka <b>sites.google.com</b> -&gt; buka situs ujian sekolah Anda.</p>
                    <p className="text-slate-600">2. Klik tombol <b>Publikasikan (Publish)</b> di kanan atas agar situs dapat diakses publik.</p>
                    <p className="text-slate-600">3. Klik ikon salin tautan di bar atas -&gt; contoh hasil: <code>https://sites.google.com/view/cbtsekolah</code>.</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">3. Lihat Kode Server &amp; Environment (.env.example / server.ts)</h4>
                  <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setExtraCodeView('env')}
                      className={`px-3 py-1 rounded-md ${extraCodeView === 'env' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}
                    >
                      .env.example
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtraCodeView('server')}
                      className={`px-3 py-1 rounded-md ${extraCodeView === 'server' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}
                    >
                      server.ts
                    </button>
                  </div>
                </div>
                <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap">
                  {currentContent || 'Berkas tidak tersedia.'}
                </pre>
              </div>
            </>
          ) : (
            <pre className="bg-slate-900 text-slate-100 p-5 rounded-xl text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap">
              {currentContent || 'Berkas tidak tersedia.'}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
