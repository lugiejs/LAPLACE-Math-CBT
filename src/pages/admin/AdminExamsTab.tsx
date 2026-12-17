import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Clock, Shuffle, CheckCircle2, PauseCircle, X } from 'lucide-react';
import type { AdminExam, OptionCount } from '../../types/cbt';

interface AdminExamsTabProps {
  adminToken: string;
  onManageQuestionsForExam: (examId: string) => void;
}

export const AdminExamsTab: React.FC<AdminExamsTabProps> = ({
  adminToken,
  onManageQuestionsForExam,
}) => {
  const [exams, setExams] = useState<AdminExam[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [passingGrade, setPassingGrade] = useState(75);
  const [isActive, setIsActive] = useState(true);
  const [randomizeQuestions, setRandomizeQuestions] = useState(false);
  const [optionCount, setOptionCount] = useState<OptionCount>(5);
  const [formError, setFormError] = useState<string | null>(null);

  const loadExams = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/exams', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) setExams(await res.json());
    } catch {
      // Ignore transient network errors when refreshing exams
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExams();
  }, [adminToken]);

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setSubjectName('');
    setDurationMinutes(90);
    setPassingGrade(75);
    setIsActive(true);
    setRandomizeQuestions(false);
    setOptionCount(5);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (ex: AdminExam) => {
    setEditingId(ex.id);
    setTitle(ex.title);
    setSubjectName(ex.subjectName);
    setDurationMinutes(ex.durationMinutes);
    setPassingGrade(ex.passingGrade);
    setIsActive(ex.isActive);
    setRandomizeQuestions(ex.randomizeQuestions);
    setOptionCount(ex.optionCount ?? 5);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const url = editingId ? `/api/admin/exams/${editingId}` : '/api/admin/exams';
    const method = editingId ? 'PUT' : 'POST';
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title,
          subjectName,
          durationMinutes: Number(durationMinutes),
          passingGrade: Number(passingGrade),
          isActive,
          randomizeQuestions,
          optionCount,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Gagal menyimpan jadwal ujian.');
        return;
      }

      setModalOpen(false);
      loadExams();
    } catch {
      setFormError('Gagal terhubung ke server saat menyimpan jadwal ujian.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/exams/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) loadExams();
    } catch {
      // Ignore transient network errors on delete
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">Manajemen Jadwal Ujian</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Atur mata pelajaran, durasi pengerjaan, KKM kelulusan, pengacakan soal, dan status aktif.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Ujian Baru</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Memuat daftar ujian...
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Belum ada ujian yang dibuat.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {exams.map((ex) => (
            <div
              key={ex.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">{ex.subjectName}</p>
                    <h2 className="text-base font-bold text-slate-900 font-display mt-0.5">
                      {ex.title}
                    </h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      ex.isActive ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {ex.isActive ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aktif</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Nonaktif</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {ex.durationMinutes} Menit
                  </span>
                  <span>KKM: {ex.passingGrade}</span>
                  <span>
                    {(ex.optionCount ?? 5)} Pilihan (A–{ex.optionCount === 4 ? 'D' : 'E'})
                  </span>
                  <span>{ex.questionCount} Soal</span>
                  <span>{ex.completedCount} Selesai</span>
                  {ex.randomizeQuestions && (
                    <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                      <Shuffle className="w-3.5 h-3.5" />
                      Acak Soal
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onManageQuestionsForExam(ex.id)}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  Kelola Bank Soal ({ex.questionCount}) →
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(ex)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                    title="Edit ujian"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ex.id)}
                    className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700"
                    title="Hapus ujian"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                {editingId ? 'Edit Jadwal Ujian' : 'Buat Ujian Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Ujian</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="Contoh: Asesmen Madrasah — Bahasa Arab"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Pelajaran</label>
                <input
                  type="text"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  required
                  placeholder="Contoh: Bahasa Arab"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Durasi (Menit)</label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nilai KKM</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={passingGrade}
                    onChange={(e) => setPassingGrade(Number(e.target.value))}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah Pilihan Jawaban Default
                </label>
                <select
                  value={optionCount}
                  onChange={(e) => setOptionCount(Number(e.target.value) as OptionCount)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value={5}>5 Pilihan (A – E) · Jenjang SMA / MA / SMK</option>
                  <option value={4}>4 Pilihan (A – D) · Jenjang SD / MI / SMP / MTs</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Otomatis dipakai saat membuat soal baru, namun tetap bisa diubah per soal di Bank Soal.
                </p>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Aktifkan ujian (tampil di halaman login siswa)</span>
              </label>

              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={randomizeQuestions}
                  onChange={(e) => setRandomizeQuestions(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Acak urutan soal untuk setiap peserta</span>
              </label>

              {formError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {formError}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                >
                  Simpan Ujian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
