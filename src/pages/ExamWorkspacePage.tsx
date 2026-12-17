import React, { useCallback, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  CloudOff,
  RefreshCw,
  Send,
  ShieldAlert,
  ZoomIn,
  X,
  Grid,
  HelpCircle,
  CheckCircle2,
  ImageOff,
  Type,
} from 'lucide-react';
import type { ExamResultSummary, OptionKey, StudentSessionPayload } from '../types/cbt';
import { MathRenderer } from '../components/cbt/MathRenderer';
import { hasInlinePrimaryImage } from '../lib/katex-utils';
import { CountdownTimer } from '../components/cbt/CountdownTimer';
import { QuestionNavigator } from '../components/cbt/QuestionNavigator';
import { AntiCheatGuard } from '../components/cbt/AntiCheatGuard';
import { ThemeToggleButton } from '../components/cbt/ThemeToggleButton';
import {
  QUESTION_FONT_OPTIONS,
  getQuestionFontConfig,
  readStoredQuestionFontSize,
  saveQuestionFontSize,
  type QuestionFontSize,
} from '../lib/theme';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { useExamSession } from '../hooks/useExamSession';

interface ExamWorkspacePageProps {
  sessionPayload: StudentSessionPayload;
  onExamFinished: (result: ExamResultSummary) => void;
  onSessionAborted: (reason: string) => void;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D', 'E'];

export const ExamWorkspacePage: React.FC<ExamWorkspacePageProps> = ({
  sessionPayload,
  onExamFinished,
  onSessionAborted,
}) => {
  const { sessionToken, session, participant, questions, answers, serverTimeMs } = sessionPayload;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [questionFontSize, setQuestionFontSize] = useState<QuestionFontSize>(() =>
    readStoredQuestionFontSize()
  );

  const handleChangeFontSize = (nextSize: QuestionFontSize) => {
    setQuestionFontSize(nextSize);
    saveQuestionFontSize(nextSize);
  };

  const activeFontConfig = getQuestionFontConfig(questionFontSize);

  const handleSessionClosed = useCallback(
    (_code: string, msg: string) => {
      onSessionAborted(msg);
    },
    [onSessionAborted]
  );

  const { answersMap, syncStatus, updateAnswer, clearLocalBackup } = useExamSession({
    sessionId: session.id,
    sessionToken,
    initialAnswers: answers,
    onSessionClosed: handleSessionClosed,
  });

  const handleForceLocked = useCallback(
    (resultObj: unknown) => {
      clearLocalBackup();
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      onExamFinished(resultObj as ExamResultSummary);
    },
    [clearLocalBackup, onExamFinished]
  );

  const antiCheat = useAntiCheat({
    enabled: !submitting,
    initialViolations: session.violationsCount,
    sessionToken,
    onForceLocked: handleForceLocked,
  });

  const submitExam = useCallback(
    async (reason: 'manual' | 'timeout') => {
      if (submitting) return;
      setSubmitting(true);
      setSubmitError(null);
      try {
        const allAnswers = Object.values(answersMap);
        const res = await fetch('/api/student/submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ answers: allAnswers, reason }),
        });

        const data = await res.json();
        if (!res.ok) {
          setSubmitError(data.error || 'Gagal mengirim jawaban ujian.');
          setSubmitting(false);
          return;
        }

        clearLocalBackup();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onExamFinished(data.result as ExamResultSummary);
      } catch {
        setSubmitError('Koneksi terputus saat mengirim jawaban akhir. Jawaban tersimpan lokal—silakan coba kirim ulang.');
        setSubmitting(false);
      }
    },
    [answersMap, sessionToken, submitting, clearLocalBackup, onExamFinished]
  );

  const handleExpire = useCallback(() => {
    submitExam('timeout');
  }, [submitExam]);

  const currentQuestion = questions[currentIndex];
  const currentAnswer = currentQuestion ? answersMap[currentQuestion.id] : undefined;

