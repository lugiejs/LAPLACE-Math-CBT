import React, { useEffect, useState } from 'react';
import { Shield, KeyRound, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import type { InstitutionInfo } from '../../types/cbt';
import { ThemeToggleButton } from '../../components/cbt/ThemeToggleButton';

interface AdminLoginPageProps {
  institution: InstitutionInfo;
  onAuthenticated: (token: string) => void;
  onBackToStudent: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  institution,
  onAuthenticated,
  onBackToStudent,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [hasPinConfigured, setHasPinConfigured] = useState(true);
  const [usesEnvPin, setUsesEnvPin] = useState(false);

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((data: { hasPinConfigured: boolean; usesEnvPin: boolean }) => {
        if (!active) return;
        setHasPinConfigured(data.hasPinConfigured);
        setUsesEnvPin(data.usesEnvPin);
      })
      .catch(() => {
        if (!active) return;
        setError('Gagal memeriksa status konfigurasi Admin.');
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!pin.trim()) {
      setError('Masukkan PIN atau kata sandi Proktor/Admin.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'PIN Admin tidak sesuai.');
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimFirstPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pin.trim().length < 4) {
      setError('PIN minimal terdiri dari 4 karakter.');
      return;
    }
    if (pin.trim() !== confirmPin.trim()) {
      setError('Konfirmasi PIN tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal mengaktivasi PIN Admin.');
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <span className="font-display font-bold text-base text-slate-900 truncate">
          {institution.schoolName}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <ThemeToggleButton compact />
          <button
            type="button"
            onClick={onBackToStudent}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Kembali ke Portal Peserta</span>
            <span className="sm:hidden">Portal</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-4">
            <Shield className="w-6 h-6" />
          </div>

          {loadingStatus ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Memeriksa konfigurasi akses Proktor...
            </div>
          ) : !hasPinConfigured ? (
            <>
              <h1 className="text-xl font-bold text-slate-900 font-display">
                Aktivasi PIN Proktor Pertama Kali
              </h1>
              <p className="text-sm text-slate-600 mt-1 mb-5 leading-relaxed">
                Belum ada PIN Admin yang dikonfigurasi. Buat PIN atau kata sandi Proktor untuk mengamankan panel manajemen ujian.
              </p>

              <form onSubmit={handleClaimFirstPin} className="space-y-4">
                <div>
                  <label htmlFor="claimPin" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Buat PIN / Password Admin
                  </label>
                  <input
                    id="claimPin"
                    type="password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Minimal 4 karakter"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label htmlFor="confirmClaimPin" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Konfirmasi PIN / Password
                  </label>
                  <input
                    id="confirmClaimPin"
                    type="password"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="Ulangi PIN yang sama"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Menyimpan...' : 'Simpan PIN & Masuk Panel Admin'}</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="text-xl font-bold text-slate-900 font-display">
                Masuk Panel Proktor / Admin
              </h1>
              <p className="text-sm text-slate-600 mt-1 mb-5">
                {usesEnvPin
                  ? 'Gunakan PIN Admin yang dikonfigurasi pada pengaturan server.'
                  : 'Masukkan PIN atau kata sandi Proktor untuk mengelola ujian dan bank soal.'}
              </p>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="adminPin" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    PIN / Kata Sandi Proktor
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      id="adminPin"
                      type="password"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Masukkan PIN Proktor"
                      className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  {submitting ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
