import React, { useEffect, useRef, useState } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';

interface CountdownTimerProps {
  expiresAtIso: string;
  serverTimeMs: number;
  onExpire: () => void;
}

export const CountdownTimer: React.FC<CountdownTimerProps> = ({
  expiresAtIso,
  serverTimeMs,
  onExpire,
}) => {
  const offsetRef = useRef<number>(serverTimeMs - Date.now());
  const expiredTriggeredRef = useRef<boolean>(false);

  const calcRemaining = () => {
    const serverNow = Date.now() + offsetRef.current;
    const target = Date.parse(expiresAtIso);
    return Math.max(0, Math.floor((target - serverNow) / 1000));
  };

  const [secondsLeft, setSecondsLeft] = useState<number>(calcRemaining);

  useEffect(() => {
    offsetRef.current = serverTimeMs - Date.now();
    expiredTriggeredRef.current = false;
    setSecondsLeft(calcRemaining());
  }, [expiresAtIso, serverTimeMs]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = calcRemaining();
      setSecondsLeft(next);
      if (next <= 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        onExpire();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [expiresAtIso, onExpire]);

  const hours = Math.floor(secondsLeft / 3600);
  const minutes = Math.floor((secondsLeft % 3600) / 60);
  const seconds = secondsLeft % 60;

  const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isCritical = secondsLeft < 300;

  return (
    <div
      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono tabular-nums text-sm font-semibold transition-colors ${
        isCritical
          ? 'bg-red-50 border-red-300 text-red-700'
          : 'bg-slate-100 border-slate-200 text-slate-900'
      }`}
      aria-live="polite"
      title={isCritical ? 'Sisa waktu kurang dari 5 menit' : 'Sisa waktu ujian'}
    >
      {isCritical ? (
        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
      ) : (
        <Clock className="w-4 h-4 text-slate-600 shrink-0" />
      )}
      <span>{formatted}</span>
      {isCritical && <span className="text-xs font-sans font-medium hidden sm:inline">Sisa &lt; 5 mnt</span>}
    </div>
  );
};
