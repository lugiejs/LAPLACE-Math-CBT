import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import type { AdminExam, AdminResultRow, InstitutionInfo } from '../../types/cbt';
import { exportResultsToExcel, exportResultsToPdf } from '../../lib/export-utils';

interface AdminResultsTabProps {
  adminToken: string;
  institution: InstitutionInfo;
}

export const AdminResultsTab: React.FC<AdminResultsTabProps> = ({ adminToken, institution }) => {
  const [exams, setExams] = useState<AdminExam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [results, setResults] = useState<AdminResultRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/exams', { headers: { Authorization: `Bearer ${adminToken}` } })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: AdminExam[]) => setExams(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, [adminToken]);

  const loadResults = async (examId: string) => {
    setLoading(true);
    try {
      const qs = examId ? `?examId=${encodeURIComponent(examId)}` : '';
      const res = await fetch(`/api/admin/results${qs}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) setResults(await res.json());
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResults(selectedExamId);
  }, [selectedExamId, adminToken]);

  const filterLabel = useMemo(() => {
    if (!selectedExamId) return 'Semua Mata Pelajaran';
    return exams.find((e) => e.id === selectedExamId)?.subjectName || 'Mata Pelajaran';
  }, [selectedExamId, exams]);

  const avgScore = useMemo(() => {
    if (results.length === 0) return 0;
    const sum = results.reduce((acc, r) => acc + r.finalScore, 0);
    return Math.round((sum / results.length) * 10) / 10;
  }, [results]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">Rekapitulasi Nilai Ujian</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pantau perolehan skor peserta dan unduh laporan resmi format Excel (.xlsx) atau PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={results.length === 0}
            onClick={() => exportResultsToExcel(results, institution, filterLabel)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-xs font-semibold text-emerald-900 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={results.length === 0}
            onClick={() => exportResultsToPdf(results, institution, filterLabel)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Filter & Ringkasan */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <label htmlFor="resultExamFilter" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
            Filter Ujian:
          </label>
          <select
            id="resultExamFilter"
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="flex-1 max-w-md h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">Semua Ujian / Mata Pelajaran</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.subjectName})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
          <span>
            Peserta Selesai: <strong className="text-slate-900">{results.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Rata-rata: <strong className="text-emerald-700 font-mono">{avgScore.toFixed(1)}</strong>
          </span>
          <button
            type="button"
            onClick={() => loadResults(selectedExamId)}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
            title="Muat ulang nilai"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabel Nilai */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Peserta</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Mata Pelajaran</th>
                <th className="px-4 py-3 text-right">Benar</th>
                <th className="px-4 py-3 text-right">Salah</th>
                <th className="px-4 py-3 text-right">Kosong</th>
                <th className="px-4 py-3 text-right">Nilai</th>
                <th className="px-4 py-3">Kelulusan</th>
                <th className="px-4 py-3">Status Sesi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Memuat data nilai...
                  </td>
                </tr>
              ) : results.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Belum ada hasil ujian pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                results.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.fullName}</p>
                      <p className="text-xs font-mono text-slate-500">{r.examNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.className}</td>
                    <td className="px-4 py-3 text-slate-700">{r.subjectName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                      {r.totalCorrect}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-red-700">
                      {r.totalWrong}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                      {r.totalEmpty}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {r.finalScore.toFixed(1)}
                    </td>
                    <td className="px-4 py-3">
                      {r.passingStatus === 'Lulus' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Lulus
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <XCircle className="w-3.5 h-3.5" />
                          Belum Tuntas
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <span
                        className={
                          r.completionStatus.toLowerCase().includes('terkunci')
                            ? 'text-red-700 font-semibold'
                            : 'text-slate-600'
                        }
                      >
                        {r.completionStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
