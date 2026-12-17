import React, { useEffect, useState } from 'react';
import {
  Users,
  Activity,
  CheckCircle2,
  Clock,
  ShieldAlert,
  TrendingUp,
  Save,
  Upload,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import type { AdminDashboardStats, AdminLiveSession, InstitutionInfo } from '../../types/cbt';

interface AdminDashboardTabProps {
  adminToken: string;
  institution: InstitutionInfo;
  onInstitutionUpdated: (next: InstitutionInfo) => void;
}

export const AdminDashboardTab: React.FC<AdminDashboardTabProps> = ({
  adminToken,
  institution,
  onInstitutionUpdated,
}) => {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [liveSessions, setLiveSessions] = useState<AdminLiveSession[]>([]);
  const [loading, setLoading] = useState(true);

  // Profil Sekolah Form
  const [schoolName, setSchoolName] = useState(institution.schoolName);
  const [logoUrl, setLogoUrl] = useState(institution.logoUrl || '');
  const [academicYear, setAcademicYear] = useState(institution.academicYear);
  const [examEventName, setExamEventName] = useState(institution.examEventName);
  const [savingInst, setSavingInst] = useState(false);
  const [instNotice, setInstNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Ganti PIN Form
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinNotice, setPinNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          stats: AdminDashboardStats;
          liveSessions: AdminLiveSession[];
        };
        setStats(data.stats);
        setLiveSessions(data.liveSessions);
      }
    } catch {
      // Abaikan gangguan jaringan sementara saat memuat dashboard
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [adminToken]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInstNotice(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: form,
      });
      if (res.ok) {
        const data = (await res.json()) as { url: string };
        setLogoUrl(data.url);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setInstNotice({ type: 'err', text: err.error || 'Gagal mengunggah logo.' });
      }
    } catch {
      setInstNotice({ type: 'err', text: 'Koneksi ke server terputus saat mengunggah logo.' });
    }
  };

  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInst(true);
    setInstNotice(null);
    try {
      const res = await fetch('/api/admin/institution', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          schoolName,
          logoUrl: logoUrl || null,
          academicYear,
          examEventName,
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as InstitutionInfo;
        onInstitutionUpdated(updated);
        setInstNotice({ type: 'ok', text: 'Profil satuan pendidikan berhasil diperbarui.' });
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setInstNotice({ type: 'err', text: err.error || 'Gagal menyimpan profil sekolah.' });
      }
    } catch {
      setInstNotice({
        type: 'err',
        text: 'Gagal terhubung ke server saat menyimpan profil sekolah. Silakan coba lagi.',
      });
    } finally {
      setSavingInst(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinNotice(null);
    try {
      const res = await fetch('/api/admin/auth/change-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ currentPin, newPin }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPinNotice({ type: 'err', text: data.error || 'Gagal mengubah PIN.' });
        return;
      }
      setCurrentPin('');
      setNewPin('');
      setPinNotice({ type: 'ok', text: 'PIN Admin berhasil diperbarui.' });
    } catch {
      setPinNotice({ type: 'err', text: 'Gagal terhubung ke server saat memperbarui PIN.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Dashboard Monitoring &amp; Profil Madrasah
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Ringkasan aktivitas ujian daring dan konfigurasi identitas satuan pendidikan.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang Data</span>
        </button>
      </div>

      {/* Kartu Statistik Ringkas */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Peserta</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {stats?.totalParticipants ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Belum ujian: {stats?.notStartedCount ?? 0}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-blue-700 text-xs font-medium">
            <span>Sedang Ujian</span>
            <Activity className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-2">
            {stats?.inProgressCount ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Jadwal aktif: {stats?.activeExams ?? 0}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-emerald-700 text-xs font-medium">
            <span>Ujian Selesai</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-2">
            {stats?.completedCount ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Total soal: {stats?.totalQuestions ?? 0}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-red-700 text-xs font-medium">
            <span>Terkunci Pelanggaran</span>
            <ShieldAlert className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-2">
            {stats?.lockedCount ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Batas 3x pelanggaran</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
            <span>Rata-rata Nilai</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {stats ? stats.averageScore.toFixed(1) : '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Skala 0 – 100</p>
        </div>
      </div>

      {/* Aktivitas Sesi Terbaru */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 font-display">
            Pemantauan Sesi Peserta Terbaru
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {liveSessions.length} sesi tercatat
          </span>
        </div>

        {liveSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada peserta yang memulai sesi ujian.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Peserta</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3">Mata Pelajaran</th>
                  <th className="px-4 py-3 text-right">Progres</th>
                  <th className="px-4 py-3 text-right">Pelanggaran</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveSessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.fullName}</p>
                      <p className="text-xs font-mono text-slate-500">{s.examNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{s.className}</td>
                    <td className="px-4 py-3 text-slate-700">{s.subjectName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {s.answeredCount}/{s.totalQuestions}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <span className={s.violationsCount > 0 ? 'text-red-700 font-bold' : 'text-slate-600'}>
                        {s.violationsCount}/2
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {s.status === 'in_progress' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                          <Clock className="w-3.5 h-3.5" />
                          Sedang Ujian
                        </span>
                      ) : s.status === 'locked_cheating' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Terkunci
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Selesai
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Konfigurasi Sekolah & Ganti PIN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveInstitution}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 font-display border-b border-slate-100 pb-3">
            Profil Satuan Pendidikan &amp; Acara Ujian
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Sekolah / Madrasah
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tahun Pelajaran
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Acara / Penilaian Ujian
            </label>
            <input
              type="text"
              value={examEventName}
              onChange={(e) => setExamEventName(e.target.value)}
              required
              placeholder="Contoh: Asesmen Madrasah Berbasis Komputer 2026"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Logo Sekolah / Madrasah
            </label>
            <div className="flex items-center gap-4">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt="Preview logo"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg border border-slate-200 object-contain p-1 bg-white shrink-0"
                />
              )}
              <input
                type="text"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="URL logo atau unggah berkas"
                className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>Unggah</span>
                <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
              </label>
            </div>
          </div>

          {instNotice && (
            <p
              className={`text-xs font-medium rounded-lg px-3 py-2 border ${
                instNotice.type === 'ok'
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  : 'text-red-700 bg-red-50 border-red-200'
              }`}
            >
              {instNotice.text}
            </p>
          )}

          <div className="pt-1">
            <button
              type="submit"
              disabled={savingInst}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingInst ? 'Menyimpan...' : 'Simpan Profil Sekolah'}</span>
            </button>
          </div>
        </form>

        <form
          onSubmit={handleChangePin}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 font-display border-b border-slate-100 pb-3 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-600" />
            <span>Ubah PIN Proktor</span>
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">PIN Saat Ini</label>
            <input
              type="password"
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">PIN Baru (min 4 karakter)</label>
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              required
              minLength={4}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          {pinNotice && (
            <p
              className={`text-xs rounded-lg px-3 py-2 border ${
                pinNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {pinNotice.text}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Perbarui PIN Admin
          </button>
        </form>
      </div>
    </div>
  );
};