  const summaryCounts = useMemo(() => {
    let answered = 0;
    let doubtful = 0;
    let unanswered = 0;
    for (const q of questions) {
      const a = answersMap[q.id];
      if (a?.isDoubtful) doubtful += 1;
      else if (a?.selectedOption) answered += 1;
      else unanswered += 1;
    }
    return { answered, doubtful, unanswered };
  }, [questions, answersMap]);

  if (!currentQuestion) {
    return null;
  }

  const activeOptionCount =
    currentQuestion.optionCount === 4 ||
    (!currentQuestion.optionE?.trim() && !currentQuestion.optionEImage)
      ? 4
      : 5;

  const activeOptionKeys = OPTION_KEYS.slice(0, activeOptionCount);

  const getOptionContent = (key: OptionKey) => {
    switch (key) {
      case 'A':
        return { text: currentQuestion.optionA, image: currentQuestion.optionAImage };
      case 'B':
        return { text: currentQuestion.optionB, image: currentQuestion.optionBImage };
      case 'C':
        return { text: currentQuestion.optionC, image: currentQuestion.optionCImage };
      case 'D':
        return { text: currentQuestion.optionD, image: currentQuestion.optionDImage };
      case 'E':
        return { text: currentQuestion.optionE, image: currentQuestion.optionEImage };
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 cbt-exam-protected">
      <AntiCheatGuard
        isFullscreen={antiCheat.isFullscreen}
        fullscreenRequired={antiCheat.fullscreenRequired}
        violationsCount={antiCheat.violationsCount}
        warningModal={antiCheat.warningModal}
        shortcutBlockedNotice={antiCheat.shortcutBlockedNotice}
        onEnterFullscreen={antiCheat.requestEnterFullscreen}
        onDismissWarning={antiCheat.dismissWarning}
      />

      {/* Top Exam Header Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Info Mata Pelajaran & Peserta */}
          <div className="min-w-0 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
              aria-label="Buka navigasi soal"
            >
              <Grid className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                {session.subjectName}
              </h1>
              <div className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                <span className="font-medium text-slate-700 truncate">{participant.fullName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{participant.examNumber}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{questions.length} Soal</span>
              </div>
            </div>
          </div>

          {/* Indikator Koneksi, Pelanggaran, Timer & Akhiri */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Sync Status */}
            <div
              className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                syncStatus === 'offline'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : syncStatus === 'syncing'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {syncStatus === 'offline' ? (
                <>
                  <CloudOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Koneksi Terputus - Jawaban Tersimpan Sementara di Perangkat</span>
                </>
              ) : syncStatus === 'syncing' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Menyimpan jawaban...</span>
                </>
              ) : (
                <>
                  <CloudCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Tersimpan di Server</span>
                </>
              )}
            </div>

            {/* Pelanggaran Counter */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold tabular-nums ${
                antiCheat.violationsCount > 0
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
              title="Catatan pelanggaran batas toleransi (maks 2 peringatan)"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{antiCheat.violationsCount}/2</span>
            </div>

            <CountdownTimer
              expiresAtIso={session.expiresAt}
              serverTimeMs={serverTimeMs}
              onExpire={handleExpire}
            />

            <ThemeToggleButton compact />

            <button
              type="button"
              onClick={() => setConfirmModalOpen(true)}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Akhiri Ujian</span>
            </button>
          </div>
        </div>

        {/* Banner Offline Mobile */}
        {syncStatus === 'offline' && (
          <div className="md:hidden bg-red-600 text-white text-xs font-medium px-4 py-1.5 text-center">
            Koneksi Terputus - Jawaban Tersimpan Sementara di Perangkat
          </div>
        )}
      </header>

      {/* Main Content Layout */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigasi Soal (Desktop) */}
        <div className="hidden lg:block lg:col-span-3 sticky top-20">
          <QuestionNavigator
            questions={questions}
            answersMap={answersMap}
            currentIndex={currentIndex}
            onSelectIndex={setCurrentIndex}
          />
        </div>

        {/* Lembar Soal & Opsi Jawaban */}
        <main className="lg:col-span-9 bg-white border border-slate-200 rounded-xl p-5 sm:p-8 flex flex-col min-h-[560px]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-6">
            <div className="flex items-center gap-3">
              <span className="font-display font-bold text-lg text-slate-900">
                Soal {currentQuestion.displayNumber}
              </span>
              <span className="text-xs text-slate-500">
                dari {questions.length} soal · Bobot {currentQuestion.scoreWeight} poin
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Pengatur Ukuran Teks Soal */}
              <div
                role="group"
                aria-label="Ukuran teks soal"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              >
                <span className="inline-flex items-center gap-1 pl-2 pr-1 text-[11px] font-medium text-slate-500">
                  <Type className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Teks:</span>
                </span>
                {QUESTION_FONT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleChangeFontSize(opt.key)}
                    title={`Ukuran teks soal: ${opt.label}`}
                    aria-pressed={questionFontSize === opt.key}
                    className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      questionFontSize === opt.key
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 transition-colors">
                <input
                  type="checkbox"
                  checked={Boolean(currentAnswer?.isDoubtful)}
                  onChange={(e) =>
                    updateAnswer(
                      currentQuestion.id,
                      currentAnswer?.selectedOption ?? null,
                      e.target.checked
                    )
                  }
                  className="w-4 h-4 accent-amber-600 rounded"
                />
                <span className="text-xs font-semibold text-amber-900">Ragu-ragu</span>
              </label>
            </div>
          </div>

          {/* Stimulus Gambar Soal (jika tidak disisipkan di tengah teks via [[GAMBAR]]) */}
          {currentQuestion.imageUrl && !hasInlinePrimaryImage(currentQuestion.questionText) && (
            <div className="mb-6">
              {brokenImages[currentQuestion.imageUrl] ? (
                <div className="border border-slate-200 bg-slate-50 rounded-xl p-6 flex items-center gap-3 text-slate-500 text-sm max-w-md">
                  <ImageOff className="w-5 h-5 shrink-0" />
                  <span>Gambar stimulus soal tidak dapat dimuat.</span>
                </div>
              ) : (
                <div className="relative inline-block group border border-slate-200 rounded-xl overflow-hidden bg-white max-w-xl">
                  <img
                    src={currentQuestion.imageUrl}
                    alt={`Gambar stimulus soal nomor ${currentQuestion.displayNumber}`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenImages((prev) => ({
                        ...prev,
                        [currentQuestion.imageUrl!]: true,
                      }))
                    }
                    onClick={() => setZoomImageUrl(currentQuestion.imageUrl)}
                    className="max-h-80 w-auto object-contain cursor-zoom-in"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomImageUrl(currentQuestion.imageUrl)}
                    className="absolute bottom-2 right-2 bg-slate-900/80 hover:bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-opacity"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>Perbesar</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Teks Pertanyaan (mendukung KaTeX, Tabel, dan Gambar di Tengah Teks) */}
          <div className={`${activeFontConfig.proseClass} text-slate-900 mb-7 max-w-3xl transition-all`}>
            <MathRenderer
              content={currentQuestion.questionText}
              primaryImageUrl={currentQuestion.imageUrl}
              onImageClick={(url) => setZoomImageUrl(url)}
              brokenImages={brokenImages}
              onImageError={(url) =>
                setBrokenImages((prev) => ({
                  ...prev,
                  [url]: true,
                }))
              }
            />
          </div>

          {/* Pilihan Ganda Dinamis */}
          <div className="space-y-3 mb-8 max-w-3xl">
            {activeOptionKeys.map((key) => {
              const opt = getOptionContent(key);
              const isSelected = currentAnswer?.selectedOption === key;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    updateAnswer(
                      currentQuestion.id,
                      key,
                      Boolean(currentAnswer?.isDoubtful)
                    )
                  }
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/90 border-emerald-600 ring-1 ring-emerald-600'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg font-mono text-sm font-bold flex items-center justify-center shrink-0 border transition-colors ${
                      isSelected
                        ? 'bg-emerald-700 border-emerald-800 text-white'
                        : 'bg-slate-100 border-slate-300 text-slate-700'
                    }`}
                  >
                    {key}
                  </span>
                  <div className="flex-1 min-w-0 pt-0.5 space-y-2">
                    <div className={`${activeFontConfig.optionClass} text-slate-900`}>
                      <MathRenderer content={opt.text} />
                    </div>
                    {opt.image && !brokenImages[opt.image] && (
                      <img
                        src={opt.image}
                        alt={`Gambar opsi ${key}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [opt.image!]: true }))
                        }
                        className="max-h-40 rounded-lg border border-slate-200 object-contain bg-white"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Bottom Action Bar */}
          <div className="mt-auto pt-5 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-sm font-semibold text-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            <span className="text-xs sm:text-sm font-medium text-slate-600 tabular-nums">
              Soal {currentIndex + 1} dari {questions.length}
            </span>

            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmModalOpen(true)}
                className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Selesai Ujian</span>
              </button>
            )}
          </div>
        </main>
      </div>

      {/* Drawer Navigasi Soal (Mobile) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden flex justify-start">
          <div className="bg-slate-50 w-80 max-w-full h-full p-4 overflow-y-auto flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-slate-900">Daftar Nomor Soal</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <QuestionNavigator
              questions={questions}
              answersMap={answersMap}
              currentIndex={currentIndex}
              onSelectIndex={(idx) => {
                setCurrentIndex(idx);
                setMobileNavOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Modal Zoom Gambar */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-2xl p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-md"
              aria-label="Tutup perbesaran gambar"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={zoomImageUrl}
              alt="Perbesaran stimulus soal"
              referrerPolicy="no-referrer"
              className="max-h-[82vh] w-auto object-contain rounded-lg"
            />
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Kirim Jawaban */}
      {confirmModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 font-display mb-2">
              Konfirmasi Akhiri Ujian
            </h3>
            <p className="text-sm text-slate-600 mb-5">
              Setelah jawaban dikirim, Anda tidak dapat mengubah jawaban atau masuk kembali ke ujian ini.
            </p>

            <div className="grid grid-cols-3 gap-2.5 mb-5 text-center">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                <p className="text-xl font-bold font-mono tabular-nums text-emerald-800">
                  {summaryCounts.answered}
                </p>
                <p className="text-xs font-medium text-emerald-900 mt-0.5">Dijawab</p>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-xl font-bold font-mono tabular-nums text-amber-800">
                  {summaryCounts.doubtful}
                </p>
                <p className="text-xs font-medium text-amber-900 mt-0.5">Ragu-ragu</p>
              </div>
              <div className="bg-slate-100 border border-slate-200 rounded-xl p-3">
                <p className="text-xl font-bold font-mono tabular-nums text-slate-800">
                  {summaryCounts.unanswered}
                </p>
                <p className="text-xs font-medium text-slate-700 mt-0.5">Kosong</p>
              </div>
            </div>

            {(summaryCounts.unanswered > 0 || summaryCounts.doubtful > 0) && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-start gap-2 mb-5">
                <HelpCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Masih terdapat soal yang belum dijawab atau bertanda ragu-ragu. Pastikan semua soal telah diperiksa.
                </span>
              </div>
            )}

            {submitError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 mb-4">
                {submitError}
              </div>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmModalOpen(false)}
                className="flex-1 py-2.5 px-4 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitExam('manual')}
                className="flex-1 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {submitting ? 'Mengirim...' : 'Kirim Jawaban'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
