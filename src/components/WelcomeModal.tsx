import React, { useEffect, useState } from 'react';
import { Activity, ArrowRight, Compass, ShieldCheck, X } from 'lucide-react';
import { useMetro } from '../context/MetroContext';

const WELCOME_STORAGE_KEY = 'metromind_welcome_seen_v1';

export const WelcomeModal: React.FC = () => {
  const { setActiveModule } = useMetro();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const seen = localStorage.getItem(WELCOME_STORAGE_KEY);
      if (!seen) {
        setOpen(true);
      }
    } catch {
      setOpen(false);
    }
  }, []);

  if (!open) return null;

  const dismiss = (openDemo: boolean) => {
    try {
      localStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
    setOpen(false);
    if (openDemo) {
      setActiveModule('demo');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-dialog-title"
    >
      <div className="w-full max-w-xl bg-[#0F1729] border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-4 border-b border-slate-800/80 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600/30 to-indigo-600/30 border border-blue-500/40 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-blue-400 uppercase tracking-wider">
                INVENTRA 2026 · PS-04
              </div>
              <h2
                id="welcome-dialog-title"
                className="font-display text-lg font-bold text-slate-50"
              >
                Welcome to MetroMind AI
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismiss(false)}
            aria-label="Close welcome dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            An interactive metro operations decision-support platform featuring a 13-station digital twin, predictive infrastructure risk triage, cascading disruption propagation, and constraint-verified Fixed-versus-Adaptive optimization.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#080E1C] border border-slate-800 rounded-xl p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Simulated Data Disclosure</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Runs offline using synthetic Meridian Urban Rail data. Does not connect to live railway sensors or real operational hardware.
              </p>
            </div>
            <div className="bg-[#080E1C] border border-slate-800 rounded-xl p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Compass className="w-3.5 h-3.5 text-blue-400" />
                <span>Human-in-the-Loop Control</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                All recommended headway, short-turn, and maintenance interventions require explicit controller approval before dispatch.
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#080E1C] border-t border-slate-800/80 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => dismiss(false)}
            className="px-4 py-2 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors"
          >
            Enter Operations Console
          </button>
          <button
            type="button"
            onClick={() => dismiss(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
          >
            <span>Open Guided Demo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
