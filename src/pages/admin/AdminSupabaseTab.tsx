import React, { useEffect, useState } from 'react';
import {
  Database,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Save,
  PlugZap,
  UploadCloud,
  KeyRound,
  BookOpen,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  HardDrive,
} from 'lucide-react';

const GRANT_FIX_SQL = `GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;`;

interface AdminSupabaseTabProps {
  adminToken: string;
  onOpenSqlBlueprint: () => void;
}

interface KeyDiagnosticInfo {
  status: 'ok' | 'warn' | 'missing';
  label: string;
  warning: string | null;
}

interface SupabaseStatusResponse {
  activeMode: 'supabase' | 'sqlite';
  projectUrl: string;
  storageBucket: string;
  syncEnabled: boolean;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  envConfigured: {
    hasEnvUrl: boolean;
    hasEnvAnonKey: boolean;
    hasEnvServiceRoleKey: boolean;
  };
  keyDiagnostics?: {
    anon: KeyDiagnosticInfo;
    serviceRole: KeyDiagnosticInfo;
  };
}

interface TestConnectionResult {
  connected: boolean;
  tablesReady: boolean;
  bucketReady: boolean;
  httpStatus: number;
  restDetail: string;
  bucketDetail: string;
}

export const AdminSupabaseTab: React.FC<AdminSupabaseTabProps> = ({
  adminToken,
  onOpenSqlBlueprint,
}) => {
  const [loading, setLoading] = useState(true);
  const [activeMode, setActiveMode] = useState<'supabase' | 'sqlite'>('sqlite');
  const [projectUrl, setProjectUrl] = useState('');
  const [storageBucket, setStorageBucket] = useState('cbt-assets');
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastSyncStatus, setLastSyncStatus] = useState<string | null>(null);
  const [envConfigured, setEnvConfigured] = useState({
    hasEnvUrl: false,
    hasEnvAnonKey: false,
    hasEnvServiceRoleKey: false,
  });
  const [keyDiagnostics, setKeyDiagnostics] = useState<{
    anon: KeyDiagnosticInfo;
    serviceRole: KeyDiagnosticInfo;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [copiedGrant, setCopiedGrant] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/supabase/status', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as SupabaseStatusResponse;
        setActiveMode(data.activeMode || 'sqlite');
        setProjectUrl(data.projectUrl || '');
        setStorageBucket(data.storageBucket || 'cbt-assets');
        setSyncEnabled(data.syncEnabled);
        setLastSyncAt(data.lastSyncAt);
        setLastSyncStatus(data.lastSyncStatus);
        setEnvConfigured(data.envConfigured);
        setKeyDiagnostics(data.keyDiagnostics || null);
      } else {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setNotice({ type: 'err', text: errData.error || 'Gagal memuat status integrasi database.' });
      }
    } catch {
      setNotice({
        type: 'err',
        text: 'Gagal terhubung ke server saat memuat status integrasi database. Coba muat ulang.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, [adminToken]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/supabase/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ projectUrl, storageBucket, syncEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menyimpan konfigurasi database.' });
        return;
      }
      setProjectUrl(data.projectUrl || '');
      setNotice({ type: 'ok', text: 'Konfigurasi proyek Supabase berhasil disimpan.' });
      loadStatus();
    } catch {
      setNotice({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setNotice(null);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/supabase/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Pengujian koneksi gagal.' });
        return;
      }
      setTestResult(data as TestConnectionResult);
    } catch {
      setNotice({ type: 'err', text: 'Terjadi kesalahan jaringan saat menguji koneksi.' });
    } finally {
      setTesting(false);
    }
  };

  const handleCopyLocalToCloud = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/supabase/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Penyalinan data lokal ke Supabase gagal.' });
        loadStatus();
        return;
      }
      setNotice({ type: 'ok', text: `Berhasil: ${data.summary}` });
      loadStatus();
    } catch {
      setNotice({ type: 'err', text: 'Gagal terhubung ke server saat menyalin data ke Supabase.' });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Integrasi Database Utama (Supabase Langsung)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Aplikasi terhubung langsung ke PostgreSQL &amp; Storage Supabase secara real-time tanpa perlu sinkronisasi dua arah.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSqlBlueprint}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-emerald-700" />
          <span>Buka Skema SQL Supabase</span>
        </button>
      </div>

      {/* Banner Status Mode Database Aktif */}
      {activeMode === 'supabase' ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-emerald-950 font-display">
              Database Utama Aktif: Supabase PostgreSQL (Langsung / Real-Time)
            </p>
            <p className="text-xs text-emerald-900 leading-relaxed">
              Seluruh perubahan jadwal ujian, bank soal, data peserta, sesi pengerjaan siswa, nilai ujian, serta unggahan gambar kini disimpan langsung ke Supabase cloud. Data tetap aman dan permanen meskipun aplikasi di-deploy ulang atau server dimulai ulang.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 sm:p-5 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-amber-950 font-display">
              Mode Lokal Sementara (SQLite Fallback)
            </p>
            <p className="text-xs text-amber-900 leading-relaxed">
              Variabel <code className="font-mono bg-amber-100 px-1 rounded">SUPABASE_URL</code> dan{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">SUPABASE_SERVICE_ROLE_KEY</code> belum aktif atau valid di Secrets server. Data sementara disimpan di database lokal container. Pasang kedua kunci di Secrets dan jalankan skrip SQL Supabase agar mode langsung permanen aktif otomatis.
            </p>
          </div>
        </div>
      )}

      {/* Bagian 1: Pengaturan Koneksi API & Status Secrets Server */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveConfig}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 font-display flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-700" />
              <span>Pengaturan Proyek Supabase</span>
            </h2>
            <button
              type="button"
              onClick={loadStatus}
              className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div>
            <label htmlFor="supabaseUrl" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Supabase Project URL
            </label>
            <input
              id="supabaseUrl"
              type="url"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="https://kodeproyekanda.supabase.co"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Sebaiknya dipasang juga sebagai <code className="font-mono">SUPABASE_URL</code> di Secrets agar selalu terbaca saat deploy ulang.
            </p>
          </div>

          <div>
            <label htmlFor="supabaseBucket" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Storage Bucket Gambar Soal
            </label>
            <input
              id="supabaseBucket"
              type="text"
              value={storageBucket}
              onChange={(e) => setStorageBucket(e.target.value)}
              required
              placeholder="cbt-assets"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Gambar soal dan profil yang diunggah admin otomatis tersimpan ke bucket Supabase Storage ini jika mode langsung aktif.
            </p>
          </div>

          {notice && (
            <div className="space-y-2">
              <div
                className={`rounded-lg p-3 text-xs border flex items-start gap-2 ${
                  notice.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {notice.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{notice.text}</span>
              </div>

              {notice.type === 'err' &&
                /(permission denied|403|GRANT)/i.test(notice.text) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2 text-xs text-amber-950">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold">
                        Solusi Cepat: Jalankan SQL Hak Akses di Supabase SQL Editor
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(GRANT_FIX_SQL);
                            setCopiedGrant(true);
                            window.setTimeout(() => setCopiedGrant(false), 2000);
                          } catch {
                            // Ignore clipboard fallback
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                      >
                        {copiedGrant ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedGrant ? 'Tersalin!' : 'Salin SQL'}</span>
                      </button>
                    </div>
                    <pre className="bg-slate-950 text-slate-100 rounded-lg p-2.5 text-[11px] font-mono overflow-x-auto">
                      {GRANT_FIX_SQL}
                    </pre>
                  </div>
                )}
            </div>
          )}

          {testResult && (
            <div
              className={`border rounded-xl p-4 space-y-2 text-xs ${
                testResult.connected
                  ? 'border-slate-200 bg-slate-50'
                  : 'border-red-200 bg-red-50'
              }`}
            >
              <p className={`font-bold ${testResult.connected ? 'text-slate-900' : 'text-red-900'}`}>
                Hasil Uji Koneksi (HTTP {testResult.httpStatus})
              </p>
              <div className="flex items-start gap-2 text-slate-700">
                {testResult.tablesReady ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      testResult.connected ? 'text-amber-600' : 'text-red-600'
                    }`}
                  />
                )}
                <span className={testResult.connected ? 'text-slate-700' : 'text-red-900 font-medium'}>
                  {testResult.restDetail}
                </span>
              </div>
              <div className="flex items-start gap-2 text-slate-700">
                {testResult.bucketReady ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      testResult.connected ? 'text-amber-600' : 'text-red-600'
                    }`}
                  />
                )}
                <span>{testResult.bucketDetail}</span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>

            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              <PlugZap className="w-3.5 h-3.5 text-emerald-700" />
              <span>{testing ? 'Menguji...' : 'Uji Koneksi API'}</span>
            </button>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <p className="text-xs font-bold text-slate-800">
              Salin Data Lokal ke Supabase (Opsional)
            </p>
            <button
              type="button"
              disabled={syncing}
              onClick={handleCopyLocalToCloud}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 shrink-0" />
              <span>{syncing ? 'Menyalin Data...' : 'Salin Data Lokal ke Supabase'}</span>
            </button>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Hanya dipakai sekali bila Anda ingin menyalin data awal dari database lokal ke Supabase. Proses ini bersifat <strong>upsert aman</strong> dan <strong>tidak pernah menghapus</strong> data ujian yang sudah tersimpan di cloud Supabase.
            </p>
          </div>
        </form>

        {/* Status Variabel Secrets Server */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 font-display border-b border-slate-100 pb-3 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-600" />
            <span>Status Kunci Rahasia di Server</span>
          </h2>

          <p className="text-xs text-slate-600 leading-relaxed">
            Kunci API privat seperti <code className="font-mono text-slate-900">SUPABASE_SERVICE_ROLE_KEY</code> hanya dibaca di server melalui <strong>Secrets / Environment Variables</strong> agar koneksi langsung ke PostgreSQL aman.
          </p>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="font-mono font-semibold text-slate-800">SUPABASE_URL</span>
              <span className={envConfigured.hasEnvUrl || projectUrl ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {envConfigured.hasEnvUrl ? 'Tersedia (Env)' : projectUrl ? 'Tersimpan (DB)' : 'Belum Diatur'}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-slate-800">SUPABASE_ANON_KEY</span>
                <span
                  className={
                    keyDiagnostics?.anon.status === 'warn'
                      ? 'text-red-700 font-semibold'
                      : envConfigured.hasEnvAnonKey
                        ? 'text-emerald-700 font-semibold'
                        : 'text-amber-700 font-semibold'
                  }
                >
                  {keyDiagnostics?.anon.label || (envConfigured.hasEnvAnonKey ? 'Terpasang di Server' : 'Belum Diatur')}
                </span>
              </div>
              {keyDiagnostics?.anon.warning && (
                <p className="text-[11px] text-red-700 leading-snug">{keyDiagnostics.anon.warning}</p>
              )}
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-slate-800">SUPABASE_SERVICE_ROLE_KEY</span>
                <span
                  className={
                    keyDiagnostics?.serviceRole.status === 'warn'
                      ? 'text-red-700 font-semibold'
                      : envConfigured.hasEnvServiceRoleKey
                        ? 'text-emerald-700 font-semibold'
                        : 'text-amber-700 font-semibold'
                  }
                >
                  {keyDiagnostics?.serviceRole.label ||
                    (envConfigured.hasEnvServiceRoleKey ? 'Terpasang di Server' : 'Belum Diatur')}
                </span>
              </div>
              {keyDiagnostics?.serviceRole.warning && (
                <p className="text-[11px] text-red-700 leading-snug">{keyDiagnostics.serviceRole.warning}</p>
              )}
            </div>
          </div>

          {lastSyncAt && (
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800">Riwayat Penyalinan Data Terakhir</p>
              <p className="font-mono text-[11px] text-slate-500">
                {new Date(lastSyncAt).toLocaleString('id-ID')}
              </p>
              <p className="text-slate-700">{lastSyncStatus}</p>
            </div>
          )}
        </div>
      </div>

      {/* Bagian 2: Panduan Tahap demi Tahap Konfigurasi & Koneksi Supabase */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display">
              Panduan Konfigurasi Database Langsung Supabase (Langkah demi Langkah)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ikuti 6 tahapan berikut agar aplikasi MadrasahCBT langsung menyimpan seluruh data ke proyek PostgreSQL Supabase.
            </p>
          </div>
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <span>Buka Supabase Dashboard</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <ol className="space-y-4 text-sm text-slate-700">
          <li className="border border-slate-200 rounded-xl p-4 space-y-1.5">
            <p className="font-bold text-slate-900">
              Tahap 1 — Buat Proyek Baru di Supabase
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Masuk ke <strong>supabase.com/dashboard</strong>, klik <strong>New Project</strong>, pilih organisasi Anda, isi nama proyek (misalnya <code className="font-mono bg-slate-100 px-1 rounded">cbt-madrasah-2026</code>), buat kata sandi database yang kuat, lalu pilih region terdekat seperti <strong>Southeast Asia (Singapore)</strong> agar latensi siswa di Indonesia sangat rendah. Tunggu sekitar 1–2 menit sampai proyek aktif.
            </p>
          </li>

          <li className="border border-slate-200 rounded-xl p-4 space-y-2">
            <p className="font-bold text-slate-900">
              Tahap 2 — Jalankan Skrip SQL Skema Tabel, Index &amp; RLS
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Di sidebar kiri Dashboard Supabase, buka menu <strong>SQL Editor</strong> → klik <strong>New query</strong>. Salin seluruh skrip SQL dari menu <strong>Cetak Biru PRD &amp; SQL</strong> (tab <em>SQL Supabase</em>), tempelkan ke editor, lalu klik tombol <strong>Run</strong>. Pastikan muncul pesan sukses tanpa galat untuk pembuatan seluruh tabel, index performa, view, dan bucket Storage.
            </p>
            <button
              type="button"
              onClick={onOpenSqlBlueprint}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Lihat &amp; Salin Skrip SQL Supabase sekarang →
            </button>
          </li>

          <li className="border border-slate-200 rounded-xl p-4 space-y-1.5">
            <p className="font-bold text-slate-900">
              Tahap 3 — Verifikasi Storage Bucket Gambar (<code className="font-mono text-xs">cbt-assets</code>)
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Skrip SQL pada Tahap 2 otomatis membuat bucket publik bernama <code className="font-mono bg-slate-100 px-1 rounded">cbt-assets</code>. Buka menu <strong>Storage</strong> di Dashboard Supabase untuk memastikan bucket tersebut telah terdaftar dan berstatus <strong>Public</strong> agar gambar stimulus soal selalu permanen meski aplikasi di-deploy ulang.
            </p>
          </li>

          <li className="border border-slate-200 rounded-xl p-4 space-y-1.5">
            <p className="font-bold text-slate-900">
              Tahap 4 — Salin Project URL dan Kunci API
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Buka menu <strong>Project Settings</strong> (ikon roda gigi di kiri bawah) → pilih <strong>API</strong> atau <strong>API Keys</strong>. Catat nilai berikut (mendukung format baru <code className="font-mono bg-slate-100 px-1 rounded">sb_publishable_ / sb_secret_</code> maupun format legacy JWT <code className="font-mono bg-slate-100 px-1 rounded">eyJ...</code>):
            </p>
            <ul className="list-disc pl-5 text-xs sm:text-sm text-slate-600 space-y-1">
              <li><strong>Project URL</strong> (<code className="font-mono bg-slate-100 px-1 rounded">https://xxxxxxxx.supabase.co</code>) → masukkan ke <code className="font-mono bg-slate-100 px-1 rounded">SUPABASE_URL</code></li>
              <li><strong>Publishable / anon key</strong> → masukkan ke <code className="font-mono bg-slate-100 px-1 rounded">SUPABASE_ANON_KEY</code></li>
              <li><strong>Secret / service_role key</strong> → masukkan ke <code className="font-mono bg-slate-100 px-1 rounded">SUPABASE_SERVICE_ROLE_KEY</code></li>
            </ul>
          </li>

          <li className="border border-slate-200 rounded-xl p-4 space-y-2">
            <p className="font-bold text-slate-900">
              Tahap 5 — Pasang Variabel Lingkungan (Secrets) di Server
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Tambahkan variabel berikut pada panel <strong>Secrets / Environment Variables</strong> (isi nilainya langsung <strong>tanpa tanda kutip</strong>):
            </p>
            <pre className="bg-slate-950 text-slate-100 rounded-lg p-3 text-xs font-mono overflow-x-auto">
{`SUPABASE_URL=https://kodeproyekanda.supabase.co
SUPABASE_ANON_KEY=sb_publishable_... (atau eyJhbGciOi...)
SUPABASE_SERVICE_ROLE_KEY=sb_secret_... (atau eyJhbGciOi...)`}
            </pre>
            <p className="text-xs text-slate-500">
              Setelah ketiga Secrets tersimpan, sistem otomatis beralih ke <strong>Mode Supabase Langsung</strong> tanpa perlu sinkronisasi manual.
            </p>
          </li>

          <li className="border border-slate-200 rounded-xl p-4 space-y-1.5">
            <p className="font-bold text-slate-900">
              Tahap 6 — Uji Koneksi &amp; Mulai Kelola Ujian Secara Langsung
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Tekan tombol <strong>Uji Koneksi API</strong> di atas. Jika seluruh indikator hijau dan banner berstatus <strong>Database Utama Aktif: Supabase PostgreSQL</strong>, seluruh perubahan data ujian, soal, peserta, serta pengerjaan siswa langsung tersimpan real-time di cloud Supabase dan tidak akan berubah kembali saat deploy ulang.
            </p>
          </li>
        </ol>
      </div>
    </div>
  );
};
