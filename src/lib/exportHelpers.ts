import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AppConfig, HasilItem, SusulanItem } from '../types/cbt';
import { normalizeTipeSoal } from './cbtApi';

type NotifTone = 'success' | 'error' | 'warning' | 'info' | 'question';

export interface MewahNotifOptions {
  badge?: string;
  confirmText?: string;
}

function escapeNotifHtml(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getToneTheme(icon: NotifTone) {
  switch (icon) {
    case 'success':
      return {
        bar: 'from-emerald-500 via-teal-500 to-cyan-500',
        badgeBg: 'linear-gradient(135deg, #10b981, #059669)',
        badgeRing: 'rgba(16, 185, 129, 0.16)',
        chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        btnColor: '#059669',
        accentBorder: '#10b981',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 text-white"><path d="M20 6 9 17l-5-5"/></svg>',
        svgLg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="w-8 h-8 text-white"><path d="M20 6 9 17l-5-5"/></svg>',
      };
    case 'error':
      return {
        bar: 'from-rose-500 via-red-500 to-orange-500',
        badgeBg: 'linear-gradient(135deg, #f43f5e, #dc2626)',
        badgeRing: 'rgba(239, 68, 68, 0.16)',
        chipClass: 'bg-rose-50 text-rose-700 border-rose-200',
        btnColor: '#dc2626',
        accentBorder: '#ef4444',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 text-white"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
        svgLg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="w-8 h-8 text-white"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>',
      };
    case 'warning':
      return {
        bar: 'from-amber-400 via-orange-500 to-amber-600',
        badgeBg: 'linear-gradient(135deg, #f59e0b, #d97706)',
        badgeRing: 'rgba(245, 158, 11, 0.18)',
        chipClass: 'bg-amber-50 text-amber-800 border-amber-200',
        btnColor: '#d97706',
        accentBorder: '#f59e0b',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 text-white"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>',
        svgLg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="w-8 h-8 text-white"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>',
      };
    default:
      return {
        bar: 'from-blue-600 via-indigo-600 to-violet-600',
        badgeBg: 'linear-gradient(135deg, #2563eb, #4f46e5)',
        badgeRing: 'rgba(37, 99, 235, 0.16)',
        chipClass: 'bg-blue-50 text-blue-700 border-blue-200',
        btnColor: '#2563eb',
        accentBorder: '#2563eb',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 text-white"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
        svgLg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="w-8 h-8 text-white"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
      };
  }
}

export function showMewahNotif(
  title: string,
  text: string,
  icon: NotifTone,
  options?: MewahNotifOptions
) {
  const theme = getToneTheme(icon);
  const badgeHtml = options?.badge
    ? `<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-[11px] font-extrabold tracking-wide mb-3 ${theme.chipClass}">${escapeNotifHtml(options.badge)}</div>`
    : '';

  return Swal.fire({
    html: `
      <div>
        <div class="h-1.5 w-full bg-gradient-to-r ${theme.bar}"></div>
        <div class="px-6 pt-6 pb-2 text-center">
          <div class="cbt-icon-float mx-auto w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style="background:${theme.badgeBg};box-shadow:0 12px 26px -6px ${theme.accentBorder}66, 0 0 0 8px ${theme.badgeRing};">
            ${theme.svgLg}
          </div>
          ${badgeHtml}
          <h3 class="text-lg font-extrabold text-slate-900 tracking-tight leading-snug">${escapeNotifHtml(title)}</h3>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed">${escapeNotifHtml(text)}</p>
        </div>
      </div>
    `,
    background: '#ffffff',
    color: '#1e293b',
    confirmButtonText: options?.confirmText || 'OK, Mengerti',
    confirmButtonColor: theme.btnColor,
    cancelButtonColor: '#ef4444',
    customClass: {
      popup: 'cbt-modal-popup',
      htmlContainer: 'cbt-modal-html',
      confirmButton: 'rounded-xl font-bold px-7 py-2.5 text-xs tracking-wide shadow-md',
      cancelButton: 'rounded-xl font-bold px-6 py-2.5 text-xs',
    },
  });
}

export function showToast(
  title: string,
  icon: 'success' | 'error' | 'warning' | 'info' = 'success',
  subtitle?: string
) {
  const theme = getToneTheme(icon);
  return Swal.fire({
    html: `
      <div class="flex items-center gap-3 pr-1">
        <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style="background:${theme.badgeBg};box-shadow:0 6px 14px -4px ${theme.accentBorder}66, 0 0 0 4px ${theme.badgeRing};">
          ${theme.svg}
        </div>
        <div class="min-w-0 flex-1">
          <div class="text-[13px] font-extrabold text-slate-900 leading-snug">${escapeNotifHtml(title)}</div>
          ${subtitle ? `<div class="text-[11px] font-medium text-slate-500 mt-0.5 leading-snug truncate">${escapeNotifHtml(subtitle)}</div>` : ''}
        </div>
      </div>
    `,
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 3400,
    timerProgressBar: true,
    didOpen: (toast) => {
      toast.style.borderLeft = `4px solid ${theme.accentBorder}`;
      toast.addEventListener('mouseenter', Swal.stopTimer);
      toast.addEventListener('mouseleave', Swal.resumeTimer);
    },
    customClass: {
      popup: 'cbt-toast-popup',
      htmlContainer: 'cbt-toast-html',
      timerProgressBar: 'cbt-toast-progress',
    },
  });
}

export function downloadTemplateSiswaExcel() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['NIS', 'Nama', 'Kelas', 'Tingkat', 'Konsentrasi_Keahlian'],
    ['1024001', 'Ahmad Fauzan', 'X RPL 1', '10', 'Rekayasa Perangkat Lunak'],
    ['1024002', 'Siti Rahmawati', 'XI TKJ 2', '11', 'Teknik Komputer dan Jaringan'],
    ['1024003', 'Budi Santoso', 'XII AKL 1', '12', 'Akuntansi dan Keuangan Lembaga'],
  ]);
  ws['!cols'] = [{ wch: 16 }, { wch: 30 }, { wch: 16 }, { wch: 12 }, { wch: 36 }];

  const wsPanduan = XLSX.utils.aoa_to_sheet([
    ['Kolom', 'Keterangan Pengisian', 'Contoh'],
    ['NIS', 'Nomor Induk Siswa unik (digunakan juga sebagai password login default siswa).', '1024001'],
    ['Nama', 'Nama lengkap peserta ujian.', 'Ahmad Fauzan'],
    ['Kelas', 'Nama rombel / kelas siswa.', 'X RPL 1'],
    ['Tingkat', 'Harus sesuai dengan ID_Tingkat pada Master Tingkat (misal: 10, 11, 12).', '10'],
    ['Konsentrasi_Keahlian', 'Jurusan atau konsentrasi keahlian siswa.', 'Rekayasa Perangkat Lunak'],
  ]);
  wsPanduan['!cols'] = [{ wch: 24 }, { wch: 62 }, { wch: 30 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
  XLSX.utils.book_append_sheet(wb, wsPanduan, 'Panduan_Pengisian');
  XLSX.writeFile(wb, 'Template_Import_Siswa_CBT.xlsx');
  showToast('Template Excel Siswa berhasil diunduh.', 'success');
}

export function downloadTemplateSoalExcel() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['No_Urut', 'ID_Mapel', 'Tingkat', 'Tipe', 'Pertanyaan', 'Opsi', 'Kunci', 'Bobot'],
    [1, 'MAT-10', '10', 'PG', 'Berapakah hasil dari 12 x 8 + 4?', 'A. 96 | B. 100 | C. 104 | D. 108 | E. 112', 'B', 2],
    [2, 'MAT-10', '10', 'PG Kompleks', 'Manakah di antara bilangan berikut yang merupakan bilangan prima?', 'A. 2 | B. 4 | C. 5 | D. 9 | E. 11', 'A, C, E', 3],
    [3, 'MAT-10', '10', 'PG Kategori', 'Tentukan apakah pernyataan matematika berikut Benar atau Salah!', '1. Bilangan prima terkecil adalah 2 | 2. Hasil dari 5^2 adalah 10 | 3. Sudut siku-siku besarnya 90 derajat | 4. Akar kuadrat dari 81 adalah 8', 'Benar | Salah | Benar | Salah', 4],
    [4, 'MAT-10', '10', 'Menjodohkan', 'Pasangkan bangun datar di kiri dengan rumus luasnya di kanan!', 'PREMIS: P1. Persegi | P2. Segitiga | P3. Lingkaran || RESPONS: R1. phi x r^2 | R2. sisi x sisi | R3. 1/2 x alas x tinggi | R4. 2 x (p + l)', 'P1:R2 | P2:R3 | P3:R1', 5],
    [5, 'MAT-10', '10', 'essay', 'Jelaskan secara singkat bunyi Teorema Pythagoras!', '', 'Kuadrat sisi miring sama dengan jumlah kuadrat kedua sisi penyikunya', 5],
  ]);
  ws['!cols'] = [{ wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 18 }, { wch: 50 }, { wch: 78 }, { wch: 32 }, { wch: 8 }];

  const wsMenjodohkan = XLSX.utils.aoa_to_sheet([
    ['No_Urut', 'ID_Mapel', 'Tingkat', 'Tipe', 'Pertanyaan', 'Premis', 'Respons', 'Kunci', 'Bobot'],
    [
      1,
      'MAT-10',
      '10',
      'Menjodohkan',
      'Pasangkan bangun datar di kiri dengan rumus luasnya di kanan!',
      'P1. Persegi | P2. Segitiga | P3. Lingkaran',
      'R1. phi x r^2 | R2. sisi x sisi | R3. 1/2 x alas x tinggi | R4. 2 x (p + l)',
      'P1:R2 | P2:R3 | P3:R1',
      5,
    ],
    [
      2,
      'IPA-10',
      '10',
      'Menjodohkan',
      'Jodohkan besaran pokok berikut dengan satuannya dalam SI!',
      '1. Panjang\n2. Massa\n3. Waktu\n4. Suhu',
      '1. Sekon\n2. Kelvin\n3. Meter\n4. Kilogram\n5. Ampere',
      'P1:R3 | P2:R4 | P3:R1 | P4:R2',
      4,
    ],
  ]);
  wsMenjodohkan['!cols'] = [
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 48 },
    { wch: 46 },
    { wch: 54 },
    { wch: 30 },
    { wch: 8 },
  ];

  const wsPanduan = XLSX.utils.aoa_to_sheet([
    ['Tipe Soal', 'Format Kolom Opsi', 'Format Kolom Kunci', 'Keterangan & Fleksibilitas Import'],
    ['PG', 'A. Opsi A | B. Opsi B | C. Opsi C | D. Opsi D | E. Opsi E', 'B', 'Pilihan ganda 1 jawaban benar (A-E)'],
    ['PG Kompleks', 'A. Opsi A | B. Opsi B | C. Opsi C | D. Opsi D | E. Opsi E', 'A, C, E', 'Pilihan ganda lebih dari 1 jawaban benar (pisahkan koma)'],
    ['PG Kategori', '1. Pernyataan 1 | 2. Pernyataan 2 | 3. Pernyataan 3 | 4. Pernyataan 4', 'Benar | Salah | Benar | Salah', 'Pernyataan Benar/Salah berurutan dipisah tanda | (atau format JSON)'],
    [
      'Menjodohkan (Sheet Template_Soal)',
      'PREMIS: P1. Premis 1 | P2. Premis 2 || RESPONS: R1. Resp 1 | R2. Resp 2 | R3. Resp 3',
      'P1:R2 | P2:R1',
      'Maks 5 Premis (P1-P5) & maks 8 Respons (R1-R8). Boleh pakai || atau baris baru (Alt+Enter). Kunci mendukung P1:R2, P1->R2, 1:2, atau teks respons.',
    ],
    [
      'Menjodohkan (Sheet Template_Menjodohkan)',
      'Gunakan kolom Premis dan Respons terpisah (lihat sheet Template_Menjodohkan)',
      'P1:R2 | P2:R1',
      'Lebih mudah diedit: pisahkan item Premis & Respons dengan | atau baris baru (Alt+Enter) atau ;',
    ],
    ['essay', '(Kosongkan)', 'Kata kunci jawaban', 'Soal uraian terbuka'],
  ]);
  wsPanduan['!cols'] = [{ wch: 32 }, { wch: 68 }, { wch: 34 }, { wch: 64 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Soal');
  XLSX.utils.book_append_sheet(wb, wsMenjodohkan, 'Template_Menjodohkan');
  XLSX.utils.book_append_sheet(wb, wsPanduan, 'Panduan_5_Tipe_Soal');
  XLSX.writeFile(wb, 'Template_Import_Soal_CBT_5_Tipe.xlsx');
  showToast('Template Soal 5 Tipe (termasuk Sheet Khusus Menjodohkan) berhasil diunduh.', 'success');
}

function splitMatchItems(rawSection: string, isPremis: boolean): Record<string, string> {
  const cleaned = String(rawSection || '').trim();
  if (!cleaned) return {};
  const parts = cleaned.includes('|')
    ? cleaned.split('|')
    : cleaned.includes('\n')
      ? cleaned.split(/\r?\n/)
      : cleaned.includes(';')
        ? cleaned.split(';')
        : [cleaned];

  const out: Record<string, string> = {};
  const maxItems = isPremis ? 5 : 8;
  const prefix = isPremis ? 'P' : 'R';
  parts
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .forEach((item, idx) => {
      const stripped = item.replace(/^(?:[PR]\d+|[A-Ha-h]|\d+)[.\):\-\s]+\s*/i, '').trim();
      out[prefix + (idx + 1)] = stripped || item;
    });
  return out;
}

