// components/ui/Toast.tsx
'use client';

import { useEffect } from 'react';

interface Props {
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  onClose: () => void;
  duration?: number;
}

const STYLES: Record<string, string> = {
  success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  error:   'bg-red-50 border-red-200 text-red-800',
  warning: 'bg-amber-50 border-amber-200 text-amber-800',
  info:    'bg-blue-50 border-blue-200 text-blue-800',
};

const ICONS: Record<string, string> = {
  success: '✓', error: '✕', warning: '⚠', info: 'ℹ',
};

export default function Toast({ message, type, onClose, duration = 4000 }: Props) {
  useEffect(() => {
    const t = setTimeout(onClose, duration);
    return () => clearTimeout(t);
  }, [onClose, duration]);

  return (
    <div className={`flex items-start gap-3 rounded-lg border px-4 py-3 shadow-md text-sm font-medium ${STYLES[type]}`}>
      <span className="text-base leading-none mt-0.5">{ICONS[type]}</span>
      <span className="flex-1">{message}</span>
      <button onClick={onClose} className="opacity-50 hover:opacity-100 ml-2">✕</button>
    </div>
  );
}
