import React, { useEffect, useState } from 'react';
import { Cloud, LogIn, LogOut, Save, X } from 'lucide-react';
import { useMetro } from '../context/MetroContext';
import { useUiFeedback } from '../context/UiFeedbackContext';

export const SettingsModal: React.FC = () => {
  const {
    settingsModalOpen,
    setSettingsModalOpen,
    settings,
    updateSettings,
    user,
    authBusy,
    signInWithGoogle,
    signOut,
    persistenceNotice,
  } = useMetro();
  const { notify } = useUiFeedback();

  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
    setSavedMsg(null);
  }, [settings, settingsModalOpen]);

  if (!settingsModalOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await updateSettings(draft);
      const msg = user
        ? 'Preferences saved to cloud & local session.'
        : 'Preferences saved locally.';
      setSavedMsg(msg);
      notify('success', 'Settings updated', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-label="Operator Profile and Settings"
    >
      <div
        className="fixed inset-0 bg-black/70"
        onClick={() => setSettingsModalOpen(false)}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg bg-[#0F1729] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Operator Profile & Console Settings
            </h2>
            <p className="text-xs text-slate-400">
              Manage thresholds, display units, and cloud scenario sync
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(false)}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {/* Cloud Sync / Google Auth Panel */}
          <div className="p-4 rounded-lg bg-[#080E1C] border border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Cloud className={`w-5 h-5 shrink-0 ${user ? 'text-emerald-400' : 'text-slate-400'}`} />
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-100 truncate">
                  {user ? user.displayName || user.email : 'Cloud Scenario Persistence'}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {user
                    ? `${user.email} · Synced with Firestore`
                    : 'Sign in with Google to sync scenarios & reports across devices'}
                </div>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={signOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={signInWithGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>

          {persistenceNotice && (
            <div className="text-xs text-sky-300 bg-sky-950/40 border border-sky-800/50 rounded-lg px-3 py-2">
              {persistenceNotice}
            </div>
          )}

          {/* Preferences Form */}
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="op-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Operator Name
                </label>
                <input
                  id="op-name"
                  type="text"
                  required
                  maxLength={80}
                  value={draft.operatorName}
                  onChange={(e) => setDraft({ ...draft, operatorName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="op-role" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Role Title
                </label>
                <input
                  id="op-role"
                  type="text"
                  required
                  maxLength={80}
                  value={draft.roleTitle}
                  onChange={(e) => setDraft({ ...draft, roleTitle: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="op-occ" className="block text-xs font-medium text-slate-300 mb-1.5">
                Control Center Designation
              </label>
              <input
                id="op-occ"
                type="text"
                required
                maxLength={100}
                value={draft.controlCenter}
                onChange={(e) => setDraft({ ...draft, controlCenter: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="speed-unit" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Speed Units
                </label>
                <select
                  id="speed-unit"
                  value={draft.speedUnit}
                  onChange={(e) =>
                    setDraft({ ...draft, speedUnit: e.target.value as 'km/h' | 'mph' })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="km/h">km/h (Metric)</option>
                  <option value="mph">mph (Imperial)</option>
                </select>
              </div>
              <div>
                <label htmlFor="time-fmt" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Clock Format
                </label>
                <select
                  id="time-fmt"
                  value={draft.timeFormat}
                  onChange={(e) =>
                    setDraft({ ...draft, timeFormat: e.target.value as '24h' | '12h' })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="24h">24-Hour (Railway)</option>
                  <option value="12h">12-Hour (AM/PM)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="crowd-thresh" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Crowding Alert Threshold ({draft.crowdingThresholdPct}%)
                </label>
                <input
                  id="crowd-thresh"
                  type="range"
                  min={50}
                  max={95}
                  value={draft.crowdingThresholdPct}
                  onChange={(e) =>
                    setDraft({ ...draft, crowdingThresholdPct: Number(e.target.value) })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="risk-thresh" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Failure Risk Threshold ({draft.riskAlertThresholdPct}%)
                </label>
                <input
                  id="risk-thresh"
                  type="range"
                  min={30}
                  max={90}
                  value={draft.riskAlertThresholdPct}
                  onChange={(e) =>
                    setDraft({ ...draft, riskAlertThresholdPct: Number(e.target.value) })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>
            </div>

            {savedMsg && (
              <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800/50 rounded-lg px-3 py-2">
                {savedMsg}
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
