import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const WORKSPACE_ROOT = path.resolve(process.cwd());

app.use(express.json({ limit: '4mb' }));

const DEFAULT_PUBLIC_SUPABASE_URL = 'https://rbcpjgppwyohfnsawpxi.supabase.co';
const DEFAULT_PUBLIC_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJiY3BqZ3Bwd3lvaGZuc2F3cHhpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzI1NDQsImV4cCI6MjExMTcwODU0NH0.mKs2FqYkFhKA2EvzjDhT4P7Yt7awkFyhlLSYEeKEoKA';
const DEFAULT_GOOGLE_SITE_URL = 'https://sites.google.com/view/mahikatech2026/untitled-page';

function getSupabaseServerClient(bearerToken?: string) {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_PUBLIC_SUPABASE_URL).trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_PUBLIC_SUPABASE_ANON_KEY).trim();
  if (!url || (!serviceKey && !anonKey)) return null;

  const key = serviceKey || anonKey;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: !serviceKey && bearerToken ? { headers: { Authorization: `Bearer ${bearerToken}` } } : undefined,
  });
}

async function verifyAdminFromRequest(req: Request): Promise<{ ok: boolean; token?: string; error?: string }> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, error: 'Token otorisasi tidak ditemukan. Login sebagai Admin terlebih dahulu.' };
  }

  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_PUBLIC_SUPABASE_URL).trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_PUBLIC_SUPABASE_ANON_KEY).trim();
  if (!url || !anonKey) {
    return { ok: false, error: 'Konfigurasi Supabase server belum lengkap.' };
  }

  const userClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData.user) {
    return { ok: false, error: 'Sesi Admin tidak valid atau telah kedaluwarsa.' };
  }

  const { data: profile, error: profErr } = await userClient
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .single();

  if (profErr || !profile || profile.role !== 'admin') {
    return { ok: false, error: 'Akses ditolak: hanya akun Admin yang diizinkan.' };
  }

  return { ok: true, token };
}

function validateSafeGoogleSitesUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    // Allowlist sites.google.com only (blocks SSRF to internal/metadata IPs)
    if (host !== 'sites.google.com') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlToExcerpt(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

function extractTitleFromHtml(html: string, fallbackUrl: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (m && m[1]) {
    const clean = decodeHtmlEntities(m[1]).replace(/\s+/g, ' ').trim();
    if (clean) return clean;
  }
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1 && h1[1]) {
    const clean = decodeHtmlEntities(h1[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (clean) return clean;
  }
  return fallbackUrl;
}

app.get('/api/health', (_req: Request, res: Response) => {
  const viteUrl = (process.env.VITE_SUPABASE_URL || DEFAULT_PUBLIC_SUPABASE_URL).trim();
  const viteAnon = (process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_PUBLIC_SUPABASE_ANON_KEY).trim();
  const serverUrl = (process.env.SUPABASE_URL || viteUrl).trim();
  const serverKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || viteAnon).trim();
  const gsiteDefault = (process.env.GOOGLE_SITE_URL || DEFAULT_GOOGLE_SITE_URL).trim();
  res.json({
    supabaseConfigured: Boolean(viteUrl && viteAnon),
    serverSupabaseConfigured: Boolean(serverUrl && serverKey),
    googleSitesConfigured: Boolean(gsiteDefault),
    defaultGoogleSiteUrl: gsiteDefault,
  });
});

app.get('/api/setup/files', (_req: Request, res: Response) => {
  try {
    const safeRead = (relPath: string) => {
      const fullPath = path.resolve(WORKSPACE_ROOT, relPath);
      if (!fullPath.startsWith(WORKSPACE_ROOT + path.sep)) {
        throw new Error('Invalid file path');
      }
      return fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : '';
    };

    res.json({
      success: true,
      sqlSchema: safeRead('supabase_schema.sql'),
      googleSitesEmbedHtml: safeRead('public/google-sites-embed.html'),
      tutorialMd: safeRead('TUTORIAL_SUPABASE_GOOGLE_SITES.md'),
      envExample: safeRead('.env.example'),
      serverTs: safeRead('server.ts'),
      fileIndex: [
        { path: 'supabase_schema.sql', desc: 'Struktur 10 tabel PostgreSQL, trigger bcrypt, RPC ujian, RLS, Storage bucket, & Realtime.' },
        { path: 'public/google-sites-embed.html', desc: 'Kode lengkap standalone HTML + JS untuk ditempel di Google Sites -> Sisipkan -> Sematkan -> Sematkan Kode.' },
        { path: 'TUTORIAL_SUPABASE_GOOGLE_SITES.md', desc: 'Panduan lengkap tahap demi tahap & cara menemukan semua URL/Key Supabase + Google Sites.' },
        { path: '.env.example', desc: 'Daftar nama Environment Variables / Secrets (Supabase & Google Sites).' },
        { path: 'server.ts', desc: 'Server Express backend untuk sinkronisasi halaman Google Sites dan impor soal [CBT_SOAL].' },
        { path: 'src/lib/supabase.ts', desc: 'Inisialisasi klien Supabase Web App (dengan fallback iframe Google Sites).' },
        { path: 'src/lib/cbtApi.ts', desc: 'Kumpulan fungsi CRUD master data, auth, & RPC ujian Supabase.' },
        { path: 'src/lib/exportHelpers.ts', desc: 'Generator Template Excel (termasuk Template Menjodohkan), parser import Excel, ekspor CSV & PDF.' },
        { path: 'src/components/*', desc: 'Komponen UI modular: LoginPage, AdminWorkspace, StudentWorkspace, ExamEngine, SetupGuideModal.' },
      ],
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Gagal membaca berkas setup.',
    });
  }
});

app.post('/api/google-sites/sync', async (req: Request, res: Response) => {
  try {
    const auth = await verifyAdminFromRequest(req);
    if (!auth.ok) {
      return res.status(401).json({ success: false, message: auth.error });
    }

    const db = getSupabaseServerClient(auth.token);
    if (!db) {
      return res.status(500).json({ success: false, message: 'Koneksi database Supabase server belum tersedia.' });
    }

    const rawInput = String(req.body?.siteUrl || process.env.GOOGLE_SITE_URL || DEFAULT_GOOGLE_SITE_URL).trim();
    if (!rawInput) {
      return res.status(400).json({
        success: false,
        message: 'Masukkan URL Google Sites (contoh: https://sites.google.com/view/cbtsekolah) terlebih dahulu.',
      });
    }

    const normalizedUrl = rawInput.startsWith('http') ? rawInput : `https://${rawInput}`;
    const parsedUrl = validateSafeGoogleSitesUrl(normalizedUrl);
    if (!parsedUrl) {
      return res.status(400).json({
        success: false,
        message: 'URL harus menggunakan HTTPS dan domain resmi https://sites.google.com/...',
      });
    }

    const cleanOriginUrl = `${parsedUrl.origin}${parsedUrl.pathname.replace(/\/$/, '')}`;
    const rootResp = await fetch(cleanOriginUrl, {
      headers: { Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(12000),
    });
    if (!rootResp.ok) {
      return res.status(502).json({
        success: false,
        message: `Gagal mengakses Google Sites (${rootResp.status}). Pastikan situs sudah dipublikasikan dan bersifat Publik.`,
      });
    }

    const rootHtml = await rootResp.text();

    // Determine site prefix (e.g. /view/namasitus) to discover subpages on the same Google Site
    const segments = parsedUrl.pathname.split('/').filter(Boolean);
    const basePrefix = segments.length >= 2 ? `/${segments[0]}/${segments[1]}` : parsedUrl.pathname;

    const discoveredUrls = new Set<string>([cleanOriginUrl]);
    const hrefRegex = /href=["']([^"'#]+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = hrefRegex.exec(rootHtml)) !== null && discoveredUrls.size < 12) {
      try {
        const candidate = new URL(m[1], parsedUrl.origin);
        if (
          candidate.protocol === 'https:' &&
          candidate.hostname.toLowerCase() === 'sites.google.com' &&
          candidate.pathname.startsWith(basePrefix)
        ) {
          discoveredUrls.add(`${candidate.origin}${candidate.pathname.replace(/\/$/, '')}`);
        }
      } catch {
        // ignore invalid href
      }
    }

    const nowIso = new Date().toISOString();
    const buildPageRow = (pageUrl: string, html: string) => {
      const pUrl = new URL(pageUrl);
      const pageId =
        pUrl.pathname
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 180) || 'home';
      return {
        page_id: pageId,
        site_url: cleanOriginUrl,
        title: extractTitleFromHtml(html, pageUrl),
        url: pageUrl,
        content_html: html,
        excerpt: stripHtmlToExcerpt(html),
        synced_at: nowIso,
      };
    };

    const pagesToUpsert = [buildPageRow(cleanOriginUrl, rootHtml)];
    const extraUrls = Array.from(discoveredUrls).filter((u) => u !== cleanOriginUrl);

    await Promise.all(
      extraUrls.map(async (subUrl) => {
        try {
          const r = await fetch(subUrl, {
            headers: { Accept: 'text/html,application/xhtml+xml' },
            signal: AbortSignal.timeout(8000),
          });
          if (r.ok) {
            const subHtml = await r.text();
            pagesToUpsert.push(buildPageRow(subUrl, subHtml));
          }
        } catch {
          // ignore failing subpage
        }
      })
    );

    const { error: upsertErr } = await db
      .from('google_sites_pages')
      .upsert(pagesToUpsert, { onConflict: 'page_id' });

    if (upsertErr) {
      return res.status(500).json({ success: false, message: 'Gagal menyimpan ke Supabase: ' + upsertErr.message });
    }

    const siteIdSlug = segments.slice(0, 2).join('/') || parsedUrl.hostname;
    await db
      .from('config')
      .update({
        google_site_id: siteIdSlug,
        google_site_url: cleanOriginUrl,
        google_site_last_sync: nowIso,
      })
      .eq('id', 1);

    const { data: latestPages } = await db
      .from('google_sites_pages')
      .select('*')
      .order('synced_at', { ascending: false });

    res.json({
      success: true,
      syncedCount: pagesToUpsert.length,
      pages: latestPages || [],
      message: `Sinkronisasi berhasil! ${pagesToUpsert.length} halaman Google Sites tersimpan di Supabase.`,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Terjadi kesalahan saat sinkronisasi Google Sites.',
    });
  }
});

app.post('/api/google-sites/import-soal', async (req: Request, res: Response) => {
  try {
    const auth = await verifyAdminFromRequest(req);
    if (!auth.ok) {
      return res.status(401).json({ success: false, message: auth.error });
    }

    const db = getSupabaseServerClient(auth.token);
    if (!db) {
      return res.status(500).json({ success: false, message: 'Koneksi database Supabase server belum tersedia.' });
    }

    const pageId = String(req.body?.pageId || '').trim();
    const targetMapelId = String(req.body?.targetMapelId || '').trim();
    const targetTingkat = String(req.body?.targetTingkat || '').trim();

    if (!pageId || !targetMapelId || !targetTingkat) {
      return res.status(400).json({
        success: false,
        message: 'Pilih halaman Google Sites, Mapel target, dan Tingkat terlebih dahulu.',
      });
    }

    const { data: page, error: pageErr } = await db
      .from('google_sites_pages')
      .select('*')
      .eq('page_id', pageId)
      .single();

    if (pageErr || !page) {
      return res.status(404).json({ success: false, message: 'Halaman Google Sites tidak ditemukan.' });
    }

    const html = String(page.content_html || '');
    const cleanJsonCandidate = (raw: string) =>
      decodeHtmlEntities(
        raw
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/(?:p|div|li)>/gi, '\n')
          .replace(/<[^>]+>/g, '')
      ).trim();

    // Cari blok [CBT_SOAL]...[/CBT_SOAL] atau <pre><code>...</code></pre> yang berisi JSON valid
    let parsed: unknown = null;
    const candidates: string[] = [];
    for (const m of html.matchAll(/\[CBT_SOAL\]([\s\S]*?)\[\/CBT_SOAL\]/gi)) {
      if (m[1]) candidates.push(m[1]);
    }
    for (const m of html.matchAll(/<pre[^>]*>\s*(?:<code[^>]*>)?([\s\S]*?)(?:<\/code>)?\s*<\/pre>/gi)) {
      if (m[1]) candidates.push(m[1]);
    }

    for (const cand of candidates) {
      const cleaned = cleanJsonCandidate(cand);
      if (!cleaned.startsWith('[') && !cleaned.startsWith('{')) continue;
      try {
        parsed = JSON.parse(cleaned);
        break;
      } catch {
        // try next block
      }
    }

    if (!parsed) {
      return res.status(400).json({
        success: false,
        message: 'Halaman Google Sites ini belum memuat blok JSON soal yang valid ([CBT_SOAL] [...] [/CBT_SOAL]).',
      });
    }

    const items = Array.isArray(parsed) ? parsed : [parsed];
    if (items.length === 0) {
      return res.status(400).json({ success: false, message: 'Array JSON soal kosong.' });
    }

    const { data: existingSoal } = await db
      .from('soal')
      .select('no_urut')
      .eq('id_mapel', targetMapelId)
      .order('no_urut', { ascending: false })
      .limit(1);

    let nextNo = existingSoal && existingSoal.length > 0 ? (Number(existingSoal[0].no_urut) || 0) + 1 : 1;

    const normalizeTipe = (tRaw: unknown): string => {
      const s = String(tRaw || '').trim().toLowerCase();
      if (s === 'pg' || s === 'pilihan ganda') return 'Pilihan Ganda';
      if (s === 'pg kompleks' || s === 'pgk' || s === 'pilihan ganda kompleks') return 'PG Kompleks';
      if (s === 'pg kategori' || s === 'kategori' || s === 'pg kompleks benar/salah' || s === 'benar/salah') {
        return 'PG Kompleks Benar/Salah';
      }
      if (s === 'opsi menjodohkan' || s === 'menjodohkan' || s === 'jodohkan' || s === 'matching') return 'Menjodohkan';
      if (s === 'essay' || s === 'uraian' || s === 'isian') return 'Essay';
      return String(tRaw || 'Pilihan Ganda').trim();
    };

    const splitMatchSec = (raw: string, isPremis: boolean): Record<string, string> => {
      const cleaned = raw.trim();
      if (!cleaned) return {};
      const parts = cleaned.includes('|')
        ? cleaned.split('|')
        : cleaned.includes('\n')
          ? cleaned.split(/\r?\n/)
          : cleaned.includes(';')
            ? cleaned.split(';')
            : [cleaned];
      const out: Record<string, string> = {};
      const max = isPremis ? 5 : 8;
      const pfx = isPremis ? 'P' : 'R';
      parts.map((s) => s.trim()).filter(Boolean).slice(0, max).forEach((item, idx) => {
        out[pfx + (idx + 1)] = item.replace(/^(?:[PR]\d+|[A-Ha-h]|\d+)[.\):\-\s]+\s*/i, '').trim() || item;
      });
      return out;
    };

    const parseOpsiServer = (normTipe: string, q: Record<string, unknown>): Record<string, unknown> => {
      if (normTipe === 'Menjodohkan' && (q.premis || q.respons) && typeof q.opsi !== 'object') {
        const pObj = typeof q.premis === 'object' && q.premis !== null
          ? q.premis
          : splitMatchSec(String(q.premis || '').replace(/^PREMIS\s*:\s*/i, ''), true);
        const rObj = typeof q.respons === 'object' && q.respons !== null
          ? q.respons
          : splitMatchSec(String(q.respons || '').replace(/^RESPONS\s*:\s*/i, ''), false);
        return { premis: pObj, respons: rObj };
      }
      if (typeof q.opsi === 'object' && q.opsi !== null) return q.opsi as Record<string, unknown>;
      const raw = String(q.opsi || '').trim();
      if (!raw) return {};
      try {
        const obj = JSON.parse(raw);
        if (typeof obj === 'object' && obj !== null) return obj as Record<string, unknown>;
      } catch {
        // parse pipe syntax
      }
      if (normTipe === 'Pilihan Ganda' || normTipe === 'PG Kompleks') {
        const parts = (raw.includes('|') ? raw.split('|') : raw.split(/\r?\n/)).map((s) => s.trim());
        const out: Record<string, string> = {};
        ['A', 'B', 'C', 'D', 'E'].forEach((l, i) => {
          out[l] = parts[i] ? parts[i].replace(/^[a-eA-E][.\):\s]+\s*/, '').trim() || parts[i] : '';
        });
        return out;
      }
      if (normTipe === 'PG Kompleks Benar/Salah') {
        const out: Record<string, string> = {};
        (raw.includes('|') ? raw.split('|') : raw.split(/\r?\n/)).map((s) => s.trim()).filter(Boolean).forEach((p, i) => {
          if (i < 10) out['S' + (i + 1)] = p.replace(/^(?:S?\d+)[.\):\s]+\s*/i, '').trim() || p;
        });
        return out;
      }
      if (normTipe === 'Menjodohkan') {
        let pSec = raw;
        let rSec = '';
        if (raw.includes('||')) {
          const secs = raw.split('||');
          pSec = secs[0] || '';
          rSec = secs.slice(1).join('||') || '';
        } else if (/RESPONS\s*:/i.test(raw)) {
          const idx = raw.search(/RESPONS\s*:/i);
          pSec = raw.slice(0, idx);
          rSec = raw.slice(idx);
        }
        return {
          premis: splitMatchSec(pSec.replace(/^PREMIS\s*:\s*/i, ''), true),
          respons: splitMatchSec(rSec.replace(/^RESPONS\s*:\s*/i, ''), false),
        };
      }
      return {};
    };

    const parseKunciServer = (normTipe: string, kunciRaw: unknown): string => {
      if (typeof kunciRaw === 'object' && kunciRaw !== null) return JSON.stringify(kunciRaw);
      const str = String(kunciRaw || '').trim();
      if (!str) return '';
      if (normTipe === 'Menjodohkan') {
        try {
          const obj = JSON.parse(str);
          if (typeof obj === 'object' && obj !== null) return JSON.stringify(obj);
        } catch {
          // parse pairs
        }
        const kObj: Record<string, string> = {};
        str.split(/[|,\n;]+/).map((s) => s.trim()).filter(Boolean).forEach((pair) => {
          const m = pair.match(/^(.*?)\s*(?:->|:|=|-)\s*(.*)$/);
          if (m) {
            const pk = /^\d+$/.test(m[1].trim()) ? `P${m[1].trim()}` : m[1].trim().toUpperCase();
            const rk = /^\d+$/.test(m[2].trim()) ? `R${m[2].trim()}` : m[2].trim().toUpperCase();
            if (pk && rk) kObj[pk] = rk;
          }
        });
        return JSON.stringify(kObj);
      }
      if (normTipe === 'PG Kompleks Benar/Salah') {
        try {
          const obj = JSON.parse(str);
          if (typeof obj === 'object' && obj !== null) return JSON.stringify(obj);
        } catch {
          // parse pipe
        }
        const kObj: Record<string, string> = {};
        str.split(/[|\n]+/).map((s) => s.trim()).filter(Boolean).forEach((ans, idx) => {
          kObj['S' + (idx + 1)] = ans.toLowerCase().startsWith('b') ? 'Benar' : ans.toLowerCase().startsWith('s') ? 'Salah' : ans;
        });
        return JSON.stringify(kObj);
      }
      return str;
    };

    const inserts = items.map((q: Record<string, unknown>) => {
      const normTipe = normalizeTipe(q.tipe);
      return {
        no_urut: Number(q.no_urut || q.noUrut) || nextNo++,
        id_mapel: targetMapelId,
        tingkat: targetTingkat,
        tipe: normTipe,
        pertanyaan: String(q.pertanyaan || ''),
        opsi: parseOpsiServer(normTipe, q),
        kunci: parseKunciServer(normTipe, q.kunci),
        bobot: Number(q.bobot) || 1,
        gambar: String(q.gambar || ''),
      };
    });

    const { error: insErr } = await db.from('soal').insert(inserts);
    if (insErr) {
      return res.status(500).json({ success: false, message: 'Gagal menyimpan soal: ' + insErr.message });
    }

    res.json({
      success: true,
      importedCount: inserts.length,
      message: `Berhasil mengimpor ${inserts.length} soal dari halaman "${page.title}" ke mapel ${targetMapelId}!`,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Gagal memproses JSON soal dari halaman Google Sites.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(WORKSPACE_ROOT, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CBT Pro 2026 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
