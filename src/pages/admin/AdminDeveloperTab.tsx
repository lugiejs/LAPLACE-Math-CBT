import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Code2,
  Globe,
  HardDrive,
  Link2,
  Loader2,
  Mail,
  Phone,
  RotateCcw,
  Save,
  Upload,
  UserRound,
} from 'lucide-react';
import type { DeveloperProfile } from '../../types/cbt';

interface AdminDeveloperTabProps {
  adminToken: string;
  developer: DeveloperProfile;
  onDeveloperUpdated: (next: DeveloperProfile) => void;
}

type PhotoInputMode = 'drive' | 'url' | 'upload';

function extractGoogleDriveFileId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const pathMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (pathMatch?.[1]) return pathMatch[1];
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (queryMatch?.[1]) return queryMatch[1];
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
}

function buildDriveThumbnailUrl(fileId: string): string {
  const cleanId = extractGoogleDriveFileId(fileId);
  return cleanId ? `https://drive.google.com/thumbnail?id=${cleanId}` : '';
}

export const AdminDeveloperTab: React.FC<AdminDeveloperTabProps> = ({
  adminToken,
  developer,
  onDeveloperUpdated,
}) => {
  const [form, setForm] = useState<DeveloperProfile>(developer);
  const [photoMode, setPhotoMode] = useState<PhotoInputMode>('drive');
  const [driveFileId, setDriveFileId] = useState<string>(() =>
    developer.photoUrl?.includes('drive.google.com')
      ? extractGoogleDriveFileId(developer.photoUrl)
      : ''
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setForm(developer);
    setImgBroken(false);
    if (developer.photoUrl?.includes('drive.google.com')) {
      setDriveFileId(extractGoogleDriveFileId(developer.photoUrl));
      setPhotoMode('drive');
    } else {
      setDriveFileId('');
    }
  }, [developer]);

  const handleDriveIdChange = (rawValue: string) => {
    const cleanId = extractGoogleDriveFileId(rawValue);
    setDriveFileId(cleanId);
    setImgBroken(false);
    if (cleanId) {
      setForm((prev) => ({ ...prev, photoUrl: buildDriveThumbnailUrl(cleanId) }));
    }
  };

  const handleUploadPhoto = async (file: File) => {
    setUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Gagal mengunggah foto.' });
        return;
      }
      setDriveFileId('');
      setForm((prev) => ({ ...prev, photoUrl: data.url }));
      setImgBroken(false);
      setFeedback({ type: 'success', text: 'Foto berhasil diunggah. Klik Simpan untuk menerapkan.' });
    } catch {
      setFeedback({ type: 'error', text: 'Gagal terhubung ke server saat mengunggah foto.' });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/developer', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          fullName: form.fullName,
          roleTitle: form.roleTitle,
          institution: form.institution,
          email: form.email,
          phone: form.phone,
          websiteUrl: form.websiteUrl,
          bio: form.bio,
          photoUrl: form.photoUrl?.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Gagal menyimpan profil pengembang.' });
        return;
      }
      const updated = data as DeveloperProfile;
      onDeveloperUpdated(updated);
      setFeedback({ type: 'success', text: 'Profil pengembang berhasil disimpan dan diperbarui.' });
    } catch {
      setFeedback({ type: 'error', text: 'Koneksi ke server terputus saat menyimpan data.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold font-display text-slate-900">
          Profil Pengembang Web Ujian
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Atur identitas pengembang atau tim IT pengelola aplikasi yang ditampilkan pada menu Profil Pengembang di portal peserta.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Edit Profil Pengembang */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Lengkap Pengembang *
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Contoh: Ahmad Fauzi, S.Kom."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Peran / Jabatan *
              </label>
              <input
                type="text"
                required
                value={form.roleTitle}
                onChange={(e) => setForm((p) => ({ ...p, roleTitle: e.target.value }))}
                placeholder="Web Developer & Proktor Utama"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Instansi / Tim Pengembang
            </label>
            <input
              type="text"
              value={form.institution}
              onChange={(e) => setForm((p) => ({ ...p, institution: e.target.value }))}
              placeholder="Contoh: Tim IT Madrasah / Nama Studio"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Kontak
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="developer@sekolah.sch.id"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                No. Telepon / WhatsApp
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="0812-xxxx-xxxx"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              URL Situs Web / Portofolio (opsional)
            </label>
            <input
              type="url"
              value={form.websiteUrl}
              onChange={(e) => setForm((p) => ({ ...p, websiteUrl: e.target.value }))}
              placeholder="https://contoh.id"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {/* Foto Profil: ID Google Drive, URL Langsung, atau Unggah Berkas */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Foto Profil Pengembang
              </label>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPhotoMode('drive')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      photoMode === 'drive'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>ID Google Drive</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoMode('url')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      photoMode === 'url'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>URL Gambar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoMode('upload')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      photoMode === 'upload'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Berkas</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDriveFileId('');
                    setImgBroken(false);
                    setForm((p) => ({ ...p, photoUrl: '/favicon.jpg' }));
                  }}
                  title="Kembalikan ke foto bawaan (/favicon.jpg)"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Default</span>
                </button>
              </div>
            </div>

            {photoMode === 'drive' && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={driveFileId}
                  onChange={(e) => handleDriveIdChange(e.target.value)}
                  placeholder="Tempel ID file Google Drive (contoh: 1RIlImEg_H1-AOidyrGYb_FuJLapWbtGl)"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Masukkan ID file Google Drive (atau tempel tautan berbagi Drive, ID akan diambil otomatis) untuk menghasilkan URL:{' '}
                  <span className="font-mono text-emerald-700 break-all">
                    https://drive.google.com/thumbnail?id={driveFileId || 'ID_GAMBAR'}
                  </span>
                </p>
              </div>
            )}

            {photoMode === 'url' && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={form.photoUrl || ''}
                  onChange={(e) => {
                    setImgBroken(false);
                    setForm((p) => ({ ...p, photoUrl: e.target.value }));
                  }}
                  placeholder="https://drive.google.com/thumbnail?id=... atau /favicon.jpg"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <p className="text-[11px] text-slate-500">
                  Pastikan URL mengarah ke gambar publik dan diawali <span className="font-mono">https://</span> atau <span className="font-mono">/</span>.
                </p>
              </div>
            )}

            {photoMode === 'upload' && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  <span>{uploading ? 'Mengunggah...' : 'Pilih Berkas Gambar dari Perangkat'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadPhoto(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <span className="text-xs text-slate-500">Format PNG, JPG, atau WEBP</span>
              </div>
            )}

            {form.photoUrl && (
              <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <span className="truncate">
                  <strong className="text-slate-800">URL Aktif:</strong>{' '}
                  <span className="font-mono">{form.photoUrl}</span>
                </span>
                {imgBroken && (
                  <span className="text-amber-700 font-semibold shrink-0">
                    Gambar gagal dimuat (pastikan file Drive berstatus Publik)
                  </span>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Biografi Singkat / Catatan Pengembang
            </label>
            <textarea
              rows={4}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              placeholder="Tuliskan deskripsi singkat mengenai pengembang atau visi pengembangan sistem ujian ini..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Menyimpan...' : 'Simpan Profil Pengembang'}</span>
            </button>
          </div>
        </form>

        {/* Pratinjau Kartu Pengembang */}
        <aside className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900 font-display">
              Pratinjau Tampilan Publik
            </h3>
            <span className="text-xs text-slate-500">Portal Peserta</span>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
              {form.photoUrl && !imgBroken ? (
                <img
                  src={form.photoUrl}
                  alt={form.fullName}
                  referrerPolicy="no-referrer"
                  onError={() => setImgBroken(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserRound className="w-8 h-8 text-emerald-700" />
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                <Code2 className="w-3 h-3" />
                <span className="truncate">{form.roleTitle || 'Peran Pengembang'}</span>
              </div>
              <p className="font-bold font-display text-base text-slate-900 truncate">
                {form.fullName || 'Nama Pengembang'}
              </p>
              {form.institution && (
                <p className="text-xs text-slate-600 flex items-center gap-1.5 truncate">
                  <Building2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="truncate">{form.institution}</span>
                </p>
              )}
            </div>
          </div>

          {form.bio && (
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">
              {form.bio}
            </p>
          )}

          <div className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{form.email || 'Email belum diatur'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{form.phone || 'Nomor telepon belum diatur'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">{form.websiteUrl || 'Situs web belum diatur'}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
