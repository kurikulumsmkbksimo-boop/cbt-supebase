import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { RefreshCw } from 'lucide-react';
import type { AdminStats, DashboardAnalytics } from '../types/cbt';

interface AdminDashboardProps {
  stats: AdminStats;
  analytics: DashboardAnalytics;
  onRefreshAnalytics: () => void;
}

export function AdminDashboard({ stats, analytics, onRefreshAnalytics }: AdminDashboardProps) {
  const tingkatCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const masterCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const perTingkat = analytics.perTingkat || [];
    const perMapel = analytics.perMapel || [];
    const charts: Chart[] = [];

    if (tingkatCanvasRef.current) {
      charts.push(
        new Chart(tingkatCanvasRef.current, {
          type: 'bar',
          data: {
            labels: perTingkat.length ? perTingkat.map((x) => x.namaTingkat || x.tingkat) : ['Belum Ada Data'],
            datasets: [
              {
                label: 'Rata-rata',
                data: perTingkat.length ? perTingkat.map((x) => x.rataRata) : [0],
                backgroundColor: 'rgba(37, 99, 235, 0.85)',
                borderRadius: 6,
                barPercentage: 0.72,
              },
              {
                label: 'Tertinggi',
                data: perTingkat.length ? perTingkat.map((x) => x.tertinggi) : [0],
                backgroundColor: 'rgba(16, 185, 129, 0.85)',
                borderRadius: 6,
                barPercentage: 0.72,
              },
              {
                label: 'Terendah',
                data: perTingkat.length ? perTingkat.map((x) => x.terendah) : [0],
                backgroundColor: 'rgba(245, 158, 11, 0.85)',
                borderRadius: 6,
                barPercentage: 0.72,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8 } },
              tooltip: {
                backgroundColor: '#0f172a',
                padding: 10,
                cornerRadius: 8,
                callbacks: {
                  afterTitle: (items) => {
                    const item = perTingkat[items[0].dataIndex];
                    return item ? `Peserta dinilai: ${item.jumlah} siswa` : '';
                  },
                },
              },
            },
            scales: {
              y: { beginAtZero: true, max: 100, grid: { color: '#f1f5f9' } },
              x: { grid: { display: false } },
            },
          },
        })
      );
    }

    if (mapelCanvasRef.current) {
      charts.push(
        new Chart(mapelCanvasRef.current, {
          type: 'bar',
          data: {
            labels: perMapel.length ? perMapel.map((x) => x.namaMapel || x.idMapel) : ['Belum Ada Data'],
            datasets: [
              {
                label: 'Rata-rata',
                data: perMapel.length ? perMapel.map((x) => x.rataRata) : [0],
                backgroundColor: 'rgba(79, 70, 229, 0.85)',
                borderRadius: 6,
                barPercentage: 0.72,
              },
              {
                label: 'Tertinggi',
                data: perMapel.length ? perMapel.map((x) => x.tertinggi) : [0],
                backgroundColor: 'rgba(16, 185, 129, 0.85)',
                borderRadius: 6,
                barPercentage: 0.72,
              },
              {
                label: 'Terendah',
                data: perMapel.length ? perMapel.map((x) => x.terendah) : [0],
                backgroundColor: 'rgba(244, 63, 94, 0.85)',
                borderRadius: 6,
                barPercentage: 0.72,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8 } },
              tooltip: {
                backgroundColor: '#0f172a',
                padding: 10,
                cornerRadius: 8,
                callbacks: {
                  afterTitle: (items) => {
                    const item = perMapel[items[0].dataIndex];
                    return item ? `Tingkat ${item.tingkat} · ${item.jumlah} hasil` : '';
                  },
                },
              },
            },
            scales: {
              y: { beginAtZero: true, max: 100, grid: { color: '#f1f5f9' } },
              x: { grid: { display: false } },
            },
          },
        })
      );
    }

    if (masterCanvasRef.current) {
      charts.push(
        new Chart(masterCanvasRef.current, {
          type: 'bar',
          data: {
            labels: ['Total Siswa', 'Total Mapel', 'Mapel Aktif', 'Total Soal', 'Total Kelas'],
            datasets: [
              {
                label: 'Jumlah Data',
                data: [
                  stats.totalSiswa,
                  stats.totalMapel,
                  stats.mapelAktif,
                  stats.totalSoal,
                  stats.totalKelas,
                ],
                backgroundColor: [
                  'rgba(37, 99, 235, 0.85)',
                  'rgba(59, 130, 246, 0.85)',
                  'rgba(16, 185, 129, 0.85)',
                  'rgba(245, 158, 11, 0.85)',
                  'rgba(139, 92, 246, 0.85)',
                ],
                borderRadius: 8,
                barThickness: 40,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { beginAtZero: true, grid: { color: '#f1f5f9' } },
              x: { grid: { display: false } },
            },
          },
        })
      );
    }

    return () => {
      charts.forEach((c) => c.destroy());
    };
  }, [stats, analytics]);

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Statistik Utama & Analisis Nilai
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Status basis data Supabase & visualisasi performa nilai ujian CBT Pro 2026.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshAnalytics}
          className="bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Grafik
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center">
          <p className="text-xs font-semibold text-slate-500">Total Siswa</p>
          <h3 className="text-3xl font-bold text-blue-600 mt-1 tabular-nums">{stats.totalSiswa}</h3>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center">
          <p className="text-xs font-semibold text-slate-500">Total Mapel</p>
          <h3 className="text-3xl font-bold text-blue-600 mt-1 tabular-nums">{stats.totalMapel}</h3>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center">
          <p className="text-xs font-semibold text-slate-500">Mapel Aktif</p>
          <h3 className="text-3xl font-bold text-emerald-600 mt-1 tabular-nums">{stats.mapelAktif}</h3>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center">
          <p className="text-xs font-semibold text-slate-500">Total Soal</p>
          <h3 className="text-3xl font-bold text-amber-600 mt-1 tabular-nums">{stats.totalSoal}</h3>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center">
          <p className="text-xs font-semibold text-slate-500">Total Kelas</p>
          <h3 className="text-3xl font-bold text-indigo-600 mt-1 tabular-nums">{stats.totalKelas}</h3>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800">Analisis Nilai per Tingkat</h3>
              <p className="text-xs text-slate-500">Rata-rata, tertinggi, dan terendah per tingkat kelas</p>
            </div>
          </div>
          <div className="relative w-full h-72">
            <canvas ref={tingkatCanvasRef} />
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800">Analisis Nilai per Mata Pelajaran</h3>
              <p className="text-xs text-slate-500">Rata-rata, tertinggi, dan terendah per mata pelajaran</p>
            </div>
          </div>
          <div className="relative w-full h-72">
            <canvas ref={mapelCanvasRef} />
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-slate-800">Grafik Komparasi Data Master</h3>
          <span className="text-xs font-medium text-slate-500">Supabase Realtime</span>
        </div>
        <div className="relative w-full h-64">
          <canvas ref={masterCanvasRef} />
        </div>
      </div>
    </div>
  );
}
