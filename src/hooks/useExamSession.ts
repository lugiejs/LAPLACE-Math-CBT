import { useCallback, useEffect, useRef, useState } from 'react';
import type { OptionKey, StudentAnswerItem } from '../types/cbt';

export type SyncStatus = 'synced' | 'syncing' | 'offline';

interface UseExamSessionOptions {
  sessionId: string;
  sessionToken: string;
  initialAnswers: StudentAnswerItem[];
  onSessionClosed: (code: string, message: string) => void;
}

const IDB_NAME = 'madrasah_cbt_offline';
const IDB_STORE = 'answers';

function saveToIndexedDb(sessionId: string, answers: Record<string, StudentAnswerItem>): void {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(answers, sessionId);
    };
  } catch {
    // Abaikan jika IndexedDB tidak tersedia
  }
}

export function useExamSession({
  sessionId,
  sessionToken,
  initialAnswers,
  onSessionClosed,
}: UseExamSessionOptions) {
  const storageKey = `cbt_local_answers_${sessionId}`;

  const [answersMap, setAnswersMap] = useState<Record<string, StudentAnswerItem>>(() => {
    const map: Record<string, StudentAnswerItem> = {};
    for (const a of initialAnswers) {
      map[a.questionId] = a;
    }
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached) as Record<string, StudentAnswerItem>;
        return { ...map, ...parsed };
      }
    } catch {
      // Abaikan error parse
    }
    return map;
  });

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(navigator.onLine ? 'synced' : 'offline');
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(Date.now());
  const pendingRef = useRef<Record<string, StudentAnswerItem>>({});
  const timerRef = useRef<number | null>(null);

  const flushPending = useCallback(async () => {
    const entries = Object.values(pendingRef.current);
    if (entries.length === 0) return;

    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    setSyncStatus('syncing');
    const batch = [...entries];
    try {
      const res = await fetch('/api/student/answers/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ answers: batch }),
      });

      if (res.status === 409 || res.status === 401) {
        const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
        onSessionClosed(body.code || 'SESSION_CLOSED', body.error || 'Sesi ujian telah ditutup.');
        return;
      }

      if (!res.ok) {
        setSyncStatus('offline');
        return;
      }

      // Hapus item yang sudah berhasil dikirim jika belum ditimpa perubahan baru
      for (const item of batch) {
        const current = pendingRef.current[item.questionId];
        if (
          current &&
          current.selectedOption === item.selectedOption &&
          current.isDoubtful === item.isDoubtful
        ) {
          delete pendingRef.current[item.questionId];
        }
      }

      setSyncStatus('synced');
      setLastSyncedAt(Date.now());
    } catch {
      setSyncStatus('offline');
    }
  }, [sessionToken, onSessionClosed]);

  const updateAnswer = useCallback(
    (questionId: string, selectedOption: OptionKey | null, isDoubtful: boolean) => {
      const nextItem: StudentAnswerItem = { questionId, selectedOption, isDoubtful };
      pendingRef.current[questionId] = nextItem;

      setAnswersMap((prev) => {
        const updated = { ...prev, [questionId]: nextItem };
        try {
          localStorage.setItem(storageKey, JSON.stringify(updated));
        } catch {
          // Abaikan quota error
        }
        saveToIndexedDb(sessionId, updated);
        return updated;
      });

      setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        flushPending();
      }, 450);
    },
    [storageKey, sessionId, flushPending]
  );

  // Sinkronisasi otomatis saat kembali online atau tiap 12 detik jika ada antrean
  useEffect(() => {
    const handleOnline = () => {
      flushPending();
    };
    const handleOffline = () => {
      setSyncStatus('offline');
    };
    const retryInterval = window.setInterval(() => {
      if (Object.keys(pendingRef.current).length > 0 && navigator.onLine) {
        flushPending();
      }
    }, 12000);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.clearInterval(retryInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [flushPending]);

  const clearLocalBackup = useCallback(() => {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Abaikan
    }
  }, [storageKey]);

  return {
    answersMap,
    syncStatus,
    lastSyncedAt,
    updateAnswer,
    flushPending,
    clearLocalBackup,
  };
}
