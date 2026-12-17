import React from 'react';
import { Award, CheckCircle2, AlertTriangle, Printer, LogOut, XCircle, MinusCircle } from 'lucide-react';
import type { ExamResultSummary } from '../types/cbt';
import { downloadStudentProofPdf } from '../lib/export-utils';
import { ThemeToggleButton } from '../components/cbt/ThemeToggleButton';

interface ExamCompletedPageProps {
  result: ExamResultSummary;
  onLogout: () => void;
}

export const ExamCompletedPage: React.FC<ExamCompletedPageProps> = ({ result, onLogout }) => {
  const isPassed = result.passingStatus === 'Lulus';
  const isLocked = result.completionStatus.toLowerCase().includes('terkunci');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <span className="font-display font-bold text-base text-slate-900 truncate">
          {result.institution.schoolName}
        </span>
        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggleButton compact />
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="text-center border-b border-slate-100 pb-6 mb-6">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 ${
                isLocked
                  ? 'bg-red-100 text-red-700'
                  : isPassed
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              {isLocked ? (
                <AlertTriangle className="w-7 h-7" />
              ) : isPassed ? (
                <Award className="w-7 h-7" />
              ) : (
                <CheckCircle2 className="w-7 h-7" />
              )}
            </div>

            <p className="text-xs font-medium text-slate-500">
              {result.institution.examEventName} · {result.institution.academicYear}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 font-display mt-1">
              {isLocked ? 'Ujian Terkunci Otomatis' : 'Ujian Telah Diselesaikan'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {result.examTitle} ({result.subjectName})
            </p>
          </div>

          {/* Identitas Peserta */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 text-sm">
            <div>
              <p className="text-xs text-slate-500">Nomor Peserta</p>
              <p className="font-mono font-semibold text-slate-900 mt-0.5">{result.participant.examNumber}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Nama Lengkap</p>
              <p className="font-semibold text-slate-900 mt-0.5">{result.participant.fullName}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Kelas / Rombel</p>
              <p className="font-semibold text-slate-900 mt-0.5">{result.participant.className}</p>
            </div>
          </div>

          {/* Skor Utama */}
          <div className="border border-slate-200 rounded-xl p-6 text-center mb-6">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Nilai Akhir</p>
            <p
              className={`text-5xl font-bold font-mono tabular-nums mt-2 ${
                isPassed ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {result.finalScore.toFixed(1)}
            </p>
            <div className="mt-3 text-sm font-medium text-slate-700 flex items-center justify-center gap-2">
              <span>KKM: {result.passingGrade}</span>
              <span aria-hidden="true">·</span>
              <span className={isPassed ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                {result.passingStatus}
              </span>
              <span aria-hidden="true">·</span>
              <span className={isLocked ? 'text-red-700 font-semibold' : 'text-slate-600'}>
                {result.completionStatus}
              </span>
            </div>
          </div>

          {/* Rincian Jawaban */}
          <div className="grid grid-cols-3 gap-3 mb-7">
            <div className="border border-emerald-200 bg-emerald-50/70 rounded-xl p-3.5 text-center">
              <div className="flex items-center justify-center gap-1.5 text-emerald-800 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Benar</span>
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-900 mt-1">
                {result.totalCorrect}
              </p>
            </div>
            <div className="border border-red-200 bg-red-50/70 rounded-xl p-3.5 text-center">
              <div className="flex items-center justify-center gap-1.5 text-red-800 text-xs font-semibold">
                <XCircle className="w-4 h-4" />
                <span>Salah</span>
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-red-900 mt-1">
                {result.totalWrong}
              </p>
            </div>
            <div className="border border-slate-200 bg-slate-50 rounded-xl p-3.5 text-center">
              <div className="flex items-center justify-center gap-1.5 text-slate-700 text-xs font-semibold">
                <MinusCircle className="w-4 h-4" />
                <span>Kosong</span>
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.totalEmpty}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => downloadStudentProofPdf(result)}
              className="flex-1 py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Bukti Selesai Ujian (PDF)</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-3 px-5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