export function convertMenjodohkanColumnsToJSON(premisRaw: unknown, responsRaw: unknown): string {
  const pStr = String(premisRaw || '').replace(/^PREMIS\s*:\s*/i, '').trim();
  const rStr = String(responsRaw || '').replace(/^RESPONS\s*:\s*/i, '').trim();
  if (!pStr && !rStr) return '{}';
  try {
    if (pStr.startsWith('{') && pStr.includes('premis')) {
      const parsed = JSON.parse(pStr);
      if (parsed && typeof parsed === 'object') return JSON.stringify(parsed);
    }
  } catch {
    // parse text columns
  }
  return JSON.stringify({
    premis: splitMatchItems(pStr, true),
    respons: splitMatchItems(rStr, false),
  });
}

export function convertOpsiToJSON(tipe: string, opsiRaw: unknown): string {
  const normTipe = normalizeTipeSoal(tipe);
  if (!opsiRaw) return '{}';
  if (typeof opsiRaw === 'object') {
    return JSON.stringify(opsiRaw);
  }
  const str = String(opsiRaw).trim();
  if (!str) return '{}';
  try {
    const parsed = JSON.parse(str);
    if (typeof parsed === 'object' && parsed !== null) return JSON.stringify(parsed);
  } catch {
    // parse pipe syntax
  }

  if (normTipe === 'Pilihan Ganda' || normTipe === 'PG Kompleks') {
    const parts = str.includes('|')
      ? str.split('|').map((s) => s.trim())
      : str.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const labels = ['A', 'B', 'C', 'D', 'E'];
    const objOpsi: Record<string, string> = {};
    labels.forEach((label, index) => {
      objOpsi[label] = parts[index]
        ? parts[index].replace(/^[a-eA-E][.\):\s]+\s*/, '').trim() || parts[index]
        : '';
    });
    return JSON.stringify(objOpsi);
  }

  if (normTipe === 'PG Kompleks Benar/Salah') {
    const parts = str.includes('|') ? str.split('|') : str.split(/\r?\n/);
    const stObj: Record<string, string> = {};
    parts
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((p, i) => {
        if (i < 10) stObj['S' + (i + 1)] = p.replace(/^(?:S?\d+)[.\):\s]+\s*/i, '').trim() || p;
      });
    return JSON.stringify(stObj);
  }

  if (normTipe === 'Menjodohkan') {
    let premisSection = '';
    let responsSection = '';

    if (str.includes('||')) {
      const sections = str.split('||');
      premisSection = sections[0] || '';
      responsSection = sections.slice(1).join('||') || '';
    } else if (/RESPONS\s*:/i.test(str)) {
      const idx = str.search(/RESPONS\s*:/i);
      premisSection = str.slice(0, idx);
      responsSection = str.slice(idx);
    } else {
      premisSection = str;
    }

    premisSection = premisSection.replace(/^PREMIS\s*:\s*/i, '').trim();
    responsSection = responsSection.replace(/^RESPONS\s*:\s*/i, '').trim();

    return JSON.stringify({
      premis: splitMatchItems(premisSection, true),
      respons: splitMatchItems(responsSection, false),
    });
  }

  return '{}';
}

