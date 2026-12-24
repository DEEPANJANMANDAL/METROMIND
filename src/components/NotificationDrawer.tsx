import React from 'react';
import { AlertCircle, AlertTriangle, ArrowRight, CheckCheck, ShieldAlert, X } from 'lucide-react';
import { useMetro } from '../context/MetroContext';
import { useUiFeedback } from '../context/UiFeedbackContext';

export const NotificationDrawer: React.FC = () => {
  const {
    notificationOpen,
    setNotificationOpen,
    alerts,
    markAllAlertsRead,
    setActiveModule,
    setSelectedAsset,
  } = useMetro();
  const { notify } = useUiFeedback();

  if (!notificationOpen) return null;

  const handleInspectAlert = (category: string, targetId?: string) => {
    if (targetId && (category === 'congestion' || category === 'disruption')) {
      setSelectedAsset({
        type: targetId.startsWith('C-') ? 'connection' : 'station',
        id: targetId,
      });
    }
    if (category === 'predictive') setActiveModule('predictive');
    else if (category === 'disruption') setActiveModule('disruptions');
    else if (category === 'congestion') setActiveModule('passengers');
    else setActiveModule('twin');
    setNotificationOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-label="Notification Centre">
      <div
        className="fixed inset-0 bg-black/65"
        onClick={() => setNotificationOpen(false)}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md bg-[#0A1020] border-l border-slate-800 h-full flex flex-col">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Operations Notification Centre
            </h2>
            <p className="text-xs text-slate-400">
              Threshold-driven alerts from simulated network state
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNotificationOpen(false)}
            aria-label="Close notifications"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-slate-800/70 flex items-center justify-between">
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {alerts.length} active operational notices
          </span>
          <button
            type="button"
            onClick={() => {
              markAllAlertsRead();
              notify('info', 'All alerts marked read');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
          {alerts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              All network corridors and stations are operating within configured thresholds.
            </div>
          ) : (
            alerts.map((alert) => {
              const Icon =
                alert.severity === 'critical'
                  ? ShieldAlert
                  : alert.severity === 'warning'
                    ? AlertTriangle
                    : AlertCircle;
              const tone =
                alert.severity === 'critical'
                  ? 'text-rose-400'
                  : alert.severity === 'warning'
                    ? 'text-amber-400'
                    : 'text-sky-400';

              return (
                <div
                  key={alert.id}
                  className={`p-4 space-y-2 transition-colors ${
                    alert.read ? 'opacity-70' : 'bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={`flex items-center gap-2 text-xs font-medium ${tone}`}>
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="capitalize">{alert.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {alert.timestampLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-sm font-medium text-slate-100">{alert.title}</div>
                  <div className="text-xs text-slate-400 leading-relaxed">{alert.detail}</div>
                  <button
                    type="button"
                    onClick={() => handleInspectAlert(alert.category, alert.targetId)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    <span>Inspect in console</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
