import React, { useMemo, useState } from 'react';
import { Download, Play, PlusCircle, Search, Trash2 } from 'lucide-react';
import { useMetro } from '../../context/MetroContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import {
  computeLinePerformanceBreakdown,
  formatMetricsCsv,
} from '../../engine/analyticsEngine';

export const ReportsScenariosView: React.FC = () => {
  const {
    scenarios,
    activeScenarioId,
    activeScenario,
    selectScenario,
    saveCurrentScenario,
    deleteCustomScenario,
    reports,
    metrics,
    lines,
    stations,
    trains,
    user,
  } = useMetro();

  const { notify, requestConfirm } = useUiFeedback();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'builtin' | 'custom'>('all');

  const filteredScenarios = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scenarios.filter((sc) => {
      if (sourceFilter === 'builtin' && !sc.isBuiltIn) return false;
      if (sourceFilter === 'custom' && sc.isBuiltIn) return false;
      if (
        q &&
        !sc.name.toLowerCase().includes(q) &&
        !sc.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scenarios, searchQuery, sourceFilter]);

  const handleCreateScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await saveCurrentScenario(name, description);
      setName('');
      setDescription('');
      const msg = user
        ? `Saved "${saved.name}" to Cloud Firestore and local library.`
        : `Saved "${saved.name}" to local scenario history.`;
      setFeedback(msg);
      notify('success', 'Scenario snapshot saved', saved.name);
    } finally {
      setSaving(false);
    }
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const lineBreakdown = computeLinePerformanceBreakdown(lines, stations, trains);
    const csv = formatMetricsCsv(activeScenario.name, metrics, stations, lineBreakdown);
    triggerDownload(`metromind-${activeScenario.presetKey}-telemetry.csv`, csv, 'text/csv');
    notify('success', 'Telemetry CSV downloaded');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      scenario: activeScenario,
      metrics,
      stations,
      reports,
    };
    triggerDownload(
      `metromind-${activeScenario.presetKey}-snapshot.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    notify('success', 'JSON snapshot downloaded');
  };

  return (
    <div className="space-y-6">
      {/* Save Current Scenario Form + Exports */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <form
          onSubmit={handleCreateScenario}
          className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Capture Current Simulation State as Scenario
            </h2>
            <p className="text-xs text-slate-400">
              Snapshots current demand multiplier, clock, active strategies, and live KPIs ({user ? 'Cloud Firestore synced' : 'Local session storage'}).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="scen-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Scenario Title
              </label>
              <input
                id="scen-name"
                type="text"
                required
                maxLength={100}
                placeholder="e.g. Rush Hour + M1-03 Mitigation"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="scen-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                Operational Notes
              </label>
              <input
                id="scen-desc"
                type="text"
                maxLength={350}
                placeholder="Optional context on active disruptions or headways"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {feedback && <div className="text-xs text-emerald-400">{feedback}</div>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Scenario Snapshot'}</span>
            </button>
          </div>
        </form>

        {/* Export Telemetry */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Export Operational Reports
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Download structured CSV station/line telemetry or full JSON simulation state for offline review.
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-100 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download Telemetry CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-100 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download Full JSON Snapshot</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scenario Library */}
      <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Scenario Library & Simulation History
            </h2>
            <p className="text-[11px] text-slate-400">
              {filteredScenarios.length} of {scenarios.length} scenarios shown
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-[#080E1C] border border-slate-800 rounded-lg p-1 gap-1 text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'builtin', label: 'Presets' },
                  { id: 'custom', label: 'Saved' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    sourceFilter === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <label htmlFor="scenario-search" className="sr-only">
                Search scenarios
              </label>
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="scenario-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scenarios..."
                className="h-8 pl-8 pr-3 w-44 rounded-lg bg-[#080E1C] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {filteredScenarios.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="text-sm font-medium text-slate-200">No scenarios match your filters</div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSourceFilter('all');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
            >
              Reset Search & Filter
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {filteredScenarios.map((sc) => {
              const isActive = sc.id === activeScenarioId;
              return (
                <div
                  key={sc.id}
                  className={`p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                    isActive ? 'bg-indigo-950/20' : 'hover:bg-slate-800/25'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-medium text-slate-100 text-sm">{sc.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sc.isBuiltIn ? 'Preset Scenario' : 'Saved Snapshot'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{sc.demandMultiplier.toFixed(2)}x demand</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
                      {sc.description}
                    </p>
                    {sc.lastMetrics && (
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        Wait {sc.lastMetrics.avgWaitTimeMin.toFixed(2)}m · Load{' '}
                        {sc.lastMetrics.networkLoadPct.toFixed(1)}% · OTP{' '}
                        {sc.lastMetrics.onTimePerformancePct.toFixed(1)}%
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        selectScenario(sc.id);
                        notify('info', `Loaded scenario "${sc.name}"`);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isActive ? 'Active' : 'Load Scenario'}</span>
                    </button>
                    {!sc.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => {
                          requestConfirm({
                            title: `Delete "${sc.name}"?`,
                            description:
                              'This removes the saved scenario snapshot from your local library (and cloud storage if signed in). This cannot be undone.',
                            confirmLabel: 'Delete Scenario',
                            tone: 'danger',
                            onConfirm: async () => {
                              await deleteCustomScenario(sc.id);
                              notify('success', `Deleted scenario "${sc.name}"`);
                            },
                          });
                        }}
                        aria-label={`Delete scenario ${sc.name}`}
                        className="p-2 rounded-lg border border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Saved Optimization Reports */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Saved Optimization Reports
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {reports.length} reports
          </span>
        </div>

        {reports.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No optimization reports saved yet. Apply strategies in the Optimization module and save a snapshot to archive outcomes here.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {reports.map((rep) => (
              <div key={rep.id} className="p-4 sm:px-5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-slate-100">{rep.title}</div>
                  <span className="text-xs font-mono tabular-nums text-emerald-400">
                    Wait {rep.baselineWaitMin.toFixed(2)}m → {rep.optimizedWaitMin.toFixed(2)}m · Load{' '}
                    {rep.optimizedLoadPct.toFixed(1)}%
                  </span>
                </div>
                <div className="text-xs text-slate-400">
                  Scenario: {rep.scenarioName} · Strategies: {rep.appliedStrategies.length || 0} active
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