export function convertKunciToFormat(tipe: string, kunciRaw: unknown, opsiJsonStr: string): string {
  const normTipe = normalizeTipeSoal(tipe);
  if (typeof kunciRaw === 'object' && kunciRaw !== null) {
    return JSON.stringify(kunciRaw);
  }
  const str = String(kunciRaw || '').trim();
  if (!str) return '';

  if (normTipe === 'PG Kompleks') {
    let objOpsi: Record<string, string> = {};
    try {
      objOpsi = JSON.parse(opsiJsonStr || '{}');
    } catch {
      objOpsi = {};
    }
    return str
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => {
        if (/^[A-Ea-e]$/.test(p)) return p.toUpperCase();
        for (const key of Object.keys(objOpsi)) {
          if (String(objOpsi[key] || '').trim().toLowerCase() === p.toLowerCase()) return key;
        }
        return p;
      })
      .join(',');
  }

  if (normTipe === 'PG Kompleks Benar/Salah') {
    try {
      const parsed = JSON.parse(str);
      if (typeof parsed === 'object' && parsed !== null) return JSON.stringify(parsed);
    } catch {
      // pipe syntax
    }
    const kObj: Record<string, string> = {};
    (str.includes('|') ? str.split('|') : str.split(/\r?\n/))
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((ans, idx) => {
        const cleanAns = ans.replace(/^S?\d+\s*[:=]\s*/i, '').trim();
        kObj['S' + (idx + 1)] = cleanAns.toLowerCase().startsWith('b')
          ? 'Benar'
          : cleanAns.toLowerCase().startsWith('s')
            ? 'Salah'
            : cleanAns;
      });
    return JSON.stringify(kObj);
  }

  if (normTipe === 'Menjodohkan') {
    try {
      const parsed = JSON.parse(str);
      if (typeof parsed === 'object' && parsed !== null) {
        const normalized: Record<string, string> = {};
        Object.keys(parsed).forEach((k) => {
          const pk = /^\d+$/.test(k.trim()) ? `P${k.trim()}` : k.trim().toUpperCase();
          const rvRaw = String(parsed[k] ?? '').trim();
          const rv = /^\d+$/.test(rvRaw) ? `R${rvRaw}` : rvRaw.toUpperCase();
          if (pk && rv) normalized[pk] = rv;
        });
        return JSON.stringify(normalized);
      }
    } catch {
      // pipe / arrow / dash syntax
    }

    let premisMap: Record<string, string> = {};
    let responsMap: Record<string, string> = {};
    try {
      const opsiObj = JSON.parse(opsiJsonStr || '{}');
      premisMap = opsiObj.premis || {};
      responsMap = opsiObj.respons || {};
    } catch {
      premisMap = {};
      responsMap = {};
    }

    const kObj: Record<string, string> = {};
    str
      .split(/[|,\n;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((pair) => {
        const sepMatch = pair.match(/^(.*?)\s*(?:->|:|=|-)\s*(.*)$/);
        if (!sepMatch) return;
        const leftRaw = sepMatch[1].trim();
        const rightRaw = sepMatch[2].trim();
        if (!leftRaw || !rightRaw) return;

        let pKey = '';
        if (/^P\d+$/i.test(leftRaw)) pKey = leftRaw.toUpperCase();
        else if (/^\d+$/.test(leftRaw)) pKey = `P${leftRaw}`;
        else {
          for (const k of Object.keys(premisMap)) {
            if (String(premisMap[k] || '').trim().toLowerCase() === leftRaw.toLowerCase()) {
              pKey = k;
              break;
            }
          }
        }

        let rKey = '';
        if (/^R\d+$/i.test(rightRaw)) rKey = rightRaw.toUpperCase();
        else if (/^\d+$/.test(rightRaw)) rKey = `R${rightRaw}`;
        else {
          for (const k of Object.keys(responsMap)) {
            if (String(responsMap[k] || '').trim().toLowerCase() === rightRaw.toLowerCase()) {
              rKey = k;
              break;
            }
          }
        }

        if (pKey && rKey) {
          kObj[pKey] = rKey;
        }
      });
    return JSON.stringify(kObj);
  }

  return normTipe === 'Pilihan Ganda' ? str.toUpperCase() : str;
}

export function exportHasilCsv(filtered: HasilItem[], filterMapel: string) {
  if (!filtered.length) {
    showToast('Tidak ada data hasil untuk di-export', 'warning');
    return;
  }
  let maxSoal = 0;
  filtered.forEach((item) => {
    if (item.jawabanList && item.jawabanList.length > maxSoal) maxSoal = item.jawabanList.length;
  });

  const csvRows: string[] = [];
  const headers = ['NIS', 'Nama Lengkap', 'Kelas', 'Tingkat', 'ID Mapel', 'Skor', 'Waktu Selesai'];
  for (let i = 1; i <= maxSoal; i++) headers.push('Soal ' + i);
  csvRows.push(headers.join(','));

  filtered.forEach((item) => {
    const row = [
      `"${item.nis}"`,
      `"${item.nama.replace(/"/g, '""')}"`,
      `"${item.kelas}"`,
      `"${item.tingkat}"`,
      `"${item.idMapel}"`,
      `"${item.skor}"`,
      `"${item.waktu || '-'}"`,
    ];
    for (let i = 0; i < maxSoal; i++) {
      const ans = item.jawabanList && item.jawabanList[i] ? item.jawabanList[i].replace(/"/g, '""') : '-';
      row.push(`"${ans}"`);
    }
    csvRows.push(row.join(','));
  });

  const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Hasil_Ujian_CBT_Pro_${filterMapel || 'Semua'}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportSusulanExcelFile(
  rows: SusulanItem[],
  cfg: AppConfig,
  labels: { mapelLabel: string; tingkatLabel: string; kelasLabel: string }
) {
  if (!rows.length) {
    showToast('Tidak ada data susulan untuk diekspor.', 'warning');
    return;
  }
  const aoa: Array<Array<string | number>> = [
    [cfg.namaSekolah || 'CBT PRO 2026'],
    ['DAFTAR PESERTA SUSULAN UJIAN - ' + (cfg.judulKegiatan || 'UJIAN KOMPETENSI SISWA')],
    [`Filter: ${labels.mapelLabel} | ${labels.tingkatLabel} | ${labels.kelasLabel} | Dicetak: ${new Date().toLocaleString('id-ID')}`],
    [],
    ['No', 'NIS', 'Nama', 'Tingkat', 'Kelas', 'Mapel'],
  ];
  rows.forEach((item, idx) =>
    aoa.push([idx + 1, String(item.nis), item.nama, String(item.tingkat), item.kelas, item.namaMapel || item.idMapel])
  );
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 6 }, { wch: 16 }, { wch: 32 }, { wch: 12 }, { wch: 18 }, { wch: 34 }];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar_Susulan');
  XLSX.writeFile(wb, `Daftar_Susulan_Ujian_${new Date().toISOString().slice(0, 10)}.xlsx`);
  showToast('File Excel Daftar Susulan berhasil diunduh.', 'success');
}

export function exportSusulanPdfFile(
  rows: SusulanItem[],
  cfg: AppConfig,
  labels: { mapelLabel: string; tingkatLabel: string; kelasLabel: string }
) {
  if (!rows.length) {
    showToast('Tidak ada data susulan untuk diekspor ke PDF.', 'warning');
    return;
  }
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(String(cfg.namaSekolah || 'CBT PRO 2026').toUpperCase(), pageWidth / 2, 16, { align: 'center' });
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 138);
  doc.text('DAFTAR SISWA SUSULAN (BELUM MENGERJAKAN UJIAN)', pageWidth / 2, 22, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(String(cfg.judulKegiatan || 'UJIAN KOMPETENSI SISWA'), pageWidth / 2, 27, { align: 'center' });
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, 30, pageWidth - 14, 30);
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Mapel: ${labels.mapelLabel}   |   Tingkat: ${labels.tingkatLabel}   |   Kelas: ${labels.kelasLabel}`, 14, 35.5);
  doc.text(`Total: ${rows.length} Siswa   |   Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 40.5);

  autoTable(doc, {
    startY: 44,
    head: [['No', 'NIS', 'Nama', 'Tingkat', 'Kelas', 'Mapel']],
    body: rows.map((item, idx) => [
      String(idx + 1),
      String(item.nis),
      String(item.nama),
      String(item.tingkat),
      String(item.kelas),
      String(item.namaMapel || item.idMapel),
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: { fillColor: [29, 78, 216], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 11 },
      1: { halign: 'center', cellWidth: 26 },
      2: { halign: 'left', cellWidth: 52 },
      3: { halign: 'center', cellWidth: 18 },
      4: { halign: 'left', cellWidth: 28 },
      5: { halign: 'left', cellWidth: 'auto' },
    },
    margin: { top: 15, left: 14, right: 14, bottom: 16 },
    didDrawPage: (data) => {
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Halaman ${data.pageNumber} dari ${doc.getNumberOfPages()}`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 8,
        { align: 'right' }
      );
    },
  });

  doc.save(`Daftar_Susulan_Ujian_${new Date().toISOString().slice(0, 10)}.pdf`);
  showToast('File PDF Daftar Susulan berhasil diunduh.', 'success');
}
