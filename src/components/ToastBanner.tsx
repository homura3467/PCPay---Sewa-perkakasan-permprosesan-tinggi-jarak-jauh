import { X } from 'lucide-react';
import type { ToastMessage } from '../types.ts';

interface ToastBannerProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastBanner({ toasts, onDismiss }: ToastBannerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const toneClass =
          toast.tone === 'success'
            ? 'border-emerald-500/40 bg-[#0d1d18] text-emerald-100'
            : toast.tone === 'error'
              ? 'border-rose-500/40 bg-[#211014] text-rose-100'
              : 'border-slate-700 bg-slate-900 text-slate-100';

        return (
          <div
            key={toast.id}
            className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg ${toneClass}`}
          >
            <span className="leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="shrink-0 text-slate-400 transition-colors hover:text-white"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
