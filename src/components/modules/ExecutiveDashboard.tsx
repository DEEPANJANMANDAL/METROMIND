import React from 'react';
import {
  ArrowRight,
  BrainCircuit,
  Clock,
  RefreshCw,
  ShieldAlert,
  TrainFront,
  Users,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMetro } from '../../context/MetroContext';
import { computeLinePerformanceBreakdown } from '../../engine/analyticsEngine';
import { StatusLabel } from '../StatusText';

export const ExecutiveDashboard: React.FC = () => {
  const {
    scenarios,
    activeScenarioId,
    selectScenario,
    activeScenario,
    metrics,
    lines,
    stations,
    trains,
    disruptions,
    history,
    predictions,
    strategies,
    setActiveModule,
    setSelectedAsset,
    applyTopRecommendations,
    appliedStrategyIds,
    aiBriefing,
    aiLoading,
    aiError,
    requestAiBriefing,
  } = useMetro();

  const lineBreakdown = computeLinePerformanceBreakdown(lines, stations, trains);
  const topCongested = [...stations]
    .sort(
      (a, b) =>
        b.currentWaitingPassengers / b.platformCapacity -
        a.currentWaitingPassengers / a.platformCapacity
    )
    .slice(0, 5);

  const topRisks = predictions.slice(0, 4);
  const activeDisruptions = disruptions.filter((d) => d.active);

  return (
    <div className="space-y-6">
      {/* Scenario Context Strip */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-indigo-400">Simulated Metro Network</span>
            <span aria-hidden="true">·</span>
            <span>{activeScenario.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Tick #{metrics.tickCount}</span>
          </div>
          <p className="text-sm text-slate-300 max-w-3xl">{activeScenario.description}</p>
          <div className="md:hidden pt-1">
            <label htmlFor="mobile-scenario-select" className="sr-only">
              Select scenario
            </label>
            <select
              id="mobile-scenario-select"
              value={activeScenarioId}
              onChange={(e) => selectScenario(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700 text-xs font-medium text-slate-200"
            >
              {scenarios.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModule('twin')}
            className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Open Digital Twin
          </button>
          <button
            type="button"
            onClick={applyTopRecommendations}
            disabled={appliedStrategyIds.length >= 3}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            {appliedStrategyIds.length > 0
              ? `${appliedStrategyIds.length} Strategies Active`
              : 'Apply Adaptive Dispatch'}
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg Passenger Wait</span>
            <Clock className="w-4 h-4 text-sky-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            {metrics.avgWaitTimeMin.toFixed(2)} <span className="text-sm font-normal text-slate-400">min</span>
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            Baseline {metrics.baselineWaitTimeMin.toFixed(2)} min
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Network Saturation</span>
            <Users className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            {metrics.networkLoadPct.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {metrics.totalPassengersWaiting.toLocaleString()} queued · {metrics.trainUtilizationPct.toFixed(1)}% train load
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>On-Time & Availability</span>
            <TrainFront className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            {metrics.onTimePerformancePct.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {metrics.activeTrains - metrics.delayedTrains}/{metrics.activeTrains} on time · {metrics.networkAvailabilityPct.toFixed(0)}% open
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>High-Risk Assets</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            {metrics.highRiskAssetsCount}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {metrics.overcrowdedStationsCount} stations ≥75% · {metrics.delayedTrains} delayed
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Transported & Incidents</span>
            <Zap className="w-4 h-4 text-rose-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            {metrics.totalPassengersTransported.toLocaleString()}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {metrics.activeDisruptionsCount} incidents · {metrics.throughputPerHour.toLocaleString()} pax/h
          </div>
        </div>
      </div>

      {/* Main Analytics Split: Live Simulation Trend + Line Health */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Network Load & Wait Time Trajectory
              </h2>
              <p className="text-xs text-slate-400">
                Real-time telemetry calculated per simulation step ({history.length} samples)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400" />
                Load %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
                Wait (min)
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradLoad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#818CF8" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#818CF8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradWait" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="timeLabel"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickLine={false}
                  domain={[0, 110]}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickLine={false}
                  domain={[0, 12]}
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
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="networkLoadPct"
                  name="Network Load (%)"
                  stroke="#818CF8"
                  strokeWidth={2}
                  fill="url(#gradLoad)"
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgWaitTimeMin"
                  name="Avg Wait (min)"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  fill="url(#gradWait)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Line Operations Summary */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Line Service Posture
              </h2>
              <p className="text-xs text-slate-400">Headways, delays & consist utilization</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('optimization')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
            >
              <span>Tune</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-800/70">
            {lineBreakdown.map((lb) => (
              <div key={lb.lineId} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: lb.color }}
                    />
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {lb.lineCode} · {lb.lineName}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-slate-300">
                    {lb.headwayMin.toFixed(1)}m hdw
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                  <span>OTP {lb.onTimePct}%</span>
                  <span>Delay +{lb.avgDelaySec}s</span>
                  <span>Load {lb.avgTrainLoadPct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottlenecks, Predictive Risks, and AI Advisor */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Congested Stations */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Platform Saturation Leaders
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('passengers')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Flow Matrix
            </button>
          </div>
          <div className="space-y-3">
            {topCongested.map((st) => {
              const pct = Math.round((st.currentWaitingPassengers / st.platformCapacity) * 100);
              const barColor =
                pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-sky-500';
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setSelectedAsset({ type: 'station', id: st.id });
                    setActiveModule('twin');
                  }}
                  className="w-full text-left space-y-1.5 group"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200 group-hover:text-indigo-300 transition-colors">
                      {st.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {st.currentWaitingPassengers}/{st.platformCapacity} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${barColor} transition-all duration-300`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Predictive Risk Watchlist */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Predictive Failure Watchlist
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('predictive')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Diagnostics
            </button>
          </div>

          <div className="divide-y divide-slate-800/70">
            {topRisks.map((risk) => (
              <div key={risk.assetId} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-200 truncate">
                    {risk.assetName}
                  </span>
                  <StatusLabel status={risk.riskTier} context="risk" />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="truncate">{risk.primaryDriver}</span>
                  <span className="font-mono tabular-nums text-slate-300 shrink-0 ml-2">
                    {risk.failureProbabilityPct}% · RUL {risk.estimatedRulHours}h
                  </span>
                </div>
              </div>
            ))}
          </div>

          {activeDisruptions.length > 0 && (
            <div className="pt-2 border-t border-slate-800 text-xs text-rose-300">
              {activeDisruptions.length} active disruption: {activeDisruptions[0].title}
            </div>
          )}
        </div>

        {/* Gemini Operational Briefing Advisor */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrainCircuit className="w-4 h-4 text-indigo-400 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  AI Operations Advisor
                </h2>
              </div>
              <button
                type="button"
                onClick={requestAiBriefing}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                <span>{aiLoading ? 'Analyzing...' : aiBriefing ? 'Refresh Briefing' : 'Generate Briefing'}</span>
              </button>
            </div>

            {aiError && (
              <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-800/50 text-xs text-amber-200 leading-relaxed">
                {aiError}
              </div>
            )}

            {!aiBriefing && !aiError && (
              <p className="text-xs text-slate-400 leading-relaxed pt-1">
                Synthesizes live simulated telemetry, failure probabilities, active incidents, and{' '}
                {strategies.length} candidate optimization strategies into a prioritized command briefing.
              </p>
            )}

            {aiBriefing && (
              <div className="space-y-3 pt-1">
                <p className="text-xs text-slate-200 leading-relaxed">
                  {aiBriefing.executiveSummary}
                </p>
                <div className="space-y-1.5">
                  {aiBriefing.priorityActions.slice(0, 3).map((act, idx) => (
                    <div
                      key={idx}
                      className="text-xs bg-[#080D1A] border border-slate-800 rounded-lg p-2.5 space-y-0.5"
                    >
                      <div className="font-medium text-indigo-300">
                        {act.priority} · {act.action}
                      </div>
                      <div className="text-slate-400 text-[11px]">{act.expectedImpact}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {aiBriefing && (
            <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
              PA Advisory: {aiBriefing.passengerAdvisory}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
