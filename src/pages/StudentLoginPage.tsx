import React, { useState } from 'react';
import {
  BookOpen,
  ShieldCheck,
  Clock,
  Wifi,
  AlertCircle,
  ArrowRight,
  Lock,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';
import type { InstitutionInfo, PublicExam, StudentSessionPayload } from '../types/cbt';
import { ThemeToggleButton } from '../components/cbt/ThemeToggleButton';

interface StudentLoginPageProps {
  institution: InstitutionInfo;
  exams: PublicExam[];
  onStartSession: (payload: StudentSessionPayload) => void;
  onNavigateAdmin: () => void;
  onNavigateDeveloper: () => void;
}

type LookupStatus = 'idle' | 'loading' | 'found' | 'not_found' | 'error';

export const StudentLoginPage: React.FC<StudentLoginPageProps> = ({
  institution,
  exams,
  onStartSession,
  onNavigateAdmin,
  onNavigateDeveloper,
}) => {
  const [examNumber, setExamNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [matchedClassName, setMatchedClassName] = useState('');
  const [lookupStatus, setLookupStatus] = useState<LookupStatus>('idle');
  const [examId, setExamId] = useState<string>(exams[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<{ title: string; message: string } | null>(null);

  const selectedExam = exams.find((e) => e.id === examId) || exams[0];

  React.useEffect(() => {
    if (!examId && exams.length > 0) {
      setExamId(exams[0].id);
    }
  }, [exams, examId]);

  React.useEffect(() => {
    const trimmed = examNumber.trim();
    if (!trimmed) {
      setLookupStatus('idle');
      setFullName('');
      setMatchedClassName('');
      return;
    }

    const controller = new AbortController();
    setLookupStatus('loading');
    setFullName('');
    setMatchedClassName('');

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/student/lookup-participant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ examNumber: trimmed }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setLookupStatus('error');
          return;
        }
        if (data.found && data.fullName) {
          setFullName(String(data.fullName));
          setMatchedClassName(String(data.className || ''));
          setLookupStatus('found');
        } else {
          setFullName('');
          setMatchedClassName('');
          setLookupStatus('not_found');
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setLookupStatus('error');
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [examNumber]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lookupStatus === 'not_found') {
      setModalError({
        title: 'Peserta Belum Terdaftar',
        message: 'Peserta belum terdaftar! Periksa kembali nomor peserta Anda atau hubungi Proktor/Admin.',
      });
      return;
    }
    if (!examNumber.trim() || !fullName.trim() || !examId) {
      setModalError({
        title: 'Data Belum Lengkap',
        message:
          lookupStatus === 'loading'
            ? 'Sedang memeriksa nomor peserta di database. Tunggu sebentar lalu coba lagi.'
            : 'Harap masukkan Nomor Peserta yang terdaftar dan pilih Mata Ujian yang aktif.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examNumber: examNumber.trim(),
          fullName: fullName.trim(),
          examId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        let title = 'Akses Ujian Ditolak';
        if (data.code === 'PARTICIPANT_NOT_FOUND') title = 'Data Peserta Tidak Ditemukan';
        else if (data.code === 'ALREADY_COMPLETED') title = 'Ujian Sudah Diselesaikan';
        else if (data.code === 'SESSION_LOCKED') title = 'Sesi Ujian Terkunci';
        else if (data.code === 'NAME_MISMATCH') title = 'Verifikasi Nama Gagal';

        setModalError({
          title,
          message: data.error || 'Terjadi kesalahan saat memverifikasi data peserta.',
        });
        return;
      }

      // Aktifkan Fullscreen saat pengguna menekan tombol mulai ujian (user gesture)
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Tetap lanjutkan jika iframe sandbox tidak mengizinkan fullscreen
      }

      onStartSession(data as StudentSessionPayload);
    } catch {
      setModalError({
        title: 'Koneksi Bermasalah',
        message: 'Tidak dapat terhubung ke server ujian. Periksa jaringan Anda dan coba lagi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar 3-Zona */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
              {institution.logoUrl ? (
                <img
                  src={institution.logoUrl}
                  alt={`Logo ${institution.schoolName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-0.5"
                />
              ) : (
                <BookOpen className="w-5 h-5 text-emerald-700" />
              )}
            </div>
            <span className="font-display font-bold text-base sm:text-lg text-slate-900 whitespace-nowrap truncate">
              {institution.schoolName}
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#portal-login" className="text-slate-900 whitespace-nowrap shrink-0">
              Portal Peserta
            </a>
            <a href="#ketentuan-ujian" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Tata Tertib
            </a>
            <button
              type="button"
              onClick={onNavigateDeveloper}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Profil Pengembang
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <ThemeToggleButton compact />
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-slate-600" />
              <span>Panel Proktor</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="portal-login" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Kolom Kiri: Identitas Ujian & Protokol Integritas */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-emerald-800 flex items-center gap-2">
                <span>{institution.examEventName}</span>
                <span aria-hidden="true">·</span>
                <span>Tahun Pelajaran {institution.academicYear}</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-display tracking-tight leading-tight">
                Ruang Ujian Berbasis Komputer Peserta
              </h1>
              <p className="text-slate-600 text-base leading-relaxed max-w-xl">
                Masukkan Nomor Peserta dan Nama Lengkap sesuai kartu peserta ujian Anda. Jawaban tersimpan otomatis di perangkat dan disinkronkan ke server secara berkala.
              </p>
            </div>

            <div
              id="ketentuan-ujian"
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
            >
              <h2 className="text-sm font-bold text-slate-900 font-display">
                Ketentuan Pelaksanaan Ujian
              </h2>

              <ul className="space-y-3.5 text-sm text-slate-700">
                <li className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900">Mode Layar Penuh &amp; Pengawas Aktif</p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Dilarang berpindah tab, membuka jendela lain, atau menyalin soal. Batas toleransi 2 kali peringatan; pelanggaran ke-3 mengunci ujian otomatis.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900">Penghitung Waktu Berbasis Server</p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Waktu ujian berjalan sinkron dengan server madrasah dan tidak terpengaruh jam perangkat lokal.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Wifi className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900">Ketahanan Koneksi Otomatis</p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Jika internet terputus sementara, jawaban tetap aman tersimpan di perangkat dan terkirim otomatis saat koneksi pulih.
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </div>

          {/* Kolom Kanan: Formulir Login Peserta */}
          <div className="lg:col-span-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900 font-display">
                  Verifikasi Identitas Peserta
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Pastikan data sesuai dengan Kartu Peserta Asesmen Anda.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="examNumber" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Nomor Peserta
                  </label>
                  <div className="relative">
                    <input
                      id="examNumber"
                      type="text"
                      value={examNumber}
                      onChange={(e) => setExamNumber(e.target.value)}
                      placeholder="Masukkan nomor peserta ujian"
                      className={`w-full h-11 px-3.5 pr-10 rounded-lg border bg-white text-slate-900 font-mono text-sm focus:outline-none focus:ring-2 ${
                        lookupStatus === 'not_found'
                          ? 'border-red-400 focus:ring-red-500 focus:border-red-500'
                          : lookupStatus === 'found'
                          ? 'border-emerald-500 focus:ring-emerald-600 focus:border-emerald-600'
                          : 'border-slate-300 focus:ring-emerald-600 focus:border-emerald-600'
                      }`}
                      autoComplete="off"
                    />
                    {lookupStatus === 'loading' && (
                      <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3.5 top-3.5" />
                    )}
                    {lookupStatus === 'found' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3.5 top-3.5" />
                    )}
                    {lookupStatus === 'not_found' && (
                      <AlertCircle className="w-4 h-4 text-red-600 absolute right-3.5 top-3.5" />
                    )}
                  </div>

                  {lookupStatus === 'not_found' && (
                    <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Peserta belum terdaftar!</span>
                    </p>
                  )}
                  {lookupStatus === 'found' && (
                    <p className="mt-1.5 text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Data peserta ditemukan{matchedClassName ? ` · Kelas ${matchedClassName}` : ''}
                      </span>
                    </p>
                  )}
                  {lookupStatus === 'error' && (
                    <p className="mt-1.5 text-xs text-amber-700">
                      Gagal memeriksa nomor peserta ke server. Coba lagi sebentar.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="fullName" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Nama Lengkap Peserta
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    readOnly
                    value={fullName}
                    placeholder={
                      lookupStatus === 'not_found'
                        ? 'Peserta belum terdaftar!'
                        : 'Terisi otomatis sesuai nomor peserta'
                    }
                    className={`w-full h-11 px-3.5 rounded-lg border text-sm focus:outline-none ${
                      lookupStatus === 'found'
                        ? 'border-emerald-300 bg-emerald-50/50 text-slate-900 font-semibold'
                        : lookupStatus === 'not_found'
                        ? 'border-red-300 bg-red-50/60 text-red-700'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                    autoComplete="off"
                  />
                </div>

                <div>
                  <label htmlFor="examId" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Pilih Ujian Aktif
                  </label>
                  {exams.length === 0 ? (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      Belum ada jadwal ujian berstatus Aktif saat ini. Hubungi Proktor/Admin.
                    </div>
                  ) : (
                    <select
                      id="examId"
                      value={examId}
                      onChange={(e) => setExamId(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    >
                      {exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title} ({ex.subjectName})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {selectedExam && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-3 gap-3 text-center">
                    <div>
                      <p className="text-xs text-slate-500">Mata Pelajaran</p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                        {selectedExam.subjectName}
                      </p>
                    </div>
                    <div className="border-x border-slate-200">
                      <p className="text-xs text-slate-500">Durasi</p>
                      <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {selectedExam.durationMinutes} Menit
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Jumlah Soal</p>
                      <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {selectedExam.questionCount} Butir
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || exams.length === 0}
                  className="w-full h-12 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>{submitting ? 'Memverifikasi Sesi...' : 'Mulai Ujian Sekarang'}</span>
                  {!submitting && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Minimal */}
      <footer className="border-t border-slate-200 bg-white py-4 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <span>
            {institution.schoolName} · {institution.examEventName} · Tahun Pelajaran {institution.academicYear}
          </span>
          <button
            type="button"
            onClick={onNavigateDeveloper}
            className="font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            Profil Pengembang Web Ujian
          </button>
        </div>
      </footer>

      {/* Modal Error Validasi */}
      {modalError && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 font-display">{modalError.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalError(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
                aria-label="Tutup pesan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed mb-5">{modalError.message}</p>
            <button
              type="button"
              onClick={() => setModalError(null)}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
