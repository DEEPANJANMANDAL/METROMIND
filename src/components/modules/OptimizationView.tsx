import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FilePlus2,
  FlaskConical,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMetro } from '../../context/MetroContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import {
  WHAT_IF_PRESETS,
  formatComparisonReportCsv,
  formatComparisonReportMarkdown,
} from '../../engine/optimizationEngine';
import { WhatIfScenarioConfig } from '../../types/metro';

function formatDeltaBadge(changePct: number, lowerIsBetter: boolean): {
  text: string;
  positive: boolean;
} {
  if (Math.abs(changePct) < 0.05) {
    return { text: '0.0%', positive: true };
  }
  if (lowerIsBetter) {
    return {
      text: changePct > 0 ? `-${changePct.toFixed(1)}% better` : `+${Math.abs(changePct).toFixed(1)}% worse`,
      positive: changePct >= 0,
    };
  }
  return {
    text: changePct >= 0 ? `+${changePct.toFixed(1)}% higher` : `${changePct.toFixed(1)}% lower`,
    positive: changePct >= 0,
  };
}

export const OptimizationView: React.FC = () => {
  const {
    strategies,
    appliedStrategyIds,
    toggleOptimizationStrategy,
    applyTopRecommendations,
    applyAdaptivePortfolioToLiveSim,
    saveOptimizationReport,
    whatIfConfig,
    setWhatIfConfig,
    whatIfResult,
    runWhatIfComparison,
  } = useMetro();
  const { notify } = useUiFeedback();

  const [reportTitle, setReportTitle] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [expandedExplanationIds, setExpandedExplanationIds] = useState<Record<string, boolean>>({});

  const toggleExplanation = (id: string) => {
    setExpandedExplanationIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectPreset = (preset: WhatIfScenarioConfig) => {
    setWhatIfConfig(preset);
    runWhatIfComparison(preset);
    notify('info', 'What-If scenario loaded', `Compared Fixed vs Adaptive for "${preset.label}".`);
  };

  const handleRunCustom = () => {
    runWhatIfComparison(whatIfConfig);
    notify('success', 'Dual rollout completed', `Recomputed Fixed vs Adaptive comparison (seed ${whatIfConfig.seed}).`);
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const rep = await saveOptimizationReport(
      reportTitle.trim() || `${whatIfConfig.label} — Fixed vs Adaptive`
    );
    setReportTitle('');
    setSavedNotice(`Saved optimization report "${rep.title}".`);
    notify('success', 'Report saved', `"${rep.title}" stored in Reports & Scenarios.`);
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

  const handleDownloadMarkdown = () => {
    if (!whatIfResult) return;
    const md = formatComparisonReportMarkdown(whatIfResult);
    triggerDownload(`metromind-${whatIfResult.scenario.archetype}-report.md`, md, 'text/markdown');
    notify('success', 'Markdown report exported', `${whatIfResult.scenario.label} comparison downloaded.`);
  };

  const handleDownloadCsv = () => {
    if (!whatIfResult) return;
    const csv = formatComparisonReportCsv(whatIfResult);
    triggerDownload(`metromind-${whatIfResult.scenario.archetype}-comparison.csv`, csv, 'text/csv');
    notify('success', 'Metrics CSV exported', `${whatIfResult.scenario.label} dataset downloaded.`);
  };

  const selectedStrategyIdSet = useMemo(
    () => new Set(whatIfResult?.selectedStrategies.map((s) => s.id) ?? []),
    [whatIfResult]
  );

  const topStationComparison = useMemo(
    () => (whatIfResult?.stationDeltas ?? []).slice(0, 8),
    [whatIfResult]
  );

  return (
    <div className="space-y-6">
      {/* What-If Scenario Lab & Reproducible Dual Comparison Controller */}
      <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-indigo-400 font-medium">
              <FlaskConical className="w-4 h-4" />
              <span>What-If Lab · Fixed Plan vs. Constrained Adaptive Optimization</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Executes two deterministic step-by-step rollouts from identical initial conditions, demand seed, and disruptions: Mode A holds the fixed timetable; Mode B deploys the optimal constraint-compliant adaptive portfolio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRunCustom}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Fixed vs Adaptive</span>
            </button>
            {whatIfResult && (
              <button
                type="button"
                onClick={() => {
                  applyAdaptivePortfolioToLiveSim(
                    whatIfResult.selectedStrategies.map((s) => s.id)
                  );
                  notify(
                    'success',
                    'Winning portfolio deployed',
                    `Activated ${whatIfResult.selectedStrategies.length} adaptive strategies in live simulation.`
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-medium text-emerald-300 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Deploy Winning Portfolio to Live Sim</span>
              </button>
            )}
          </div>
        </div>

        {/* 6 Required What-If Archetype Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {WHAT_IF_PRESETS.map((preset) => {
            const active = whatIfConfig.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`text-left p-3 rounded-lg border transition-colors ${
                  active
                    ? 'bg-indigo-950/40 border-indigo-500/70'
                    : 'bg-[#080E1C] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">{preset.label}</span>
                  <span className="text-[11px] font-mono tabular-nums text-indigo-300">
                    {preset.demandMultiplier.toFixed(2)}x
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Parameter Tuning Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between gap-2 bg-[#080E1C] border border-slate-800 rounded-lg px-3 py-2">
            <label htmlFor="wif-demand" className="text-xs text-slate-300 whitespace-nowrap">
              Demand:{' '}
              <span className="font-mono tabular-nums text-indigo-300">
                {whatIfConfig.demandMultiplier.toFixed(2)}x
              </span>
            </label>
            <input
              id="wif-demand"
              type="range"
              min={0.8}
              max={2.2}
              step={0.05}
              value={whatIfConfig.demandMultiplier}
              onChange={(e) =>
                setWhatIfConfig({
                  ...whatIfConfig,
                  demandMultiplier: Number(e.target.value),
                })
              }
              className="w-24 accent-indigo-500"
            />
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#080E1C] border border-slate-800 rounded-lg px-3 py-2">
            <label htmlFor="wif-unavail" className="text-xs text-slate-300 whitespace-nowrap">
              Out-of-Service Consists
            </label>
            <select
              id="wif-unavail"
              value={whatIfConfig.unavailableTrainCount}
              onChange={(e) =>
                setWhatIfConfig({
                  ...whatIfConfig,
                  unavailableTrainCount: Number(e.target.value),
                })
              }
              className="h-7 px-2 rounded bg-[#0F1729] border border-slate-700 text-xs font-mono text-slate-100"
            >
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} trains
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#080E1C] border border-slate-800 rounded-lg px-3 py-2">
            <label htmlFor="wif-horizon" className="text-xs text-slate-300 whitespace-nowrap">
              Sim Horizon
            </label>
            <select
              id="wif-horizon"
              value={whatIfConfig.durationMin}
              onChange={(e) =>
                setWhatIfConfig({
                  ...whatIfConfig,
                  durationMin: Number(e.target.value),
                })
              }
              className="h-7 px-2 rounded bg-[#0F1729] border border-slate-700 text-xs font-mono text-slate-100"
            >
              {[30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#080E1C] border border-slate-800 rounded-lg px-3 py-2">
            <label htmlFor="wif-seed" className="text-xs text-slate-300 whitespace-nowrap">
              Seed
            </label>
            <input
              id="wif-seed"
              type="number"
              min={1}
              max={9999999}
              value={whatIfConfig.seed}
              onChange={(e) =>
                setWhatIfConfig({
                  ...whatIfConfig,
                  seed: Number(e.target.value) || 202604,
                })
              }
              className="w-24 h-7 px-2 rounded bg-[#0F1729] border border-slate-700 text-xs font-mono tabular-nums text-slate-100 text-right"
            />
          </div>
        </div>
      </div>

      {/* Reproducible Fixed Baseline vs Adaptive KPI Scorecard */}
      {whatIfResult && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            {[
              {
                label: 'Avg Wait Time',
                base: `${whatIfResult.baseline.avgWaitTimeMin.toFixed(2)}m`,
                adap: `${whatIfResult.adaptive.avgWaitTimeMin.toFixed(2)}m`,
                delta: formatDeltaBadge(whatIfResult.improvements.waitTimeChangePct, true),
              },
              {
                label: 'Max Station Queue',
                base: `${whatIfResult.baseline.maxStationQueuePax.toLocaleString()} pax`,
                adap: `${whatIfResult.adaptive.maxStationQueuePax.toLocaleString()} pax`,
                delta: formatDeltaBadge(whatIfResult.improvements.maxQueueChangePct, true),
              },
              {
                label: 'Avg Crowding',
                base: `${whatIfResult.baseline.avgStationCrowdingPct.toFixed(1)}%`,
                adap: `${whatIfResult.adaptive.avgStationCrowdingPct.toFixed(1)}%`,
                delta: formatDeltaBadge(whatIfResult.improvements.avgCrowdingChangePct, true),
              },
              {
                label: 'Throughput',
                base: `${whatIfResult.baseline.throughputPaxPerHour.toLocaleString()}/h`,
                adap: `${whatIfResult.adaptive.throughputPaxPerHour.toLocaleString()}/h`,
                delta: formatDeltaBadge(whatIfResult.improvements.throughputChangePct, false),
              },
              {
                label: 'Train Utilization',
                base: `${whatIfResult.baseline.trainUtilizationPct.toFixed(1)}%`,
                adap: `${whatIfResult.adaptive.trainUtilizationPct.toFixed(1)}%`,
                delta: {
                  text:
                    whatIfResult.adaptive.trainUtilizationPct <= 85
                      ? `${(whatIfResult.adaptive.trainUtilizationPct - whatIfResult.baseline.trainUtilizationPct >= 0 ? '+' : '')}${(whatIfResult.adaptive.trainUtilizationPct - whatIfResult.baseline.trainUtilizationPct).toFixed(1)} pts`
                      : formatDeltaBadge(whatIfResult.improvements.trainUtilizationChangePct, true).text,
                  positive: whatIfResult.adaptive.trainUtilizationPct <= 85,
                },
              },
              {
                label: 'Service Recovery',
                base: `${whatIfResult.baseline.serviceRecoveryTimeMin}m`,
                adap: `${whatIfResult.adaptive.serviceRecoveryTimeMin}m`,
                delta: formatDeltaBadge(whatIfResult.improvements.recoveryTimeChangePct, true),
              },
              {
                label: 'Overloaded Stations',
                base: `${whatIfResult.baseline.overloadedStationsCount}`,
                adap: `${whatIfResult.adaptive.overloadedStationsCount}`,
                delta: {
                  text:
                    whatIfResult.improvements.overloadedStationsDelta <= 0
                      ? `${whatIfResult.improvements.overloadedStationsDelta} stations`
                      : `+${whatIfResult.improvements.overloadedStationsDelta} stations`,
                  positive: whatIfResult.improvements.overloadedStationsDelta <= 0,
                },
              },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-3.5 space-y-1"
              >
                <div className="text-[11px] text-slate-400">{card.label}</div>
                <div className="font-mono tabular-nums text-lg font-semibold text-slate-100 leading-tight">
                  {card.adap}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-slate-500">
                  vs {card.base} base
                </div>
                <div
                  className={`text-[11px] font-mono tabular-nums font-medium ${
                    card.delta.positive ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {card.delta.text}
                </div>
              </div>
            ))}
          </div>

          {/* Multi-Objective Optimization Rationale + Export Actions */}
          <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Multi-Objective Constrained Portfolio Selection</span>
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {whatIfResult.multiObjectiveRationale}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Report (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Metrics (.csv)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/70">
              <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3 space-y-1.5">
                <div className="text-[11px] font-medium text-emerald-300">
                  Enforced Physical & Safety Constraints
                </div>
                <ul className="space-y-1 text-[11px] text-slate-300">
                  {whatIfResult.constraintsVerified.map((c) => (
                    <li key={c} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3 space-y-1.5">
                <div className="text-[11px] font-medium text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Simulation Boundary & Epistemic Disclosure</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {whatIfResult.limitationsDisclosure}
                </p>
              </div>
            </div>
          </div>

          {/* Trajectory & Station Crowding Comparison Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Simulation Trajectory: Wait Time & Crowding (Baseline vs. Adaptive)
                </h3>
                <p className="text-xs text-slate-400">
                  Step-by-step deterministic trajectories over {whatIfResult.scenario.durationMin}-minute horizon
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={whatIfResult.timeline}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="label" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis
                      yAxisId="left"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickFormatter={(v) => `${v}m`}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#080E1C',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E2E8F0',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="baselineWaitMin"
                      name="Baseline Wait (min)"
                      stroke="#94A3B8"
                      strokeDasharray="4 4"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="adaptiveWaitMin"
                      name="Adaptive Wait (min)"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="baselineCrowdingPct"
                      name="Baseline Crowding (%)"
                      stroke="#F59E0B"
                      strokeDasharray="4 4"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="adaptiveCrowdingPct"
                      name="Adaptive Crowding (%)"
                      stroke="#38BDF8"
                      strokeWidth={2.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Station Crowding Comparison (Fixed Schedule vs. Adaptive Plan)
                </h3>
                <p className="text-xs text-slate-400">
                  Top 8 stations ranked by baseline platform saturation at horizon end (%)
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topStationComparison}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="stationCode" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#080E1C',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E2E8F0',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="baselineCrowdingPct"
                      name="Fixed Baseline (%)"
                      fill="#64748B"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="adaptiveCrowdingPct"
                      name="Adaptive Plan (%)"
                      fill="#10B981"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Strategy Action Cards with Structured 7-Part Explanations */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
              <span>Adaptive Optimization Strategies & Explanations (Human Sign-Off)</span>
            </h2>
            <p className="text-xs text-slate-400">
              All recommendations respect fleet, headway, and track constraints and require operator authorization before dispatch.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              applyTopRecommendations();
              notify('success', 'Top recommendations applied', 'Activated top 3 feasible optimization strategies.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Apply Top 3 to Live Sim ({appliedStrategyIds.length} active)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {strategies.map((st) => {
            const isSelectedInWhatIf = selectedStrategyIdSet.has(st.id);
            const isExpanded = expandedExplanationIds[st.id] ?? isSelectedInWhatIf;
            return (
              <div
                key={st.id}
                className={`bg-[#0F1729] border rounded-xl p-5 flex flex-col justify-between gap-3.5 transition-colors ${
                  st.applied
                    ? 'border-emerald-500/50'
                    : isSelectedInWhatIf
                      ? 'border-indigo-500/50'
                      : 'border-slate-800/90'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>
                      {st.feasibilityLabel} · Line {st.targetLineId}
                      {isSelectedInWhatIf ? ' · Selected in What-If' : ''}
                    </span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      -{st.estimatedWaitReductionPct}% wait · -{st.estimatedCrowdingReductionPct}% crowd
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-100">{st.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{st.rationale}</p>

                  {st.explanation && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => toggleExplanation(st.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-300 hover:text-indigo-200"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Hide Structured Explanation</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Show Structured Explanation & Trade-offs</span>
                          </>
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-2.5 bg-[#080E1C] border border-slate-800 rounded-lg p-3 space-y-1.5 text-[11px] leading-relaxed">
                          <div>
                            <span className="text-slate-400 font-medium">What changes: </span>
                            <span className="text-slate-200">{st.explanation.whatChanges}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Why: </span>
                            <span className="text-slate-200">{st.explanation.whyItChanges}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Affected stations: </span>
                            <span className="text-sky-300">
                              {st.explanation.affectedStationNames.join(', ')}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Expected benefits: </span>
                            <span className="text-emerald-300">{st.explanation.expectedBenefits}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Trade-offs: </span>
                            <span className="text-amber-300">{st.explanation.tradeOffs}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Constraints: </span>
                            <span className="text-slate-300">
                              {st.explanation.operationalConstraints}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Heuristic uncertainty: </span>
                            <span className="font-mono tabular-nums text-slate-200">
                              ±{st.explanation.uncertaintyMarginPct}%
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/70">
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    Throughput +{st.estimatedThroughputGainPct}% ·{' '}
                    {st.feasible === false ? 'Constraint Blocked' : 'Constraint Verified'}
                  </span>
                  <button
                    type="button"
                    disabled={st.feasible === false}
                    onClick={() => {
                      toggleOptimizationStrategy(st.id);
                      notify(
                        st.applied ? 'info' : 'success',
                        st.applied ? 'Strategy reverted' : 'Strategy authorized',
                        st.title
                      );
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      st.feasible === false
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        : st.applied
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                          : 'bg-indigo-600 text-white hover:bg-indigo-500'
                    }`}
                  >
                    {st.applied && <Check className="w-3.5 h-3.5" />}
                    <span>
                      {st.applied ? 'Active in Live Sim (Revert)' : 'Authorize & Apply'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Save Optimization Report Bar */}
      <form
        onSubmit={handleSaveReport}
        className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex-1 space-y-1">
          <label htmlFor="report-title-input" className="block text-xs font-medium text-slate-300">
            Save Comparison & Optimization Outcome Snapshot
          </label>
          <input
            id="report-title-input"
            type="text"
            maxLength={120}
            placeholder="e.g. Multi-Disruption Adaptive Recovery vs Fixed Plan"
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
