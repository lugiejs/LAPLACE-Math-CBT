import React from 'react';
import { Maximize2, ShieldAlert, AlertTriangle } from 'lucide-react';

interface AntiCheatGuardProps {
  isFullscreen: boolean;
  fullscreenRequired: boolean;
  violationsCount: number;
  warningModal: {
    open: boolean;
    count: number;
    reason: string;
    durationSeconds: number;
  } | null;
  shortcutBlockedNotice: string | null;
  onEnterFullscreen: () => Promise<void>;
  onDismissWarning: () => void;
}

export const AntiCheatGuard: React.FC<AntiCheatGuardProps> = ({
  isFullscreen,
  fullscreenRequired,
  violationsCount,
  warningModal,
  shortcutBlockedNotice,
  onEnterFullscreen,
  onDismissWarning,
}) => {
  const showFullscreenLock = fullscreenRequired && !isFullscreen;

  return (
    <>
      {/* Pemberitahuan Pintasan Diblokir */}
      {shortcutBlockedNotice && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-2 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg border border-slate-700"
        >
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{shortcutBlockedNotice}</span>
        </div>
      )}

      {/* Overlay Wajib Fullscreen */}
      {showFullscreenLock && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 text-center shadow-xl">
            <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
              <Maximize2 className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 font-display mb-2">
              Mode Layar Penuh Wajib Aktif
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Untuk menjaga integritas ujian, lembar soal disembunyikan sementara karena Anda keluar dari mode layar penuh. Silakan kembali ke layar penuh untuk melanjutkan ujian.
            </p>
            <button
              type="button"
              onClick={onEnterFullscreen}
              className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Kembali ke Mode Layar Penuh</span>
            </button>
          </div>
        </div>
      )}

      {/* Modal Peringatan Pelanggaran */}
      {warningModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-red-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-red-900 font-display">
                  Peringatan Pelanggaran Ujian ({warningModal.count} dari 2)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tercatat oleh sistem pengawas otomatis
                </p>
              </div>
            </div>

            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-sm text-red-900 space-y-1.5 mb-5">
              <p className="font-medium">{warningModal.reason}</p>
              <p className="text-xs text-red-800">
                Durasi meninggalkan halaman ujian tercatat selama{' '}
                <strong className="font-mono tabular-nums">{warningModal.durationSeconds} detik</strong>.
              </p>
              <p className="text-xs text-red-800 pt-1">
                Sisa toleransi: <strong>{Math.max(0, 2 - violationsCount)} kali peringatan lagi</strong>. Pada pelanggaran ke-3, ujian akan dikunci dan dikirim otomatis.
              </p>
            </div>

            <button
              type="button"
              onClick={onDismissWarning}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm rounded-lg transition-colors"
            >
              Saya Mengerti dan Lanjutkan Ujian
            </button>
          </div>
        </div>
      )}
    </>
  );
};
