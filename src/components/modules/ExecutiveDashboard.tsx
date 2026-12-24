import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  History,
  Network,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  TrainFront,
  Users,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'framer-motion';
import { useMetro } from '../../context/MetroContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { computeLinePerformanceBreakdown } from '../../engine/analyticsEngine';
import { SUBSYSTEM_CATEGORY_LABELS } from '../../engine/predictiveEngine';
import { AssetStatus, SubsystemCategory } from '../../types/metro';
import { AnimatedCounter } from '../AnimatedCounter';
import { LiveCorridorPulseBars, LiveMovingTelemetryChart } from '../DynamicLiveCharts';
import { StatusLabel } from '../StatusText';

function nodeColorHex(status: AssetStatus): string {
  switch (status) {
    case 'critical':
      return '#EF4444';
    case 'high':
      return '#F97316';
    case 'elevated':
      return '#FACC15';
    case 'unavailable':
      return '#64748B';
    case 'nominal':
    default:
      return '#10B981';
  }
}

export const ExecutiveDashboard: React.FC = () => {
  const {
    scenarios,
    activeScenarioId,
    selectScenario,
    activeScenario,
    metrics,
    lines,
    stations,
    connections,
    trains,
    disruptions,
    history,
    predictions,
    infrastructureAssets,
    strategies,
    activityLog,
    setActiveModule,
    setSelectedAsset,
    toggleOptimizationStrategy,
    applyTopRecommendations,
    appliedStrategyIds,
    aiBriefing,
    aiLoading,
    aiError,
    requestAiBriefing,
  } = useMetro();
  const { notify } = useUiFeedback();

  const stationMap = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const lineMap = useMemo(() => new Map(lines.map((l) => [l.id, l])), [lines]);
  const lineBreakdown = useMemo(
    () => computeLinePerformanceBreakdown(lines, stations, trains),
    [lines, stations, trains]
  );

  const totalPassengersInNetwork =
    metrics.totalPassengersWaiting + metrics.totalPassengersOnboard;
  const interchangeCount = useMemo(
    () => stations.filter((s) => s.isInterchange).length,
    [stations]
  );
  const openConnectionsCount = useMemo(
    () => connections.filter((c) => c.operationalState !== 'inactive').length,
    [connections]
  );
  const activeDisruptions = useMemo(
    () => disruptions.filter((d) => d.active),
    [disruptions]
  );
  const criticalInfraCount = useMemo(
    () => infrastructureAssets.filter((a) => a.riskCategory === 'critical').length,
    [infrastructureAssets]
  );

  const topCongested = useMemo(
    () =>
      [...stations]
        .sort(
          (a, b) =>
            b.currentWaitingPassengers / Math.max(1, b.platformCapacity) -
            a.currentWaitingPassengers / Math.max(1, a.platformCapacity)
        )
        .slice(0, 5),
    [stations]
  );

  const subsystemSummary = useMemo(() => {
    const categories: SubsystemCategory[] = [
      'track_section',
      'signalling_system',
      'train_component',
      'electrical_power',
      'station_equipment',
    ];
    return categories.map((cat) => {
      const items = infrastructureAssets.filter((a) => a.category === cat);
      const avgCond =
        items.length > 0
          ? Math.round(
              items.reduce((sum, a) => sum + a.currentConditionPct, 0) / items.length
            )
          : 100;
      const flagged = items.filter(
        (a) => a.riskCategory === 'critical' || a.riskCategory === 'high'
      ).length;
      return {
        category: cat,
        label: SUBSYSTEM_CATEGORY_LABELS[cat],
        count: items.length,
        avgCond,
        flagged,
      };
    });
  }, [infrastructureAssets]);

  const topRisks = useMemo(() => predictions.slice(0, 4), [predictions]);
  const topStrategies = useMemo(() => strategies.slice(0, 3), [strategies]);

  const trainDots = useMemo(() => {
    return trains
      .filter((t) => t.status !== 'out_of_service')
      .map((t) => {
        const sA = stationMap.get(t.routeStationIds[t.currentSegmentIndex]);
        const sB = stationMap.get(t.routeStationIds[t.currentSegmentIndex + 1]);
        if (!sA || !sB) return null;
        return {
          train: t,
          x: sA.x + (sB.x - sA.x) * t.progressAlongSegment,
          y: sA.y + (sB.y - sA.y) * t.progressAlongSegment,
          color:
            t.status === 'held'
              ? '#EF4444'
              : t.delaySec > 90
                ? '#F97316'
                : lineMap.get(t.lineId)?.color ?? '#38BDF8',
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [trains, stationMap, lineMap]);

  const handleApplyTop = () => {
    applyTopRecommendations();
    notify('success', 'Applied adaptive dispatch strategies', 'Headways and flow controls updated in live simulation.');
  };

  return (
    <div className="space-y-6">
      {/* Scenario Context Header Strip (decluttered) */}
      <div className="bg-[#12102B]/90 border border-violet-500/25 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 backdrop-blur-md">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-amber-300">{activeScenario.name}</span>
            <span aria-hidden="true" className="text-violet-500">·</span>
            <span className="font-mono tabular-nums text-teal-300">Tick #{metrics.tickCount}</span>
          </div>
          <div className="lg:hidden pt-1">
            <label htmlFor="mobile-scenario-select" className="sr-only">
              Select scenario
            </label>
            <select
              id="mobile-scenario-select"
              value={activeScenarioId}
              onChange={(e) => {
                selectScenario(e.target.value);
                notify('info', 'Scenario updated');
              }}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0A1D] border border-violet-500/30 text-xs font-medium text-violet-100"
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600/25 hover:bg-violet-500/35 border border-violet-400/40 text-xs font-medium text-violet-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Network className="w-3.5 h-3.5 text-teal-300" />
            <span>Digital Twin</span>
          </button>
          <button
            type="button"
            onClick={handleApplyTop}
            disabled={appliedStrategyIds.length >= 3}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 hover:from-amber-300 hover:to-rose-300 disabled:opacity-50 text-xs font-semibold text-[#090717] transition-all whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              {appliedStrategyIds.length > 0
                ? `${appliedStrategyIds.length} Active`
                : 'Adaptive Dispatch'}
            </span>
          </button>
        </div>
      </div>

      {/* 6 Required Executive KPI Cards */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5"
      >
        <div className="bg-[#12102B]/90 border border-teal-400/25 rounded-2xl p-4 space-y-1.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs text-teal-300">
            <span className="truncate font-medium">Stations</span>
            <Building2 className="w-4 h-4 shrink-0" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-50 leading-none">
            <AnimatedCounter value={stations.length} duration={650} />
          </div>
          <div className="text-[11px] text-teal-200/70 truncate">
            {interchangeCount} hubs · {lines.length} lines
          </div>
        </div>

        <div className="bg-[#12102B]/90 border border-amber-400/25 rounded-2xl p-4 space-y-1.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs text-amber-300">
            <span className="truncate font-medium">Active Trains</span>
            <TrainFront className="w-4 h-4 shrink-0" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-amber-200 leading-none">
            <AnimatedCounter value={metrics.activeTrains} duration={650} />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-amber-200/70">
            {metrics.activeTrains - metrics.delayedTrains} ok · {metrics.delayedTrains} late
          </div>
        </div>

        <div className="bg-[#12102B]/90 border border-violet-400/25 rounded-2xl p-4 space-y-1.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs text-violet-300">
            <span className="truncate font-medium">Passengers</span>
            <Users className="w-4 h-4 shrink-0" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-violet-100 leading-none">
            <AnimatedCounter value={totalPassengersInNetwork} duration={750} />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-violet-200/70 whitespace-nowrap">
            {(metrics.totalPassengersWaiting / 1000).toFixed(1)}k wait
          </div>
        </div>

        <div className="bg-[#12102B]/90 border border-sky-400/25 rounded-2xl p-4 space-y-1.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs text-sky-300">
            <span className="truncate font-medium">Avg Wait</span>
            <Clock className="w-4 h-4 shrink-0" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-sky-200 leading-none">
            <AnimatedCounter value={metrics.avgWaitTimeMin} decimals={2} duration={650} />
            <span className="text-xs font-normal text-sky-300/80 ml-1">m</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-sky-200/70 truncate">
            Base {metrics.baselineWaitTimeMin.toFixed(2)}m
          </div>
        </div>

        <div className="bg-[#12102B]/90 border border-emerald-400/25 rounded-2xl p-4 space-y-1.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs text-emerald-300">
            <span className="truncate font-medium">Availability</span>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-emerald-300 leading-none">
            <AnimatedCounter value={metrics.networkAvailabilityPct} decimals={1} suffix="%" duration={650} />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-emerald-200/70 truncate">
            {openConnectionsCount}/{connections.length} open
          </div>
        </div>

        <div className="bg-[#12102B]/90 border border-rose-400/25 rounded-2xl p-4 space-y-1.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs text-rose-300">
            <span className="truncate font-medium">Alerts</span>
            <ShieldAlert className="w-4 h-4 shrink-0" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-rose-300 leading-none">
            <AnimatedCounter value={criticalInfraCount + activeDisruptions.length} duration={600} />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-rose-200/70">
            {criticalInfraCount} risk · {activeDisruptions.length} live
          </div>
        </div>
      </motion.div>

      {/* Dynamic Moving Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8">
          <LiveMovingTelemetryChart
            baseLoadPct={metrics.networkLoadPct}
            baseWaitMin={metrics.avgWaitTimeMin}
            throughputPerHour={metrics.throughputPerHour}
            height={210}
            title="Live Moving Load, Flow & Wait Stream"
          />
        </div>
        <div className="lg:col-span-4">
          <LiveCorridorPulseBars lines={lineBreakdown} title="Corridor Pulse" />
        </div>
      </div>

      {/* Main Focal Row: Interactive Metro Overview Map + Passenger Demand & Wait Trajectory */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Network Overview */}
        <div className="xl:col-span-6 bg-[#12102B]/90 backdrop-blur-md border border-violet-500/25 rounded-xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-teal-200">
                Metro Network Overview
              </h2>
              <p className="text-xs text-violet-200/70">
                Click any station to inspect live telemetry
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('twin')}
              className="text-xs font-medium text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Full Map</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-h-[260px] w-full bg-[#0B0A1D] border border-violet-500/20 rounded-lg overflow-hidden flex items-center justify-center">
            <svg
              viewBox="0 -10 1020 630"
              className="w-full h-full block select-none"
              role="img"
              aria-label="Executive Interactive Metro Network Overview"
            >
              {connections.map((conn) => {
                const s1 = stationMap.get(conn.fromStationId);
                const s2 = stationMap.get(conn.toStationId);
                if (!s1 || !s2) return null;
                const line = lineMap.get(conn.lineId);
                const offset = conn.lineId === 'L4' ? 4 : conn.lineId === 'L3' ? -4 : 0;
                const isClosed = conn.operationalState === 'inactive';
                const hasDis = activeDisruptions.some(
                  (d) => d.targetType === 'connection' && d.targetId === conn.id
                );
                return (
                  <line
                    key={conn.id}
                    x1={s1.x + offset}
                    y1={s1.y + offset}
                    x2={s2.x + offset}
                    y2={s2.y + offset}
                    stroke={isClosed ? '#64748B' : hasDis ? '#EF4444' : line?.color ?? '#3B82F6'}
                    strokeWidth={hasDis ? 5 : 3.5}
                    strokeOpacity={isClosed ? 0.55 : 0.85}
                    strokeDasharray={isClosed || hasDis ? '7 5' : undefined}
                    strokeLinecap="round"
                  />
                );
              })}

              {trainDots.map(({ train, x, y, color }) => (
                <rect
                  key={train.id}
                  x={x - 6}
                  y={y - 3.5}
                  width={12}
                  height={7}
                  rx={2}
                  fill={color}
                  stroke="#0B0A1D"
                  strokeWidth={1.2}
                >
                  <title>{`${train.code}: ${train.passengerLoad}/${train.capacity} pax`}</title>
                </rect>
              ))}

              {stations.map((st) => {
                const pct = Math.round(
                  (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100
                );
                const color = nodeColorHex(st.status);
                const isBottom = st.id === 'ST-S1' || st.id === 'ST-P1';
                const nameY = isBottom ? st.y + 24 : st.y - 16;
                return (
                  <g
                    key={st.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open ${st.name} in Digital Twin (${pct}% platform load)`}
                    onClick={() => {
                      setSelectedAsset({ type: 'station', id: st.id });
                      setActiveModule('twin');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedAsset({ type: 'station', id: st.id });
                        setActiveModule('twin');
                      }
                    }}
                    className="cursor-pointer group"
                  >
                    <title>{`${st.name} (${pct}% · ${st.status})`}</title>
                    {pct >= 75 && (
                      <circle
                        cx={st.x}
                        cy={st.y}
                        r={17}
                        fill={pct >= 90 ? '#EF4444' : '#F97316'}
                        fillOpacity={0.22}
                      />
                    )}
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={st.isInterchange ? 10 : 7.5}
                      fill="#0B0A1D"
                      stroke={color}
                      strokeWidth={2.5}
                    />
                    {st.isInterchange && <circle cx={st.x} cy={st.y} r={3} fill={color} />}
                    <text
                      x={st.x}
                      y={nameY}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      stroke="#0B0A1D"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {st.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                Normal
              </span>
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-yellow-400" />
                Elevated
              </span>
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-orange-400" />
                High
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldAlert className="w-3 h-3 text-rose-400" />
                Critical
              </span>
            </div>
            <div className="font-mono tabular-nums text-slate-400">
              {lineBreakdown.map((l) => `${l.lineCode} ${l.headwayMin.toFixed(1)}m`).join(' · ')}
            </div>
          </div>
        </div>

        {/* Passenger Demand & Wait Time Chart */}
        <div className="xl:col-span-6 bg-[#12102B]/90 backdrop-blur-md border border-violet-500/25 rounded-xl p-5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-amber-200">
                Demand & Wait Trajectory
              </h2>
              <p className="text-xs text-violet-200/70">
                Load (%) vs. wait (min) · {history.length} samples
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-teal-300">
              {metrics.throughputPerHour.toLocaleString()} pax/h
            </span>
          </div>

          <div className="flex-1 min-h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 10, right: 14, left: -4, bottom: 4 }}>
                <defs>
                  <linearGradient id="execLoadGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#2DD4BF" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="execWaitGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FBBF24" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#FBBF24" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(167,139,250,0.16)" />
                <XAxis
                  dataKey="timeLabel"
                  stroke="#A78BFA"
                  tick={{ fill: '#C4B5FD', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  stroke="#2DD4BF"
                  tick={{ fill: '#99F6E4', fontSize: 11 }}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                  domain={[0, 110]}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#FBBF24"
                  tick={{ fill: '#FDE68A', fontSize: 11 }}
                  tickLine={false}
                  tickFormatter={(v) => `${v}m`}
                  domain={[0, 12]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C0A1E',
                    borderColor: 'rgba(167,139,250,0.35)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#F5F3FF',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="networkLoadPct"
                  name="Network Load (%)"
                  stroke="#2DD4BF"
                  strokeWidth={2.4}
                  fill="url(#execLoadGrad)"
                  isAnimationActive={false}
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgWaitTimeMin"
                  name="Avg Wait (min)"
                  stroke="#FBBF24"
                  strokeWidth={2.4}
                  fill="url(#execWaitGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Health Row: Station Congestion Ranking | Infrastructure Health Summary | Disruption Alerts & Predictive Risk */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Station Congestion Ranking */}
        <div className="bg-[#12102B]/90 backdrop-blur-md border border-teal-400/25 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-teal-200">
              Congestion Ranking
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('passengers')}
              className="text-xs font-medium text-teal-300 hover:text-teal-200 whitespace-nowrap"
            >
              Flow Matrix
            </button>
          </div>
          <div className="space-y-3.5">
            {topCongested.map((st, idx) => {
              const pct = Math.round(
                (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100
              );
              const barColor =
                pct >= 90
                  ? 'bg-gradient-to-r from-rose-500 to-orange-400'
                  : pct >= 75
                    ? 'bg-gradient-to-r from-orange-500 to-amber-400'
                    : pct >= 55
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                      : 'bg-gradient-to-r from-teal-400 to-emerald-400';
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
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-violet-50 group-hover:text-amber-300 transition-colors truncate">
                      {idx + 1}. {st.name}
                    </span>
                    <span className="font-mono tabular-nums text-teal-200 shrink-0">
                      {st.currentWaitingPassengers}/{st.platformCapacity} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#0B0A1D] rounded-full overflow-hidden">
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

        {/* Infrastructure Health Summary */}
        <div className="bg-[#12102B]/90 backdrop-blur-md border border-violet-400/25 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-violet-200">
              Asset Health
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('predictive')}
              className="text-xs font-medium text-violet-300 hover:text-violet-200 whitespace-nowrap"
            >
              All Assets
            </button>
          </div>
          <div className="space-y-3">
            {subsystemSummary.map((sub) => {
              const tone =
                sub.avgCond >= 80
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-300'
                  : sub.avgCond >= 68
                    ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                    : 'bg-gradient-to-r from-rose-500 to-pink-400';
              return (
                <div key={sub.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-violet-50 font-medium truncate">{sub.label}</span>
                    <span className="font-mono tabular-nums text-violet-200 shrink-0">
                      {sub.avgCond}% ·{' '}
                      <span className={sub.flagged > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                        {sub.flagged} flagged
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#0B0A1D] rounded-full overflow-hidden">
                    <div className={`h-full ${tone}`} style={{ width: `${sub.avgCond}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Disruption Alerts & Predictive Risk Overview */}
        <div className="bg-[#12102B]/90 backdrop-blur-md border border-rose-400/25 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-rose-200">
              Alerts & Risk Watchlist
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('disruptions')}
              className="text-xs font-medium text-rose-300 hover:text-rose-200 whitespace-nowrap"
            >
              Simulator
            </button>
          </div>

          {activeDisruptions.length > 0 ? (
            <div className="space-y-2">
              {activeDisruptions.slice(0, 2).map((d) => (
                <div
                  key={d.id}
                  className="bg-rose-950/25 border border-rose-500/35 rounded-lg p-2.5 text-xs space-y-0.5"
                >
                  <div className="font-medium text-rose-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{d.title}</span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-300">
                    Severity {d.severity} · -{d.speedPenaltyPct}% speed · {Math.ceil(d.remainingMin)}m left
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-emerald-950/20 border border-emerald-500/25 rounded-lg px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>No active corridor disruptions in live simulation.</span>
            </div>
          )}

          <div className="divide-y divide-slate-800/70">
            {topRisks.slice(0, 3).map((risk) => (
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
        </div>
      </div>

      {/* Decision Support Row: Adaptive Recommendations | Recent Activity | AI Advisor */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Adaptive Optimization Recommendations */}
        <div className="bg-[#12102B]/90 backdrop-blur-md border border-amber-400/25 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-amber-200">
              Adaptive Actions
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('optimization')}
              className="text-xs font-medium text-amber-300 hover:text-amber-200 whitespace-nowrap"
            >
              What-If Lab
            </button>
          </div>
          <div className="space-y-2.5">
            {topStrategies.map((st) => (
              <div
                key={st.id}
                className="bg-[#0B0A1D] border border-violet-500/20 rounded-lg p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-medium text-violet-50 leading-snug">{st.title}</div>
                    <div className="text-[11px] font-mono tabular-nums text-emerald-300">
                      -{st.estimatedWaitReductionPct}% wait · -{st.estimatedCrowdingReductionPct}% crowd
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={st.feasible === false}
                    onClick={() => {
                      toggleOptimizationStrategy(st.id);
                      notify(
                        st.applied ? 'info' : 'success',
                        st.applied ? 'Strategy reverted' : 'Strategy applied',
                        st.title
                      );
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                      st.applied
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                        : 'bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 text-[#090717]'
                    }`}
                  >
                    {st.applied && <Check className="w-3 h-3" />}
                    <span>{st.applied ? 'Active' : 'Apply'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Simulation Activity */}
        <div className="bg-[#12102B]/90 backdrop-blur-md border border-sky-400/25 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-sky-200 flex items-center gap-2">
              <History className="w-4 h-4 text-sky-300" />
              <span>Live Activity</span>
            </h2>
            <span className="font-mono tabular-nums text-[11px] text-sky-300/80">
              {activityLog.length} events
            </span>
          </div>
          <div className="divide-y divide-violet-500/15 max-h-56 overflow-y-auto pr-1">
            {activityLog.slice(0, 6).map((entry) => {
              const tone =
                entry.category === 'disruption'
                  ? 'text-rose-300'
                  : entry.category === 'optimization'
                    ? 'text-emerald-300'
                    : entry.category === 'maintenance'
                      ? 'text-amber-300'
                      : 'text-teal-300';
              return (
                <div key={entry.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-medium capitalize ${tone}`}>{entry.category}</span>
                    <span className="font-mono tabular-nums text-violet-300/70">{entry.timeLabel}</span>
                  </div>
                  <p className="text-violet-100/90 leading-snug">{entry.message}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* AI Operations Advisor */}
        <div className="bg-[#12102B]/90 backdrop-blur-md border border-fuchsia-400/30 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BrainCircuit className="w-4 h-4 text-fuchsia-300 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-aurora-amber-rose whitespace-nowrap truncate">
                  AI Advisor
                </h2>
              </div>
              <Activity className="w-4 h-4 text-fuchsia-400/60 shrink-0" />
            </div>

            {aiError && (
              <div className="p-3 rounded-lg bg-amber-950/35 border border-amber-500/40 text-xs text-amber-200 leading-relaxed">
                {aiError}
              </div>
            )}

            {!aiBriefing && !aiError && (
              <p className="text-xs text-violet-200/75 leading-relaxed">
                Instant executive briefing across {strategies.length} adaptive actions.
              </p>
            )}

            {aiBriefing && (
              <div className="space-y-2.5">
                <p className="text-xs text-violet-50 leading-relaxed">
                  {aiBriefing.executiveSummary}
                </p>
                <div className="space-y-1.5">
                  {aiBriefing.priorityActions.slice(0, 2).map((act, idx) => (
                    <div
                      key={idx}
                      className="text-xs bg-[#0B0A1D] border border-violet-500/25 rounded-lg p-2.5 space-y-0.5"
                    >
                      <div className="font-medium text-amber-300">
                        {act.priority} · {act.action}
                      </div>
                      <div className="text-violet-200/75 text-[11px]">{act.expectedImpact}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={requestAiBriefing}
            disabled={aiLoading}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 hover:brightness-110 disabled:opacity-60 text-xs font-semibold text-[#090717] transition-all whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
            <span>
              {aiLoading ? 'Generating...' : aiBriefing ? 'Refresh Briefing' : 'Generate Briefing'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
