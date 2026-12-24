import React, { useState } from 'react';
import { AlertTriangle, Info, ShieldAlert, X } from 'lucide-react';
import { useUiFeedback } from '../context/UiFeedbackContext';

export const ConfirmModal: React.FC = () => {
  const { confirmState, closeConfirm } = useUiFeedback();
  const [busy, setBusy] = useState(false);

  if (!confirmState) return null;

  const tone = confirmState.tone ?? 'warning';
  const Icon = tone === 'danger' ? ShieldAlert : tone === 'warning' ? AlertTriangle : Info;
  const iconTone =
    tone === 'danger'
      ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
      : tone === 'warning'
        ? 'text-amber-400 bg-amber-500/10 border-amber-500/30'
        : 'text-blue-400 bg-blue-500/10 border-blue-500/30';
  const confirmBtn =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : tone === 'warning'
        ? 'bg-amber-600 hover:bg-amber-500 text-white'
        : 'bg-indigo-600 hover:bg-indigo-500 text-white';

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await confirmState.onConfirm();
    } finally {
      setBusy(false);
      closeConfirm();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={() => !busy && closeConfirm()}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md bg-[#0F1729] border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden">
        <div className="p-5 flex items-start gap-3.5">
          <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${iconTone}`}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <h2
                id="confirm-dialog-title"
                className="font-display text-sm font-semibold text-slate-100"
              >
                {confirmState.title}
              </h2>
              <button
                type="button"
                onClick={closeConfirm}
                disabled={busy}
                aria-label="Cancel and close dialog"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{confirmState.description}</p>
          </div>
        </div>
        <div className="px-5 py-3.5 bg-[#0A1020] border-t border-slate-800/90 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={closeConfirm}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
          >
            {confirmState.cancelLabel ?? 'Cancel'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-60 ${confirmBtn}`}
          >
            {busy ? 'Processing...' : confirmState.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
