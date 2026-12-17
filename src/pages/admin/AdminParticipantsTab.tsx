import React, { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Download,
  Upload,
  Search,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { AdminParticipant } from '../../types/cbt';
import { downloadParticipantTemplate, parseParticipantExcel } from '../../lib/export-utils';

interface AdminParticipantsTabProps {
  adminToken: string;
}

export const AdminParticipantsTab: React.FC<AdminParticipantsTabProps> = ({ adminToken }) => {
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal Form Tambah/Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [examNumber, setExamNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Import Excel Status
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [importing, setImporting] = useState(false);

  const loadParticipants = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/participants', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        setParticipants(await res.json());
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadParticipants();
  }, [adminToken]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter(
      (p) =>
        p.examNumber.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.className.toLowerCase().includes(q)
    );
  }, [participants, searchQuery]);

  const openCreateModal = () => {
    setEditingId(null);
    setExamNumber('');
    setFullName('');
    setClassName('');
    setIsActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (p: AdminParticipant) => {
    setEditingId(p.id);
    setExamNumber(p.examNumber);
    setFullName(p.fullName);
    setClassName(p.className);
    setIsActive(p.isActive);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const url = editingId ? `/api/admin/participants/${editingId}` : '/api/admin/participants';
    const method = editingId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ examNumber, fullName, className, isActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Gagal menyimpan data peserta.');
        return;
      }

      setModalOpen(false);
      loadParticipants();
    } catch {
      setFormError('Gagal terhubung ke server saat menyimpan data peserta.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/participants/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        loadParticipants();
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    setImportFeedback(null);
    try {
      const rows = await parseParticipantExcel(file);
      const res = await fetch('/api/admin/participants/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportFeedback({ type: 'err', message: data.error || 'Gagal mengimpor data peserta.' });
        return;
      }
      setImportFeedback({
        type: 'ok',
        message: `Import berhasil: ${data.inserted} peserta baru ditambahkan, ${data.updated} peserta diperbarui.`,
      });
      loadParticipants();
    } catch (err) {
      setImportFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Gagal membaca berkas Excel.',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">Manajemen Data Peserta</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola daftar peserta ujian atau impor massal dari berkas Excel (.xlsx / .csv).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={downloadParticipantTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Unduh Template Excel</span>
          </button>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-900 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{importing ? 'Mengimpor...' : 'Import Excel'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelUpload}
              disabled={importing}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Peserta</span>
          </button>
        </div>
      </div>

      {importFeedback && (
        <div
          className={`rounded-xl p-3.5 text-sm border flex items-center justify-between ${
            importFeedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {importFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{importFeedback.message}</span>
          </div>
          <button type="button" onClick={() => setImportFeedback(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor peserta, nama, atau kelas..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            Menampilkan {filtered.length} dari {participants.length} peserta
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Nomor Peserta</th>
                <th className="px-4 py-3">Nama Lengkap</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Memuat daftar peserta...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada data peserta yang sesuai.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">{p.examNumber}</td>
                    <td className="px-4 py-3 text-slate-900 font-medium">{p.fullName}</td>
                    <td className="px-4 py-3 text-slate-700">{p.className}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          p.isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {p.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                          title="Edit peserta"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700"
                          title="Hapus peserta"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Modal Tambah/Edit Peserta */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                {editingId ? 'Edit Data Peserta' : 'Tambah Peserta Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveParticipant} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Peserta</label>
                <input
                  type="text"
                  value={examNumber}
                  onChange={(e) => setExamNumber(e.target.value)}
                  required
                  placeholder="Contoh: 2026-007"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas / Rombel</label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  required
                  placeholder="Contoh: XII IPA 1"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Peserta diizinkan mengikuti ujian (Aktif)</span>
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
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
