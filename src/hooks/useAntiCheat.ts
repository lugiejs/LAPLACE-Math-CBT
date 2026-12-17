import { useCallback, useEffect, useRef, useState } from 'react';

interface AntiCheatState {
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
  requestEnterFullscreen: () => Promise<void>;
  dismissWarning: () => void;
}

interface UseAntiCheatOptions {
  enabled: boolean;
  initialViolations: number;
  sessionToken: string;
  onForceLocked: (result: unknown) => void;
}

export function useAntiCheat({
  enabled,
  initialViolations,
  sessionToken,
  onForceLocked,
}: UseAntiCheatOptions): AntiCheatState {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(document.fullscreenElement));
  const [fullscreenRequired, setFullscreenRequired] = useState<boolean>(false);
  const [violationsCount, setViolationsCount] = useState<number>(initialViolations);
  const [warningModal, setWarningModal] = useState<AntiCheatState['warningModal']>(null);
  const [shortcutBlockedNotice, setShortcutBlockedNotice] = useState<string | null>(null);

  const leaveStartedAtRef = useRef<number | null>(null);
  const leaveReasonRef = useRef<string>('Meninggalkan halaman ujian');
  const violationReportedForCurrentLeaveRef = useRef<boolean>(false);
  const reportingRef = useRef<boolean>(false);

  const reportViolation = useCallback(
    async (reason: string, durationSeconds: number) => {
      if (!enabled || !sessionToken || reportingRef.current) return;
      reportingRef.current = true;
      try {
        const res = await fetch('/api/student/violation', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ reason, durationSeconds }),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            locked: boolean;
            violationsCount: number;
            result?: unknown;
          };
          setViolationsCount(data.violationsCount);
          if (data.locked && data.result) {
            onForceLocked(data.result);
            return;
          }
          setWarningModal({
            open: true,
            count: data.violationsCount,
            reason,
            durationSeconds,
          });
        }
      } catch {
        // Jika offline, tetap naikkan peringatan lokal
        setViolationsCount((prev) => {
          const next = prev + 1;
          setWarningModal({
            open: true,
            count: next,
            reason,
            durationSeconds,
          });
          return next;
        });
      } finally {
        reportingRef.current = false;
      }
    },
    [enabled, sessionToken, onForceLocked]
  );

  const requestEnterFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
        setFullscreenRequired(true);
      }
    } catch {
      // Jika iframe/browser menolak Fullscreen API, tidak memblokir permanen namun tetap mengaktifkan proteksi tab/fokus
      setFullscreenRequired(false);
    }
  }, []);

  // Coba masuk fullscreen saat ujian dimulai
  useEffect(() => {
    if (!enabled) return;
    if (document.fullscreenElement) {
      setIsFullscreen(true);
      setFullscreenRequired(true);
    } else if (document.fullscreenEnabled) {
      requestEnterFullscreen();
    }
  }, [enabled, requestEnterFullscreen]);

  // Pantau perubahan status fullscreen
  useEffect(() => {
    if (!enabled) return;
    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        setFullscreenRequired(true);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [enabled]);

  // Deteksi perpindahan tab, blur jendela, dan mouseleave >= 5 detik
  useEffect(() => {
    if (!enabled) return;

    const startLeaveTimer = (reason: string) => {
      if (leaveStartedAtRef.current === null) {
        leaveStartedAtRef.current = Date.now();
        leaveReasonRef.current = reason;
        violationReportedForCurrentLeaveRef.current = false;
      }
    };

    const endLeaveTimer = () => {
      if (leaveStartedAtRef.current !== null) {
        const elapsedSec = Math.round((Date.now() - leaveStartedAtRef.current) / 1000);
        const reason = leaveReasonRef.current;
        const alreadyReported = violationReportedForCurrentLeaveRef.current;
        leaveStartedAtRef.current = null;
        violationReportedForCurrentLeaveRef.current = false;
        if (!alreadyReported && elapsedSec >= 5) {
          reportViolation(reason, elapsedSec);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        startLeaveTimer('Berpindah tab atau meminimalkan browser');
      } else {
        endLeaveTimer();
      }
    };

    const handleBlur = () => {
      startLeaveTimer('Jendela ujian kehilangan fokus (berpindah aplikasi/jendela)');
    };

    const handleFocus = () => {
      endLeaveTimer();
    };

    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 || e.clientX <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
        startLeaveTimer('Kursor keluar dari area halaman ujian');
      }
    };

    const handleMouseEnter = () => {
      if (!document.hidden && document.hasFocus()) {
        endLeaveTimer();
      }
    };

    const checkInterval = window.setInterval(() => {
      if (leaveStartedAtRef.current !== null && !violationReportedForCurrentLeaveRef.current) {
        const elapsedSec = Math.floor((Date.now() - leaveStartedAtRef.current) / 1000);
        if (elapsedSec >= 5) {
          violationReportedForCurrentLeaveRef.current = true;
          reportViolation(leaveReasonRef.current, elapsedSec);
        }
      }
    }, 1000);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      window.clearInterval(checkInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseenter', handleMouseEnter);
    };
  }, [enabled, reportViolation]);

  // Blokir klik kanan, copy-paste, dan pintasan inspeksi browser
  useEffect(() => {
    if (!enabled) return;

    const showBlockedToast = (msg: string) => {
      setShortcutBlockedNotice(msg);
      window.setTimeout(() => {
        setShortcutBlockedNotice((curr) => (curr === msg ? null : curr));
      }, 2800);
    };

    const blockContext = (e: MouseEvent) => {
      e.preventDefault();
      showBlockedToast('Klik kanan dinonaktifkan selama ujian berlangsung.');
    };

    const blockClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      showBlockedToast('Fitur salin dan tempel dinonaktifkan selama ujian.');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        (ctrlOrMeta && ['c', 'v', 'x', 'u', 's', 'p', 'a'].includes(key)) ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 'k'].includes(key))
      ) {
        e.preventDefault();
        e.stopPropagation();
        showBlockedToast('Pintasan keyboard ini diblokir oleh sistem keamanan ujian.');
      }
    };

    document.addEventListener('contextmenu', blockContext);
    document.addEventListener('copy', blockClipboard);
    document.addEventListener('cut', blockClipboard);
    document.addEventListener('paste', blockClipboard);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('contextmenu', blockContext);
      document.removeEventListener('copy', blockClipboard);
      document.removeEventListener('cut', blockClipboard);
      document.removeEventListener('paste', blockClipboard);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [enabled]);

  return {
    isFullscreen,
    fullscreenRequired,
    violationsCount,
    warningModal,
    shortcutBlockedNotice,
    requestEnterFullscreen,
    dismissWarning: () => setWarningModal(null),
  };
}
