import React, { useEffect, useState } from 'react';
import { RotateCcw, ShieldAlert, Clock, CheckCircle2, RefreshCw, AlertTriangle } from 'lucide-react';
import type { AdminSessionRow } from '../../types/cbt';

interface AdminResetTabProps {
  adminToken: string;
}

export const AdminResetTab: React.FC<AdminResetTabProps> = ({ adminToken }) => {
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmSession, setConfirmSession] = useState<AdminSessionRow | null>(null);
  const [resetting, setResetting] = useState(false);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/sessions', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) setSessions(await res.json());
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [adminToken]);

  const handleConfirmReset = async () => {
    if (!confirmSession) return;
    setResetting(true);
    try {
      const res = await fetch(`/api/admin/sessions/${confirmSession.id}/reset`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        setConfirmSession(null);
        loadSessions();
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Reset Sesi &amp; Log Pelanggaran Peserta
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Reset sesi peserta apabila terjadi gangguan perangkat, mati listrik, ganti komputer, atau terkunci pelanggaran tidak disengaja.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSessions}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang Sesi</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Peserta</th>
                <th className="px-4 py-3">Ujian</th>
                <th className="px-4 py-3">Status Sesi</th>
                <th className="px-4 py-3">Log Pelanggaran</th>
                <th className="px-4 py-3">IP Perangkat</th>
                <th className="px-4 py-3 text-right">Tindakan Proktor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Memuat data sesi ujian...
                  </td>
                </tr>
              ) : sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada sesi ujian yang tercatat.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.fullName}</p>
                      <p className="text-xs font-mono text-slate-500">
                        {s.examNumber} · {s.className}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{s.subjectName}</p>
                      <p className="text-xs text-slate-500">
                        Mulai: {new Date(s.startTime).toLocaleTimeString('id-ID')}
                      </p>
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
                          Terkunci Pelanggaran
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Selesai {s.finalScore !== null ? `(${s.finalScore.toFixed(1)})` : ''}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`font-mono font-semibold ${
                          s.violationsCount > 0 ? 'text-red-700' : 'text-slate-600'
                        }`}
                      >
                        {s.violationsCount} kali
                      </span>
                      {s.violationLogs.length > 0 && (
                        <p className="text-[11px] text-slate-500 mt-0.5 max-w-xs truncate">
                          Terakhir: {s.violationLogs[s.violationLogs.length - 1]?.reason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{s.ipAddress}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmSession(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Akses</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Konfirmasi Reset */}
      {confirmSession && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 font-display">
                  Konfirmasi Reset Sesi Ujian
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tindakan ini akan membuka kembali akses ujian bagi peserta.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm space-y-1 mb-5">
              <p>
                Peserta: <strong>{confirmSession.fullName}</strong> ({confirmSession.examNumber})
              </p>
              <p>
                Ujian: <strong>{confirmSession.subjectName}</strong>
              </p>
              <p className="text-xs text-slate-600 pt-1">
                Sesi sebelumnya, jawaban tercatat, dan hasil nilai pada ujian ini akan dihapus agar peserta dapat login dan memulai ulang ujian dari awal.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmSession(null)}
                className="flex-1 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                {resetting ? 'Mereset...' : 'Ya, Reset Sesi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
