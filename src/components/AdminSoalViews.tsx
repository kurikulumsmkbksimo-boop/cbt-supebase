import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import type { MapelItem, SoalItem, TingkatItem } from '../types/cbt';
import {
  deleteSoal,
  deleteSoalMassal,
  importSoalMassal,
  normalizeTipeSoal,
  uploadImageAsset,
  upsertSoal,
} from '../lib/cbtApi';
import {
  convertKunciToFormat,
  convertMenjodohkanColumnsToJSON,
  convertOpsiToJSON,
  downloadTemplateSoalExcel,
  showMewahNotif,
  showToast,
} from '../lib/exportHelpers';

interface AdminInputSoalProps {
  mapel: MapelItem[];
  tingkat: TingkatItem[];
  editingSoal: SoalItem | null;
  onClearEdit: () => void;
  onReload: () => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

export function AdminInputSoalView({
  mapel,
  tingkat,
  editingSoal,
  onClearEdit,
  onReload,
  onSetLoading,
}: AdminInputSoalProps) {
  const [noUrut, setNoUrut] = useState('');
  const [idMapel, setIdMapel] = useState('');
  const [selectedTingkat, setSelectedTingkat] = useState(tingkat[0]?.idTingkat || '10');
  const [tipe, setTipe] = useState('Pilihan Ganda');
  const [pertanyaan, setPertanyaan] = useState('');
  const [bobot, setBobot] = useState('1');
  const [gambar, setGambar] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');

  // Dynamic options state
  const [pgOpts, setPgOpts] = useState<Record<string, string>>({ A: '', B: '', C: '', D: '', E: '' });
  const [kunciPg, setKunciPg] = useState('A');
  const [kunciPgk, setKunciPgk] = useState<string[]>([]);
  const [bsStatements, setBsStatements] = useState<Record<number, string>>({ 1: '', 2: '', 3: '', 4: '' });
  const [bsAnswers, setBsAnswers] = useState<Record<number, string>>({
    1: 'Benar',
    2: 'Benar',
    3: 'Benar',
    4: 'Benar',
  });
  const [premis, setPremis] = useState<Record<number, string>>({ 1: '', 2: '', 3: '', 4: '', 5: '' });
  const [respons, setRespons] = useState<Record<number, string>>({
    1: '',
    2: '',
    3: '',
    4: '',
    5: '',
    6: '',
    7: '',
    8: '',
  });
  const [matchAns, setMatchAns] = useState<Record<number, string>>({
    1: '',
    2: '',
    3: '',
    4: '',
    5: '',
  });
  const [kunciEssay, setKunciEssay] = useState('');

  const resetForm = () => {
    onClearEdit();
    setNoUrut('');
    setPertanyaan('');
    setBobot('1');
    setGambar('');
    setUploadStatus('');
    setPgOpts({ A: '', B: '', C: '', D: '', E: '' });
    setKunciPg('A');
    setKunciPgk([]);
    setBsStatements({ 1: '', 2: '', 3: '', 4: '' });
    setBsAnswers({ 1: 'Benar', 2: 'Benar', 3: 'Benar', 4: 'Benar' });
    setPremis({ 1: '', 2: '', 3: '', 4: '', 5: '' });
    setRespons({ 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '' });
    setMatchAns({ 1: '', 2: '', 3: '', 4: '', 5: '' });
    setKunciEssay('');
  };

  useEffect(() => {
    if (!editingSoal) return;
    const norm = normalizeTipeSoal(editingSoal.tipe);
    setNoUrut(editingSoal.noUrut || '');
    setIdMapel(editingSoal.idMapel);
    setSelectedTingkat(editingSoal.tingkat);
    setTipe(norm);
    setPertanyaan(editingSoal.pertanyaan);
    setBobot(editingSoal.bobot || '1');
    setGambar(editingSoal.gambar || '');
    setUploadStatus(editingSoal.gambar ? 'Memiliki foto lampiran' : '');

    try {
      const objOpsi = JSON.parse(editingSoal.opsi || '{}');
      if (norm === 'Pilihan Ganda' || norm === 'PG Kompleks') {
        setPgOpts({
          A: objOpsi.A || '',
          B: objOpsi.B || '',
          C: objOpsi.C || '',
          D: objOpsi.D || '',
          E: objOpsi.E || '',
        });
        if (norm === 'Pilihan Ganda') {
          setKunciPg(editingSoal.kunci || 'A');
        } else {
          setKunciPgk(
            String(editingSoal.kunci || '')
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean)
          );
        }
      } else if (norm === 'PG Kompleks Benar/Salah') {
        const kObj = JSON.parse(editingSoal.kunci || '{}');
        setBsStatements({
          1: objOpsi.S1 || '',
          2: objOpsi.S2 || '',
          3: objOpsi.S3 || '',
          4: objOpsi.S4 || '',
        });
        setBsAnswers({
          1: kObj.S1 || 'Benar',
          2: kObj.S2 || 'Benar',
          3: kObj.S3 || 'Benar',
          4: kObj.S4 || 'Benar',
        });
      } else if (norm === 'Menjodohkan') {
        const pObj = objOpsi.premis || {};
        const rObj = objOpsi.respons || {};
        const kObj = JSON.parse(editingSoal.kunci || '{}');
        setPremis({ 1: pObj.P1 || '', 2: pObj.P2 || '', 3: pObj.P3 || '', 4: pObj.P4 || '', 5: pObj.P5 || '' });
        setRespons({
          1: rObj.R1 || '',
          2: rObj.R2 || '',
          3: rObj.R3 || '',
          4: rObj.R4 || '',
          5: rObj.R5 || '',
          6: rObj.R6 || '',
          7: rObj.R7 || '',
          8: rObj.R8 || '',
        });
        setMatchAns({
          1: kObj.P1 || '',
          2: kObj.P2 || '',
          3: kObj.P3 || '',
          4: kObj.P4 || '',
          5: kObj.P5 || '',
        });
      } else if (norm === 'Essay') {
        setKunciEssay(editingSoal.kunci || '');
      }
    } catch {
      // ignore malformed JSON
    }
  }, [editingSoal]);

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran foto maksimal 2MB!', 'error');
      e.target.value = '';
      return;
    }
    try {
      setUploadStatus('Mengunggah gambar ke Supabase Storage...');
      const uploaded = await uploadImageAsset(file, 'SOAL', 'SOAL', idMapel || 'DRAFT');
      setGambar(uploaded.url);
      setUploadStatus('Tersimpan di Supabase Storage');
      showToast('Gambar Soal Terunggah', 'success', 'Tersimpan di Supabase Storage');
    } catch (err) {
      setUploadStatus('');
      showToast(err instanceof Error ? err.message : 'Gagal upload gambar', 'error');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!idMapel) {
      showToast('Silakan pilih Target Mapel terlebih dahulu!', 'error');
      return;
    }

    let objOpsi: Record<string, unknown> = {};
    let kunciVal = '';

    if (tipe === 'Pilihan Ganda') {
      objOpsi = { ...pgOpts };
      kunciVal = kunciPg;
    } else if (tipe === 'PG Kompleks') {
      objOpsi = { ...pgOpts };
      kunciVal = [...kunciPgk].sort().join(',');
    } else if (tipe === 'PG Kompleks Benar/Salah') {
      const stObj: Record<string, string> = {};
      const kObj: Record<string, string> = {};
      [1, 2, 3, 4].forEach((i) => {
        if (bsStatements[i]?.trim()) {
          stObj[`S${i}`] = bsStatements[i].trim();
          kObj[`S${i}`] = bsAnswers[i] || 'Benar';
        }
      });
      objOpsi = stObj;
      kunciVal = JSON.stringify(kObj);
    } else if (tipe === 'Menjodohkan') {
      const pObj: Record<string, string> = {};
      const rObj: Record<string, string> = {};
      const kObj: Record<string, string> = {};
      [1, 2, 3, 4, 5].forEach((i) => {
        if (premis[i]?.trim()) pObj[`P${i}`] = premis[i].trim();
        if (matchAns[i]) kObj[`P${i}`] = matchAns[i];
      });
      [1, 2, 3, 4, 5, 6, 7, 8].forEach((j) => {
        if (respons[j]?.trim()) rObj[`R${j}`] = respons[j].trim();
      });
      objOpsi = { premis: pObj, respons: rObj };
      kunciVal = JSON.stringify(kObj);
    } else if (tipe === 'Essay') {
      kunciVal = kunciEssay;
    }

    onSetLoading(true, 'Menyimpan Soal ke Supabase...');
    const res = await upsertSoal(
      {
        noUrut,
        idMapel,
        tingkat: selectedTingkat,
        tipe,
        pertanyaan,
        opsi: JSON.stringify(objOpsi),
        kunci: kunciVal,
        bobot: bobot || '1',
        gambar,
      },
      editingSoal ? editingSoal.rowIndex : null
    );
    onSetLoading(false);

    if (res.success) {
      showToast(
        editingSoal ? 'Butir Soal Diperbarui' : 'Butir Soal Ditambahkan',
        'success',
        `${idMapel} · ${tipe} (Bobot ${bobot || 1})`
      );
      resetForm();
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between border-b border-dashed border-slate-200 pb-4">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          {editingSoal
            ? `Edit Butir Soal (No #${editingSoal.noUrut || editingSoal.rowIndex})`
            : 'Form Pembuatan Butir Soal Profesional'}
        </h2>
        <div className="flex gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 flex-wrap">
          <div>
            <label className="block text-[10px] font-bold text-blue-900 uppercase mb-0.5">No Urut</label>
            <input
              type="number"
              min={1}
              placeholder="Auto"
              value={noUrut}
              onChange={(e) => setNoUrut(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white w-20 text-center"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-blue-900 uppercase mb-0.5">Target Mapel</label>
            <select
              value={idMapel}
              onChange={(e) => {
                const nextId = e.target.value;
                setIdMapel(nextId);
                const found = mapel.find((m) => m.idMapel === nextId);
                if (found?.tingkat) setSelectedTingkat(found.tingkat);
              }}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white w-52"
            >
              <option value="">-- PILIH MAPEL --</option>
              {mapel.map((m) => (
                <option key={m.idMapel} value={m.idMapel}>
                  [{m.idMapel}] {m.namaMapel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-blue-900 uppercase mb-0.5">Tingkat</label>
            <select
              value={selectedTingkat}
              onChange={(e) => setSelectedTingkat(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white w-28"
            >
              {tingkat.map((t) => (
                <option key={t.idTingkat} value={t.idTingkat}>
                  {t.namaTingkat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 text-sm font-semibold">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Klasifikasi Tipe Soal</label>
            <select
              value={tipe}
              onChange={(e) => setTipe(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 font-bold"
            >
              <option value="Pilihan Ganda">PG (Pilihan Ganda 1 Jawaban)</option>
              <option value="PG Kompleks">PG Kompleks (Banyak Jawaban)</option>
              <option value="PG Kompleks Benar/Salah">PG Kategori (Benar/Salah)</option>
              <option value="Menjodohkan">Opsi Menjodohkan (Premis & Respons)</option>
              <option value="Essay">Essay / Isian Uraian</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs text-slate-500 mb-1">
              Upload Foto Lampiran Soal (Tersimpan di Supabase Storage)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageUpload}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
            />
            {uploadStatus && <div className="text-xs text-blue-700 mt-1">{uploadStatus}</div>}
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-600 mb-1">Konten Pertanyaan / Instruksi Dasar</label>
          <textarea
            rows={3}
            required
            value={pertanyaan}
            onChange={(e) => setPertanyaan(e.target.value)}
            className="w-full p-4 border border-slate-300 rounded-xl font-normal text-base outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
          {(tipe === 'Pilihan Ganda' || tipe === 'PG Kompleks') && (
            <>
              <div className="text-xs font-bold text-slate-600 uppercase mb-2">Pilihan Opsi Jawaban (A-E)</div>
              <div className="space-y-2">
                {['A', 'B', 'C', 'D', 'E'].map((opt) => (
                  <div key={opt} className="flex items-center gap-2">
                    <span className="w-6 font-bold text-center text-slate-500">{opt}.</span>
                    <input
                      type="text"
                      value={pgOpts[opt] || ''}
                      onChange={(e) => setPgOpts({ ...pgOpts, [opt]: e.target.value })}
                      placeholder={`Teks Opsi ${opt}`}
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-normal bg-white"
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {tipe === 'PG Kompleks Benar/Salah' && (
            <>
              <div className="text-xs font-bold text-slate-600 uppercase mb-2">
                Daftar Pernyataan PG Kategori (Benar / Salah)
              </div>
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-6 font-bold text-center text-slate-500">{i}.</span>
                    <input
                      type="text"
                      value={bsStatements[i] || ''}
                      onChange={(e) => setBsStatements({ ...bsStatements, [i]: e.target.value })}
                      placeholder={`Pernyataan ${i}`}
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-normal bg-white"
                    />
                    <select
                      value={bsAnswers[i] || 'Benar'}
                      onChange={(e) => setBsAnswers({ ...bsAnswers, [i]: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-lg font-bold bg-white"
                    >
                      <option value="Benar">Benar</option>
                      <option value="Salah">Salah</option>
                    </select>
                  </div>
                ))}
              </div>
            </>
          )}

          {tipe === 'Menjodohkan' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-bold text-slate-600 uppercase mb-2">Premis Kiri (Maks 5)</div>
                <div className="space-y-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <input
                      key={i}
                      type="text"
                      value={premis[i] || ''}
                      onChange={(e) => setPremis({ ...premis, [i]: e.target.value })}
                      placeholder={`Premis Kiri ${i}`}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-normal"
                    />
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-600 uppercase mb-2">Respons Kanan (Maks 8)</div>
                <div className="space-y-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((j) => (
                    <input
                      key={j}
                      type="text"
                      value={respons[j] || ''}
                      onChange={(e) => setRespons({ ...respons, [j]: e.target.value })}
                      placeholder={`Respons Kanan ${j}`}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-normal"
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {tipe === 'Essay' && (
            <div className="text-xs text-slate-500 italic">
              Tipe Soal Essay / Isian Uraian tidak memerlukan pilihan opsi.
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-amber-50/60 p-4 rounded-xl border border-amber-200 items-end">
          <div className="md:col-span-2">
            {tipe === 'Pilihan Ganda' && (
              <div>
                <label className="block text-xs text-amber-900 mb-1">Kunci Jawaban Resmi</label>
                <select
                  value={kunciPg}
                  onChange={(e) => setKunciPg(e.target.value)}
                  className="w-full px-3 py-2 border border-amber-300 bg-white rounded-lg font-bold"
                >
                  {['A', 'B', 'C', 'D', 'E'].map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {tipe === 'PG Kompleks' && (
              <div>
                <label className="block text-xs text-amber-900 mb-1">Pilih Beberapa Kunci Jawaban Benar</label>
                <div className="flex gap-4 pt-1">
                  {['A', 'B', 'C', 'D', 'E'].map((opt) => (
                    <label key={opt} className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <input
                        type="checkbox"
                        checked={kunciPgk.includes(opt)}
                        onChange={(e) => {
                          if (e.target.checked) setKunciPgk([...kunciPgk, opt]);
                          else setKunciPgk(kunciPgk.filter((x) => x !== opt));
                        }}
                        className="w-4 h-4"
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {tipe === 'PG Kompleks Benar/Salah' && (
              <span className="text-xs font-bold text-amber-900">
                Kunci tersimpan otomatis berdasarkan pilihan Benar/Salah di atas.
              </span>
            )}

            {tipe === 'Menjodohkan' && (
              <div>
                <label className="block text-xs text-amber-900 mb-1">Pasangkan Kunci (Premis = Respons)</label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="flex items-center gap-1 text-xs">
                      <span className="font-bold">P{i} =</span>
                      <select
                        value={matchAns[i] || ''}
                        onChange={(e) => setMatchAns({ ...matchAns, [i]: e.target.value })}
                        className="w-full p-1 border border-amber-300 rounded bg-white font-bold"
                      >
                        <option value="">-- Pilih --</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((j) => (
                          <option key={j} value={`R${j}`}>
                            Respons {j}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tipe === 'Essay' && (
              <div>
                <label className="block text-xs text-amber-900 mb-1">Kata Kunci / Contoh Jawaban Acuan</label>
                <input
                  type="text"
                  value={kunciEssay}
                  onChange={(e) => setKunciEssay(e.target.value)}
                  placeholder="Model Jawaban Singkat"
                  className="w-full px-3 py-2 border border-amber-300 bg-white rounded-lg text-xs"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs text-amber-900 mb-1">Bobot Nilai Maksimal</label>
            <input
              type="number"
              min={1}
              required
              value={bobot}
              onChange={(e) => setBobot(e.target.value)}
              className="w-full px-3 py-2 border border-amber-300 bg-white rounded-lg font-bold"
            />
          </div>
        </div>

        <div className="border border-blue-200 bg-blue-50/30 rounded-2xl p-4">
          <div className="text-xs font-bold text-blue-900 uppercase tracking-wider mb-2">
            Live Visual Preview (Tampilan Siswa)
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 font-normal">
            <div className="font-bold text-slate-800 text-sm">
              {pertanyaan || 'Pertanyaan ujian akan tampil di sini...'}
            </div>
            {gambar && (
              <img
                src={gambar}
                alt="Lampiran Soal"
                referrerPolicy="no-referrer"
                className="max-h-48 rounded-lg border border-slate-200 object-contain"
              />
            )}
            {(tipe === 'Pilihan Ganda' || tipe === 'PG Kompleks') && (
              <div className="space-y-1.5">
                {['A', 'B', 'C', 'D', 'E']
                  .filter((o) => pgOpts[o])
                  .map((o) => (
                    <div
                      key={o}
                      className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold"
                    >
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-[10px] font-bold">
                        {o}
                      </span>
                      <span>{pgOpts[o]}</span>
                    </div>
                  ))}
              </div>
            )}
            {tipe === 'PG Kompleks Benar/Salah' && (
              <div className="space-y-1.5">
                {[1, 2, 3, 4]
                  .filter((i) => bsStatements[i])
                  .map((i) => (
                    <div
                      key={i}
                      className="flex justify-between items-center p-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold"
                    >
                      <span>{bsStatements[i]}</span>
                      <span className="text-blue-700 font-bold">Benar / Salah</span>
                    </div>
                  ))}
              </div>
            )}
            {tipe === 'Menjodohkan' && (
              <div className="text-xs text-slate-500 italic">Interactive Matching Board Siswa</div>
            )}
            {tipe === 'Essay' && (
              <textarea
                disabled
                rows={2}
                className="w-full p-2 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-400"
                placeholder="Siswa mengetikkan jawaban essay di sini..."
              />
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={resetForm}
            className="px-5 py-2.5 bg-slate-200 rounded-xl text-slate-700 font-bold"
          >
            Kosongkan
          </button>
          <button
            type="submit"
            className="px-7 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl"
          >
            Simpan Soal
          </button>
        </div>
      </form>
    </div>
  );
}

interface AdminBankSoalProps {
  soal: SoalItem[];
  mapel: MapelItem[];
  tingkat: TingkatItem[];
  onEditSoal: (s: SoalItem) => void;
  onReload: () => void;
  onSetLoading: (loading: boolean, text?: string) => void;
}

function matchFilterNoSoal(noUrutVal: string, filterExpr: string): boolean {
  const expr = filterExpr.trim();
  if (!expr) return true;
  const num = Number(noUrutVal);
  const tokens = expr
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  for (const tok of tokens) {
    if (tok.includes('-')) {
      const bounds = tok.split('-').map((x) => Number(x.trim()));
      if (
        !Number.isNaN(bounds[0]) &&
        !Number.isNaN(bounds[1]) &&
        !Number.isNaN(num) &&
        num >= Math.min(bounds[0], bounds[1]) &&
        num <= Math.max(bounds[0], bounds[1])
      ) {
        return true;
      }
    } else if (String(noUrutVal) === tok) {
      return true;
    }
  }
  return false;
}

export function AdminBankSoalView({
  soal,
  mapel,
  tingkat,
  onEditSoal,
  onReload,
  onSetLoading,
}: AdminBankSoalProps) {
  const [filterMapel, setFilterMapel] = useState('');
  const [filterTingkat, setFilterTingkat] = useState('');
  const [filterNo, setFilterNo] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const filtered = soal
    .filter(
      (s) =>
        (!filterMapel || s.idMapel === filterMapel) &&
        (!filterTingkat || s.tingkat === filterTingkat) &&
        matchFilterNoSoal(s.noUrut, filterNo)
    )
    .sort((a, b) => {
      if (a.idMapel !== b.idMapel) return a.idMapel.localeCompare(b.idMapel);
      const na = Number(a.noUrut);
      const nb = Number(b.noUrut);
      if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
      return a.rowIndex - b.rowIndex;
    });

  const toggleSelectAll = (checked: boolean) => {
    if (checked) setSelectedIds(new Set(filtered.map((s) => s.rowIndex)));
    else setSelectedIds(new Set());
  };

  const toggleOne = (id: number, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) next.add(id);
    else next.delete(id);
    setSelectedIds(next);
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.size) return;
    const conf = await Swal.fire({
      title: 'Hapus Massal Soal?',
      text: `Anda akan menghapus ${selectedIds.size} butir soal sekaligus!`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus Massal',
    });
    if (!conf.isConfirmed) return;
    onSetLoading(true, 'Menghapus Soal Massal...');
    const res = await deleteSoalMassal(Array.from(selectedIds));
    onSetLoading(false);
    if (res.success) {
      setSelectedIds(new Set());
      showToast(res.message, 'success');
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleDeleteOne = async (id: number) => {
    const conf = await Swal.fire({
      title: 'Hapus Soal Ini?',
      text: `Butir soal #${id} akan dihapus permanen.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus',
    });
    if (!conf.isConfirmed) return;
    onSetLoading(true, 'Menghapus Soal...');
    const res = await deleteSoal(id);
    onSetLoading(false);
    if (res.success) {
      showToast(res.message, 'success');
      onReload();
    } else {
      showMewahNotif('Error', res.message, 'error');
    }
  };

  const handleImportExcel = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(new Uint8Array(ev.target?.result as ArrayBuffer), { type: 'array' });
        const targetSheets = wb.SheetNames.filter((name) => !/^panduan/i.test(name.trim()));
        const sheetsToRead = targetSheets.length > 0 ? targetSheets : [wb.SheetNames[0]];

        const formatted: Array<{
          idMapel: string;
          tingkat: string;
          tipe: string;
          pertanyaan: string;
          opsi: string;
          kunci: string;
          bobot: number;
          noUrut?: number;
        }> = [];
        const warnings: string[] = [];

        sheetsToRead.forEach((sheetName) => {
          const excelData = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1 }) as unknown[][];
          if (!excelData || excelData.length < 2) return;

          const headerRow = (excelData[0] || []).map((h) => String(h || '').trim().toLowerCase());
          const colIdx = (aliases: string[]) => headerRow.findIndex((h) => aliases.includes(h));

          const idxNo = colIdx(['no_urut', 'no urut', 'no']);
          const idxMapel = colIdx(['id_mapel', 'id mapel', 'mapel']);
          const idxTingkat = colIdx(['tingkat', 'kelas']);
          const idxTipe = colIdx(['tipe', 'tipe soal', 'tipe_soal']);
          const idxTanya = colIdx(['pertanyaan', 'soal']);
          const idxOpsi = colIdx(['opsi', 'pilihan']);
          const idxPremis = colIdx(['premis', 'premis kiri', 'premis_kiri']);
          const idxRespons = colIdx(['respons', 'respons kanan', 'respons_kanan', 'jawaban kanan']);
          const idxKunci = colIdx(['kunci', 'kunci jawaban', 'kunci_jawaban']);
          const idxBobot = colIdx(['bobot', 'skor']);

          const useNamedCols = idxMapel !== -1 && idxTanya !== -1;
          const hasNoUrutCol = idxNo === 0;

          excelData.slice(1).forEach((row, rIdx) => {
            if (!row || row.length === 0) return;

            let noUrut = '';
            let idMapel = '';
            let ting = '';
            let tipeRaw = '';
            let tanya = '';
            let opsiRaw = '';
            let premisRaw = '';
            let responsRaw = '';
            let kunciRaw = '';
            let bobot = '1';

            if (useNamedCols) {
              noUrut = idxNo !== -1 ? String(row[idxNo] || '').trim() : '';
              idMapel = String(row[idxMapel] || '').trim();
              ting = idxTingkat !== -1 ? String(row[idxTingkat] || '').trim() : '';
              tipeRaw = idxTipe !== -1 ? String(row[idxTipe] || 'PG').trim() : 'PG';
              tanya = String(row[idxTanya] || '').trim();
              opsiRaw = idxOpsi !== -1 ? String(row[idxOpsi] || '').trim() : '';
              premisRaw = idxPremis !== -1 ? String(row[idxPremis] || '').trim() : '';
              responsRaw = idxRespons !== -1 ? String(row[idxRespons] || '').trim() : '';
              kunciRaw = idxKunci !== -1 ? String(row[idxKunci] || '').trim() : '';
              bobot = idxBobot !== -1 ? String(row[idxBobot] || '1').trim() : '1';
            } else if (hasNoUrutCol) {
              noUrut = String(row[0] || '').trim();
              idMapel = String(row[1] || '').trim();
              ting = String(row[2] || '').trim();
              tipeRaw = String(row[3] || 'PG').trim();
              tanya = String(row[4] || '').trim();
              opsiRaw = String(row[5] || '').trim();
              kunciRaw = String(row[6] || '').trim();
              bobot = String(row[7] || '1').trim();
            } else {
              idMapel = String(row[0] || '').trim();
              ting = String(row[1] || '').trim();
              tipeRaw = String(row[2] || 'Pilihan Ganda').trim();
              tanya = String(row[3] || '').trim();
              opsiRaw = String(row[4] || '').trim();
              kunciRaw = String(row[5] || '').trim();
              bobot = String(row[6] || '1').trim();
            }

            if (!idMapel || !tanya) return;

            const normTipe = normalizeTipeSoal(tipeRaw);
            const opsiJson =
              normTipe === 'Menjodohkan' && (premisRaw || responsRaw)
                ? convertMenjodohkanColumnsToJSON(premisRaw, responsRaw)
                : convertOpsiToJSON(normTipe, opsiRaw);
            const kunciFmt = convertKunciToFormat(normTipe, kunciRaw, opsiJson);

            if (normTipe === 'Menjodohkan') {
              try {
                const parsedOpsi = JSON.parse(opsiJson || '{}');
                const pCount = Object.keys(parsedOpsi.premis || {}).length;
                const rCount = Object.keys(parsedOpsi.respons || {}).length;
                const parsedKunci = JSON.parse(kunciFmt || '{}');
                if (pCount === 0 || rCount === 0 || Object.keys(parsedKunci).length === 0) {
                  warnings.push(`Sheet "${sheetName}" baris ${rIdx + 2}: Menjodohkan kurang Premis/Respons/Kunci.`);
                }
              } catch {
                warnings.push(`Sheet "${sheetName}" baris ${rIdx + 2}: Format JSON Menjodohkan tidak valid.`);
              }
            }

            formatted.push({
              idMapel,
              tingkat: ting,
              tipe: normTipe,
              pertanyaan: tanya,
              opsi: opsiJson,
              kunci: kunciFmt,
              bobot: Number(bobot) || 1,
              noUrut: Number(noUrut) || undefined,
            });
          });
        });

        if (!formatted.length) {
          showMewahNotif('Error Import!', 'File Excel kosong atau format kolom tidak sesuai template.', 'error');
          e.target.value = '';
          return;
        }

        const warnHtml = warnings.length
          ? `<div class="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-left text-xs text-amber-800"><b>Catatan Menjodohkan:</b><br/>${warnings.slice(0, 3).join('<br/>')}</div>`
          : '';

        const conf = await Swal.fire({
          title: 'Konfirmasi Upload',
          html: `Terdeteksi <b>${formatted.length}</b> butir soal siap di-import ke Supabase.${warnHtml}`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonColor: '#2563eb',
          confirmButtonText: 'Ya, Eksekusi!',
        });
        if (!conf.isConfirmed) {
          e.target.value = '';
          return;
        }
        onSetLoading(true, 'Menyimpan Soal Massal ke Supabase...');
        const res = await importSoalMassal(formatted);
        onSetLoading(false);
        e.target.value = '';
        if (res.success) {
          showMewahNotif('Import Soal Berhasil!', res.message, 'success', {
            badge: `${formatted.length.toLocaleString('id-ID')} Butir Soal`,
          });
          onReload();
        } else {
          showMewahNotif('Peringatan!', res.message, 'warning');
        }
      } catch {
        e.target.value = '';
        showMewahNotif('File Corrupt!', 'Pastikan dokumen menggunakan format .xlsx', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-slate-900">Bank Data Koleksi Soal</h2>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
            >
              Hapus ({selectedIds.size}) Terpilih
            </button>
          )}
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <button
            type="button"
            onClick={downloadTemplateSoalExcel}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2 px-3 rounded-lg whitespace-nowrap shrink-0"
          >
            Template (5 Tipe)
          </button>
          <label className="bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs py-2 px-3 rounded-lg cursor-pointer m-0 whitespace-nowrap shrink-0">
            Import Excel
            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportExcel} />
          </label>
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 border-l pl-2 border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={filtered.length > 0 && selectedIds.size === filtered.length}
              onChange={(e) => toggleSelectAll(e.target.checked)}
              className="w-4 h-4"
            />
            Pilih Semua
          </label>
          <input
            type="text"
            value={filterNo}
            onChange={(e) => setFilterNo(e.target.value)}
            placeholder="No (1 atau 1-5)"
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold bg-white w-32"
          />
          <select
            value={filterMapel}
            onChange={(e) => setFilterMapel(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold bg-slate-50 w-44"
          >
            <option value="">Semua Mapel</option>
            {mapel.map((m) => (
              <option key={m.idMapel} value={m.idMapel}>
                [{m.idMapel}] {m.namaMapel}
              </option>
            ))}
          </select>
          <select
            value={filterTingkat}
            onChange={(e) => setFilterTingkat(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold bg-slate-50 w-28"
          >
            <option value="">Semua Kls</option>
            {tingkat.map((t) => (
              <option key={t.idTingkat} value={t.idTingkat}>
                {t.namaTingkat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700 text-xs font-bold border-b border-slate-200">
            <tr>
              <th className="p-3.5 text-center w-10">✓</th>
              <th className="p-3.5 text-center w-20">No</th>
              <th className="p-3.5 w-36">Mapel & Tingkat</th>
              <th className="p-3.5 w-36">Tipe Soal</th>
              <th className="p-3.5">Pertanyaan & Lampiran</th>
              <th className="p-3.5 w-44">Kunci & Bobot</th>
              <th className="p-3.5 text-center w-28">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-400">
                  Tidak ada butir soal yang sesuai filter.
                </td>
              </tr>
            ) : (
              filtered.map((s) => (
                <tr key={s.rowIndex} className="hover:bg-slate-50 align-top">
                  <td className="p-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(s.rowIndex)}
                      onChange={(e) => toggleOne(s.rowIndex, e.target.checked)}
                      className="w-4 h-4 mt-1"
                    />
                  </td>
                  <td className="p-3.5 text-center font-mono font-bold text-blue-700 tabular-nums">
                    #{s.noUrut || '-'}
                  </td>
                  <td className="p-3.5">
                    <div className="font-mono font-bold text-xs text-blue-600">{s.idMapel}</div>
                    <div className="text-xs text-slate-500 mt-0.5">Tingkat {s.tingkat}</div>
                  </td>
                  <td className="p-3.5 text-xs font-semibold text-slate-700">{s.tipe}</td>
                  <td className="p-3.5 max-w-md">
                    <div className="text-slate-800 text-xs md:text-sm leading-relaxed">{s.pertanyaan}</div>
                    {s.gambar && (
                      <img
                        src={s.gambar}
                        alt="Lampiran soal"
                        referrerPolicy="no-referrer"
                        className="h-20 rounded-lg border border-slate-200 object-contain mt-2"
                      />
                    )}
                  </td>
                  <td className="p-3.5">
                    <div className="text-xs font-bold text-emerald-700 break-all max-w-[14rem]">
                      {s.kunci || '-'}
                    </div>
                    <div className="text-xs text-slate-400 mt-1 tabular-nums">Bobot: {s.bobot || 1}</div>
                  </td>
                  <td className="p-3.5 text-center whitespace-nowrap">
                    <div className="flex gap-1.5 justify-center">
                      <button
                        type="button"
                        onClick={() => onEditSoal(s)}
                        className="bg-amber-500 hover:bg-amber-600 text-slate-900 text-xs font-bold px-2.5 py-1 rounded-lg"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOne(s.rowIndex)}
                        className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-2.5 py-1 rounded-lg"
                      >
                        Hapus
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
  );
}
