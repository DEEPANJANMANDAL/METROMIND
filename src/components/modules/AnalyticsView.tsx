import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  buildIncidentAnalyticsSummary,
  buildTimeframeSeries,
  computeLinePerformanceBreakdown,
  formatMetricsCsv,
} from '../../engine/analyticsEngine';
import { AssetStatus, TimeframeFilter } from '../../types/metro';
import { AnimatedCounter } from '../AnimatedCounter';

const TIMEFRAME_OPTIONS: { id: TimeframeFilter; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: '1h', label: 'Last 1 Hour' },
  { id: '24h', label: 'Last 24 Hours' },
  { id: '7d', label: 'Last 7 Days' },
];

const TOOLTIP_STYLE = {
  backgroundColor: '#080E1C',
  borderColor: '#334155',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#E2E8F0',
};

export const AnalyticsView: React.FC = () => {
  const {
    activeScenario,
    lines,
    stations,
    trains,
    history,
    stationFlowMetrics,
    infrastructureAssets,
    disruptions,
    demandMultiplier,
    whatIfResult,
    cascadeResult,
    metrics,
    appliedStrategyIds,
    setActiveModule,
  } = useMetro();
  const { notify } = useUiFeedback();
  const [lineFilter, setLineFilter] = useState<string>('ALL');
  const [timeframe, setTimeframe] = useState<TimeframeFilter>('live');

  const lineData = useMemo(
    () => computeLinePerformanceBreakdown(lines, stations, trains),
    [lines, stations, trains]
  );

  const timeframeSeries = useMemo(
    () =>
      buildTimeframeSeries(
        history,
        timeframe,
        stations,
        lines,
        demandMultiplier,
        disruptions,
        trains
      ),
    [history, timeframe, stations, lines, demandMultiplier, disruptions, trains]
  );

  const incidentSummary = useMemo(
    () => buildIncidentAnalyticsSummary(disruptions, infrastructureAssets, trains, timeframe),
    [disruptions, infrastructureAssets, trains, timeframe]
  );

  const totalSeriesPax = useMemo(
    () => timeframeSeries.reduce((s, p) => s + p.passengerVolume, 0),
    [timeframeSeries]
  );

  const hasNonZeroDelay = useMemo(
    () => lineData.some((d) => d.avgDelaySec > 0),
    [lineData]
  );

  const waitDeltaPct =
    metrics.baselineWaitTimeMin > 0
      ? Math.round(
          ((metrics.baselineWaitTimeMin - metrics.avgWaitTimeMin) /
            metrics.baselineWaitTimeMin) *
            1000
        ) / 10
      : 0;

  const congestionBars = useMemo(() => {
    const filtered =
      lineFilter === 'ALL'
        ? stationFlowMetrics
        : stationFlowMetrics.filter((s) => s.lineIds.includes(lineFilter));
    return [...filtered]
      .sort((a, b) => b.utilizationPct - a.utilizationPct)
      .slice(0, 10)
      .map((s) => ({
        code: s.stationCode,
        name: s.stationName,
        utilizationPct: Math.round(s.utilizationPct * 10) / 10,
        tier: s.crowdingTier,
      }));
  }, [stationFlowMetrics, lineFilter]);

  const passengerFlowBars = useMemo(() => {
    const filtered =
      lineFilter === 'ALL'
        ? stationFlowMetrics
        : stationFlowMetrics.filter((s) => s.lineIds.includes(lineFilter));
    return [...filtered]
      .sort((a, b) => b.arrivalRatePerMin - a.arrivalRatePerMin)
      .slice(0, 8)
      .map((s) => ({
        code: s.stationCode,
        arrivals: Math.round(s.arrivalRatePerMin),
        boarding: Math.round(s.boardingRatePerMin),
        transfers: Math.round(s.transferRatePerMin),
      }));
  }, [stationFlowMetrics, lineFilter]);

  const riskDistData = useMemo(() => {
    const tiers: { tier: AssetStatus; label: string; color: string }[] = [
      { tier: 'critical', label: 'Critical', color: '#EF4444' },
      { tier: 'high', label: 'High Risk', color: '#F97316' },
      { tier: 'elevated', label: 'Elevated', color: '#FACC15' },
      { tier: 'nominal', label: 'Nominal', color: '#10B981' },
    ];
    return tiers.map((t) => ({
      ...t,
      count: infrastructureAssets.filter((a) => a.riskCategory === t.tier).length,
    }));
  }, [infrastructureAssets]);

  const trainUtilBars = useMemo(() => {
    return trains
      .filter((t) => t.status !== 'out_of_service')
      .filter((t) => lineFilter === 'ALL' || t.lineId === lineFilter)
      .map((t) => ({
        code: t.code,
        loadPct: Math.round((t.passengerLoad / Math.max(1, t.capacity)) * 100),
        lineColor: lines.find((l) => l.id === t.lineId)?.color ?? '#6366F1',
      }));
  }, [trains, lines, lineFilter]);

  const cascadeDelayBars = useMemo(() => {
    if (!cascadeResult) return [];
    return cascadeResult.stationImpacts
      .slice(0, 10)
      .map((imp) => ({
        name: imp.stationName.split(' ')[0],
        fullName: imp.stationName,
        delayMin: imp.addedDelayMin,
        hop: imp.hopDistance,
      }));
  }, [cascadeResult]);

  const handleExportCsv = () => {
    const csv = formatMetricsCsv(activeScenario.name, metrics, stations, lineData);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metromind-${activeScenario.presetKey}-analytics.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('success', 'Analytics CSV exported');
  };

  return (
    <div className="space-y-6">
      {/* Analytics Filter & Export Toolbar */}
      <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-400 mr-1.5">Corridor:</span>
          <button
            type="button"
            onClick={() => setLineFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              lineFilter === 'ALL'
                ? 'bg-cyan-600 text-white'
                : 'bg-[#080E1C] border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            All Lines
          </button>
          {lines.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLineFilter(l.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors border whitespace-nowrap shrink-0 ${
                lineFilter === l.id
                  ? 'bg-slate-800 border-slate-600 text-white'
                  : 'bg-[#080E1C] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: l.color }} />
              <span>{l.code}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Timeframe segmented filter */}
          <div
            role="group"
            aria-label="Analytics timeframe filter"
            className="flex items-center bg-[#080E1C] border border-slate-800 rounded-lg p-1 gap-0.5"
          >
            {TIMEFRAME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeframe(opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === opt.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Wait Time Reduction</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-emerald-400">
            {waitDeltaPct > 0 ? (
              <AnimatedCounter value={waitDeltaPct} decimals={1} prefix="-" suffix="%" duration={600} />
            ) : (
              '0.0%'
            )}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {metrics.avgWaitTimeMin.toFixed(2)}m vs {metrics.baselineWaitTimeMin.toFixed(2)}m base
          </div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Active / Out-of-Service</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-cyan-300">
            <AnimatedCounter value={incidentSummary.activeTrainCount} duration={600} />
            <span className="text-sm font-normal text-slate-400"> / {incidentSummary.inactiveTrainCount}</span>
          </div>
          <div className="text-xs text-slate-400">
            {appliedStrategyIds.length} adaptive levers active
          </div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Network On-Time Rate</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            <AnimatedCounter value={metrics.onTimePerformancePct} decimals={1} suffix="%" duration={650} />
          </div>
          <div className="text-xs text-slate-400">≤ 90s headway tolerance</div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">
            {timeframe === 'live' ? 'System Throughput' : `Window Volume (${timeframe.toUpperCase()})`}
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-purple-300">
            <AnimatedCounter
              value={timeframe === 'live' ? metrics.throughputPerHour : totalSeriesPax}
              duration={750}
            />
          </div>
          <div className="text-xs text-slate-400">
            {timeframe === 'live' ? 'passengers / hour · Simulated' : 'estimated riders · Simulated Data'}
          </div>
        </div>
      </div>

      {/* Row 1: Time-Series Line Chart + Passenger Flow Bar Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Network Time-Series: Load, Wait & On-Time Performance
              </h2>
              <p className="text-xs text-slate-400">
                {timeframe === 'live'
                  ? `Recorded across ${timeframeSeries.length} live simulation steps`
                  : `Deterministic simulated ${timeframe === '1h' ? 'last 1 hour' : timeframe === '24h' ? '24-hour cycle' : '7-day profile'} reconstruction`}
              </p>
            </div>
            <span className="text-[11px] font-mono text-cyan-400 shrink-0">Simulated Data</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeframeSeries} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="label" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis
                  yAxisId="left"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                  domain={[0, 110]}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${v}m`}
                  domain={[0, 12]}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="networkLoadPct"
                  name="Network Load (%)"
                  stroke="#818CF8"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={true}
                  animationDuration={450}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="onTimePerformancePct"
                  name="On-Time (%)"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={true}
                  animationDuration={450}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgWaitTimeMin"
                  name="Avg Wait (min)"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={true}
                  animationDuration={450}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Station Passenger Flow Balance (pax/min)
            </h2>
            <p className="text-xs text-slate-400">
              Arrivals, boarding clearance, and cross-line transfer volume across top hubs
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={passengerFlowBars} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="code" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="arrivals" name="Arrivals (pax/m)" fill="#F59E0B" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={450} />
                <Bar dataKey="boarding" name="Boarding (pax/m)" fill="#10B981" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={450} />
                <Bar dataKey="transfers" name="Transfers (pax/m)" fill="#818CF8" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={450} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Incident Analytics Row: Severity Distribution & Resolution Time by Category */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Incident Analytics: Severity Distribution
              </h2>
              <p className="text-xs text-slate-400">
                Simulated incident counts across severity levels ({TIMEFRAME_OPTIONS.find((o) => o.id === timeframe)?.label})
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-xs">
              <div className="text-slate-100 font-semibold">{incidentSummary.totalIncidents} events</div>
              <div className="text-slate-400">~{incidentSummary.avgResolutionMin}m avg fix</div>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incidentSummary.bySeverity} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="label" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis allowDecimals={false} stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Incidents" radius={[4, 4, 0, 0]} isAnimationActive={true} animationDuration={450}>
                  {incidentSummary.bySeverity.map((item) => (
                    <Cell key={item.label} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Incident Frequency & Avg Resolution Time (min)
              </h2>
              <p className="text-xs text-slate-400">
                Mean time to clear disruptions by operational subsystem category
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('disruptions')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
            >
              Open Replay
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incidentSummary.byCategory} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="label" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis yAxisId="left" allowDecimals={false} stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} tickFormatter={(v) => `${v}m`} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar yAxisId="left" dataKey="count" name="Incident Count" fill="#F97316" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={450} />
                <Bar yAxisId="right" dataKey="avgResolutionMin" name="Avg Resolution (min)" fill="#22D3EE" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={450} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Station Congestion Bar Chart + Infrastructure Risk Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Station Platform Congestion Ranking (%)
            </h2>
            <p className="text-xs text-slate-400">
              Queue utilization relative to safe platform capacity (≥90% critical, ≥75% high congestion)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={congestionBars} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="code" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="utilizationPct" name="Platform Load (%)" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {congestionBars.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.tier === 'Critical Overcrowding'
                          ? '#EF4444'
                          : entry.tier === 'High Congestion'
                            ? '#F97316'
                            : entry.tier === 'Elevated'
                              ? '#FACC15'
                              : '#10B981'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Infrastructure Risk Distribution
            </h2>
            <p className="text-xs text-slate-400">
              Asset count across heuristic failure-risk tiers
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskDistData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="label" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis allowDecimals={false} stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Assets" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {riskDistData.map((d) => (
                    <Cell key={d.tier} fill={d.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Train Utilisation Chart + Consist Delay (with Empty State) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Rolling Stock Train Utilisation (%)
            </h2>
            <p className="text-xs text-slate-400">
              Live onboard load vs. consist passenger capacity across active fleet
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trainUtilBars} margin={{ top: 8, right: 12, left: -4, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="code"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  angle={-30}
                  textAnchor="end"
                  height={46}
                  interval={0}
                />
                <YAxis
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="loadPct" name="Onboard Load (%)" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {trainUtilBars.map((entry, idx) => (
                    <Cell key={idx} fill={entry.lineColor} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Average Consist Delay by Line (seconds)
            </h2>
            <p className="text-xs text-slate-400">
              Real-time cumulative schedule drift across active rolling stock sets
            </p>
          </div>
          {hasNonZeroDelay ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={lineData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="lineCode" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <YAxis
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    tickFormatter={(v) => `${v}s`}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="avgDelaySec" name="Avg Delay (sec)" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    {lineData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 min-h-[240px] rounded-lg bg-[#080E1C] border border-slate-800/80 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              <div className="text-sm font-medium text-slate-100">
                All corridors operating on schedule (0s delay)
              </div>
              <p className="text-xs text-slate-400 max-w-sm">
                Inject a disruption from the Disruption Simulator or load the Signal Fault Cascade scenario to observe schedule drift propagate by line.
              </p>
              <button
                type="button"
                onClick={() => setActiveModule('disruptions')}
                className="px-3.5 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
              >
                Open Disruption Simulator
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Baseline vs Adaptive Comparison + Disruption Propagation Visualization */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Baseline vs. Adaptive Optimization Trajectory
              </h2>
              <p className="text-xs text-slate-400">
                {whatIfResult
                  ? `${whatIfResult.scenario.label} · Wait time (min) over ${whatIfResult.scenario.durationMin}m rollout`
                  : 'Run a What-If scenario to compare fixed timetable vs adaptive plan'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('optimization')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>What-If Lab</span>
            </button>
          </div>
          {whatIfResult ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={whatIfResult.timeline}
                  margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="label" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <YAxis
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    tickFormatter={(v) => `${v}m`}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="baselineWaitMin"
                    name="Fixed Baseline Wait (min)"
                    stroke="#94A3B8"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="adaptiveWaitMin"
                    name="Adaptive Plan Wait (min)"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 min-h-[240px] rounded-lg bg-[#080E1C] border border-slate-800/80 flex items-center justify-center text-xs text-slate-400">
              No comparison run yet.
            </div>
          )}
        </div>

        <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Disruption Propagation Delay by Station Hop
              </h2>
              <p className="text-xs text-slate-400">
                {cascadeResult
                  ? `Added delay (min) from ${cascadeResult.targetName}`
                  : 'Run a cascading analysis in Disruption Simulator'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('disruptions')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              Simulator
            </button>
          </div>
          {cascadeResult ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={cascadeDelayBars}
                  margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="name" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <YAxis
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    tickFormatter={(v) => `+${v}m`}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="delayMin"
                    name="Added Delay (min)"
                    stroke="#EF4444"
                    fill="#EF4444"
                    fillOpacity={0.22}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 min-h-[240px] rounded-lg bg-[#080E1C] border border-slate-800/80 flex items-center justify-center text-xs text-slate-400">
              No cascading analysis yet.
            </div>
          )}
        </div>
      </div>

      {/* Corridor Efficiency Matrix */}
      <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Corridor Efficiency Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0A1020]">
                <th className="py-2.5 px-4">Line</th>
                <th className="py-2.5 px-4 text-right">Headway</th>
                <th className="py-2.5 px-4 text-right">Avg Delay</th>
                <th className="py-2.5 px-4 text-right">On-Time</th>
                <th className="py-2.5 px-4 text-right">Train Load</th>
                <th className="py-2.5 px-4 text-right">Platform Waiting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {lineData.map((row) => (
                <tr key={row.lineId} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-2.5 px-4 font-medium text-slate-200 flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: row.color }}
                    />
                    <span>
                      {row.lineCode} · {row.lineName}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                    {row.headwayMin.toFixed(1)} min
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-300">
                    +{row.avgDelaySec}s
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                    {row.onTimePct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                    {row.avgTrainLoadPct}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                    {row.waitingPax.toLocaleString()} pax
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
