'use client';

import React, { useState, useEffect } from 'react';

interface CountdownTimerProps {
  expiresAt?: string | Date;
  initialSeconds?: number;
  onExpire?: () => void;
  className?: string;
}

export function CountdownTimer({
  expiresAt,
  initialSeconds,
  onExpire,
  className = '',
}: CountdownTimerProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (expiresAt) {
      const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
      return Math.max(0, diff);
    }
    return initialSeconds ?? 300; // default 5 minutes
  });

  useEffect(() => {
    if (expiresAt) {
      const updateSeconds = () => {
        const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
        const remaining = Math.max(0, diff);
        setSecondsLeft(remaining);
        if (remaining === 0 && onExpire) {
          onExpire();
        }
      };

      updateSeconds();
      const interval = setInterval(updateSeconds, 1000);
      return () => clearInterval(interval);
    } else {
      const interval = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            if (onExpire) onExpire();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [expiresAt, onExpire]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const isExpired = secondsLeft === 0;
  const isUrgent = secondsLeft > 0 && secondsLeft <= 60;
  const isWarning = secondsLeft > 60 && secondsLeft <= 120;

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-bold transition-colors ${
        isExpired
          ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
          : isUrgent
            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30 animate-pulse'
            : isWarning
              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
      } ${className}`}
    >
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      <span>{isExpired ? 'Hold Expired' : formatted}</span>
    </div>
  );
}
