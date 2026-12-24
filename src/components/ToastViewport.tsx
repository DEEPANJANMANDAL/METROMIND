import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useUiFeedback } from '../context/UiFeedbackContext';

export const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useUiFeedback();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning'
              ? AlertTriangle
              : toast.tone === 'error'
                ? ShieldAlert
                : Info;
        const borderTone =
          toast.tone === 'success'
            ? 'border-emerald-500/40 bg-[#0C1824]'
            : toast.tone === 'warning'
              ? 'border-amber-500/40 bg-[#18151B]'
              : toast.tone === 'error'
                ? 'border-rose-500/40 bg-[#1B1018]'
                : 'border-blue-500/40 bg-[#0D1629]';
        const iconTone =
          toast.tone === 'success'
            ? 'text-emerald-400'
            : toast.tone === 'warning'
              ? 'text-amber-400'
              : toast.tone === 'error'
                ? 'text-rose-400'
                : 'text-blue-400';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-lg border px-3.5 py-2.5 shadow-xl flex items-start gap-2.5 transition-all ${borderTone}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconTone}`} />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-medium text-slate-100 leading-snug">{toast.title}</div>
              {toast.detail && (
                <div className="text-[11px] text-slate-400 leading-snug">{toast.detail}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 rounded text-slate-400 hover:text-slate-100 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
