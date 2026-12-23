import React, { useMemo, useState } from 'react';
import { Check, FilePlus2, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMetro } from '../../context/MetroContext';
import { buildBaselineVsOptimizedProjection } from '../../engine/optimizationEngine';

export const OptimizationView: React.FC = () => {
  const {
    strategies,
    appliedStrategyIds,
    toggleOptimizationStrategy,
    applyTopRecommendations,
    metrics,
    saveOptimizationReport,
  } = useMetro();

  const [reportTitle, setReportTitle] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const projection = useMemo(
    () =>
      buildBaselineVsOptimizedProjection(
        metrics.baselineWaitTimeMin,
        metrics.networkLoadPct,
        strategies,
        appliedStrategyIds
      ),
    [metrics.baselineWaitTimeMin, metrics.networkLoadPct, strategies, appliedStrategyIds]
  );

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const rep = await saveOptimizationReport(reportTitle);
    setReportTitle('');
    setSavedNotice(`Saved optimization report "${rep.title}".`);
  };

  return (
    <div className="space-y-6">
      {/* Control Banner */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-indigo-400 font-medium">
            <SlidersHorizontal className="w-4 h-4" />
            <span>Adaptive Service Optimization Engine</span>
          </div>
          <p className="text-sm text-slate-300">
            Evaluates spare consist injection, short-turn loop routing, express skip-stop recovery, and platform metering against live network saturation.
          </p>
        </div>

        <button
          type="button"
          onClick={applyTopRecommendations}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          <span>Apply Top 3 Strategies</span>
        </button>
      </div>

      {/* Counterfactual Projection Chart */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Counterfactual Impact: Unmitigated Baseline vs. Adaptive Service Plan
            </h2>
            <p className="text-xs text-slate-400">
              Evaluated with diminishing-returns multi-strategy combination ({appliedStrategyIds.length} active in live sim)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-500" />
              Baseline Wait (min)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
              Optimized Wait (min)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400" />
              Optimized Load (%)
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={projection} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="horizon" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
              <YAxis yAxisId="left" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                domain={[0, 120]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#080D1A',
                  borderColor: '#334155',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#E2E8F0',
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="baselineWaitMin"
                name="Baseline Wait (min)"
                fill="#475569"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="optimizedWaitMin"
                name="Optimized Wait (min)"
                fill="#10B981"
                radius={[4, 4, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="optimizedLoadPct"
                name="Optimized Load (%)"
                stroke="#818CF8"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Strategy Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {strategies.map((st) => (
          <div
            key={st.id}
            className={`bg-[#0F172A] border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
              st.applied ? 'border-emerald-500/50' : 'border-slate-800/90'
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  {st.feasibilityLabel} · Line {st.targetLineId}
                </span>
                <span className="font-mono tabular-nums text-emerald-400">
                  -{st.estimatedWaitReductionPct}% wait · -{st.estimatedCrowdingReductionPct}% crowd
                </span>
              </div>
              <h3 className="font-display text-sm font-semibold text-slate-100">{st.title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{st.rationale}</p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800/70">
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Throughput gain +{st.estimatedThroughputGainPct}%
              </span>
              <button
                type="button"
                onClick={() => toggleOptimizationStrategy(st.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  st.applied
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                    : 'bg-indigo-600 text-white hover:bg-indigo-500'
                }`}
              >
                {st.applied && <Check className="w-3.5 h-3.5" />}
                <span>{st.applied ? 'Applied (Click to Revert)' : 'Apply Strategy'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Save Optimization Report Bar */}
      <form
        onSubmit={handleSaveReport}
        className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex-1 space-y-1">
          <label htmlFor="report-title-input" className="block text-xs font-medium text-slate-300">
            Save Optimization Outcome Snapshot
          </label>
          <input
            id="report-title-input"
            type="text"
            maxLength={120}
            placeholder="e.g. Morning Peak Headway + Short-Turn Mitigation"
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            className="w-full h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {savedNotice && <div className="text-xs text-emerald-400 pt-1">{savedNotice}</div>}
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>Save Optimization Report</span>
        </button>
      </form>
    </div>
  );
};
