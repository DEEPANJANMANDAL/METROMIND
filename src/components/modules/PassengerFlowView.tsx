import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Clock,
  Flame,
  TrainFront,
  Users,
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
import {
  buildHourlyDemandProfile,
  computeScaledOdFlows,
} from '../../engine/analyticsEngine';
import { DEMAND_PERIOD_CONFIG } from '../../engine/simulationEngine';
import { CrowdingTier, DemandPeriod } from '../../types/metro';
import { StatusLabel } from '../StatusText';

function tierColorHex(tier: CrowdingTier): string {
  switch (tier) {
    case 'Critical Overcrowding':
      return '#EF4444';
    case 'High Congestion':
      return '#F97316';
    case 'Elevated':
      return '#FACC15';
    case 'Normal':
    default:
      return '#10B981';
  }
}

function tierBadgeClass(tier: CrowdingTier): string {
  switch (tier) {
    case 'Critical Overcrowding':
      return 'text-rose-300 bg-rose-500/15 border-rose-500/40';
    case 'High Congestion':
      return 'text-orange-300 bg-orange-500/15 border-orange-500/40';
    case 'Elevated':
      return 'text-yellow-300 bg-yellow-500/15 border-yellow-500/40';
    case 'Normal':
    default:
      return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40';
  }
}

export const PassengerFlowView: React.FC = () => {
  const {
    stations,
    connections,
    lines,
    trains,
    odFlows,
    stationFlowMetrics,
    demandMultiplier,
    setDemandMultiplier,
    demandPeriod,
    setDemandPeriod,
    transferIntensity,
    setTransferIntensity,
    scenarioSeed,
    setScenarioSeed,
    metrics,
    setSelectedAsset,
    setActiveModule,
  } = useMetro();

  const [selectedStationId, setSelectedStationId] = useState<string>('ST-MX');
  const [tierFilter, setTierFilter] = useState<'ALL' | CrowdingTier>('ALL');

  const stationMap = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const lineMap = useMemo(() => new Map(lines.map((l) => [l.id, l])), [lines]);
  const flowMap = useMemo(
    () => new Map(stationFlowMetrics.map((f) => [f.stationId, f])),
    [stationFlowMetrics]
  );

  const hourlyProfile = useMemo(
    () => buildHourlyDemandProfile(stations, lines, demandMultiplier),
    [stations, lines, demandMultiplier]
  );

  const scaledOd = useMemo(
    () => computeScaledOdFlows(odFlows, demandMultiplier, metrics.simTimeMin),
    [odFlows, demandMultiplier, metrics.simTimeMin]
  );

  const sortedFlowMetrics = useMemo(() => {
    const filtered =
      tierFilter === 'ALL'
        ? stationFlowMetrics
        : stationFlowMetrics.filter((m) => m.crowdingTier === tierFilter);
    return [...filtered].sort((a, b) => b.utilizationPct - a.utilizationPct);
  }, [stationFlowMetrics, tierFilter]);

  const tierCounts = useMemo(() => {
    const counts: Record<CrowdingTier, number> = {
      Normal: 0,
      Elevated: 0,
      'High Congestion': 0,
      'Critical Overcrowding': 0,
    };
    for (const m of stationFlowMetrics) {
      counts[m.crowdingTier] += 1;
    }
    return counts;
  }, [stationFlowMetrics]);

  const selectedFlow =
    flowMap.get(selectedStationId) ??
    sortedFlowMetrics[0] ??
    stationFlowMetrics[0];
  const selectedStation = selectedFlow ? stationMap.get(selectedFlow.stationId) : undefined;
  const servingTrains = useMemo(() => {
    if (!selectedStation) return [];
    return trains.filter(
      (t) =>
        t.status !== 'out_of_service' &&
        (selectedStation.lineIds.includes(t.lineId) ||
          t.routeStationIds[t.currentSegmentIndex] === selectedStation.id)
    );
  }, [selectedStation, trains]);

  const periods: DemandPeriod[] = ['morning_peak', 'afternoon', 'evening_peak', 'off_peak'];

  return (
    <div className="space-y-6">
      {/* Demand Period, Intensity & Seed Control */}
      <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Passenger Demand Period & Transfer Behavior Model
            </h2>
            <p className="text-xs text-slate-400">
              {DEMAND_PERIOD_CONFIG[demandPeriod].description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#080E1C] border border-slate-800 rounded-lg p-1">
            {periods.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setDemandPeriod(p)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  demandPeriod === p
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {DEMAND_PERIOD_CONFIG[p].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between gap-3 bg-[#080E1C] border border-slate-800 rounded-lg px-3.5 py-2.5">
            <label htmlFor="demand-slider" className="text-xs text-slate-300 whitespace-nowrap">
              Arrival Scale:{' '}
              <span className="font-mono tabular-nums font-semibold text-indigo-300">
                {demandMultiplier.toFixed(2)}x
              </span>
            </label>
            <input
              id="demand-slider"
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={demandMultiplier}
              onChange={(e) => setDemandMultiplier(Number(e.target.value))}
              className="w-32 accent-indigo-500"
            />
          </div>

          <div className="flex items-center justify-between gap-3 bg-[#080E1C] border border-slate-800 rounded-lg px-3.5 py-2.5">
            <label htmlFor="transfer-slider" className="text-xs text-slate-300 whitespace-nowrap">
              Transfer Rate:{' '}
              <span className="font-mono tabular-nums font-semibold text-sky-300">
                {transferIntensity.toFixed(2)}x
              </span>
            </label>
            <input
              id="transfer-slider"
              type="range"
              min={0.5}
              max={1.6}
              step={0.05}
              value={transferIntensity}
              onChange={(e) => setTransferIntensity(Number(e.target.value))}
              className="w-32 accent-sky-500"
            />
          </div>

          <div className="flex items-center justify-between gap-3 bg-[#080E1C] border border-slate-800 rounded-lg px-3.5 py-2.5">
            <label htmlFor="seed-input" className="text-xs text-slate-300 whitespace-nowrap">
              Deterministic Seed
            </label>
            <input
              id="seed-input"
              type="number"
              min={1}
              max={9999999}
              value={scenarioSeed}
              onChange={(e) => setScenarioSeed(Number(e.target.value) || 202604)}
              className="w-28 h-7 px-2 rounded bg-[#0F1729] border border-slate-700 text-xs font-mono tabular-nums text-slate-100 text-right focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Live Flow Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Platform Queues</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-slate-100 mt-1">
            {metrics.totalPassengersWaiting.toLocaleString()} pax
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400">
            {metrics.stationOccupancyPct.toFixed(1)}% station occupancy
          </div>
        </div>
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Onboard Consist Load</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-slate-100 mt-1">
            {metrics.totalPassengersOnboard.toLocaleString()} pax
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400">
            {metrics.trainUtilizationPct.toFixed(1)}% fleet utilization
          </div>
        </div>
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Interchange Transfers</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-sky-400 mt-1">
            {metrics.transferPassengersPerHour.toLocaleString()} /hr
          </div>
          <div className="text-[11px] text-slate-400">Cross-line interchange flow</div>
        </div>
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Total Transported</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-emerald-400 mt-1">
            {metrics.totalPassengersTransported.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400">Completed passenger trips</div>
        </div>
      </div>

      {/* Interactive Network Crowding Heatmap + Station Flow Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-400" />
                <span>Interactive Network Crowding Heatmap</span>
              </h2>
              <p className="text-xs text-slate-400">
                Click any station node to inspect passenger density, wait time, boarding/alighting balance, and serving train occupancy.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {(
                ['ALL', 'Normal', 'Elevated', 'High Congestion', 'Critical Overcrowding'] as const
              ).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTierFilter(tier)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    tierFilter === tier
                      ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                      : 'bg-[#080E1C] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tier === 'ALL' ? `All (${stationFlowMetrics.length})` : `${tier} (${tierCounts[tier]})`}
                </button>
              ))}
            </div>
          </div>

          <div className="w-full bg-[#080E1C] border border-slate-800/80 rounded-lg overflow-hidden">
            <svg
              viewBox="0 -10 1020 630"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Interactive Station Crowding Density Heatmap"
            >
              <defs>
                <radialGradient id="heatCrit" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#EF4444" stopOpacity="0.58" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="heatHigh" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#F97316" stopOpacity="0.48" />
                  <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="heatElev" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FACC15" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="heatNorm" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Corridor lines weighted by load factor */}
              {connections.map((conn) => {
                const s1 = stationMap.get(conn.fromStationId);
                const s2 = stationMap.get(conn.toStationId);
                if (!s1 || !s2) return null;
                const line = lineMap.get(conn.lineId);
                const offset = conn.lineId === 'L4' ? 4 : conn.lineId === 'L3' ? -4 : 0;
                const isClosed = conn.operationalState === 'inactive';
                return (
                  <line
                    key={conn.id}
                    x1={s1.x + offset}
                    y1={s1.y + offset}
                    x2={s2.x + offset}
                    y2={s2.y + offset}
                    stroke={isClosed ? '#64748B' : line?.color ?? '#38BDF8'}
                    strokeOpacity={isClosed ? 0.45 : 0.42 + (conn.loadFactorPct / 100) * 0.45}
                    strokeWidth={isClosed ? 3 : 3 + (conn.loadFactorPct / 100) * 3}
                    strokeDasharray={isClosed ? '6 5' : undefined}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Thermal crowding halos + clickable station nodes */}
              {stations.map((st) => {
                const flow = flowMap.get(st.id);
                if (!flow) return null;
                const color = tierColorHex(flow.crowdingTier);
                const isSelected = selectedFlow?.stationId === st.id;
                const dimmed = tierFilter !== 'ALL' && flow.crowdingTier !== tierFilter;
                const haloR = Math.min(72, Math.max(24, 20 + flow.utilizationPct * 0.44));
                const haloFill =
                  flow.crowdingTier === 'Critical Overcrowding'
                    ? 'url(#heatCrit)'
                    : flow.crowdingTier === 'High Congestion'
                      ? 'url(#heatHigh)'
                      : flow.crowdingTier === 'Elevated'
                        ? 'url(#heatElev)'
                        : 'url(#heatNorm)';
                const isBottom = st.id === 'ST-S1' || st.id === 'ST-P1';
                const nameY = isBottom ? st.y + 24 : st.y - 18;
                const subY = isBottom ? st.y + 37 : st.y + 24;

                return (
                  <g
                    key={st.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspect crowding at ${st.name}: ${flow.utilizationPct}% capacity, ${flow.crowdingTier}`}
                    onClick={() => setSelectedStationId(st.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedStationId(st.id);
                      }
                    }}
                    style={{ opacity: dimmed ? 0.25 : 1 }}
                    className="cursor-pointer transition-opacity"
                  >
                    <title>
                      {`${st.name} (${st.code}) · ${flow.waitingPassengers}/${flow.platformCapacity} pax (${flow.utilizationPct}%) · ${flow.crowdingTier}`}
                    </title>
                    <circle cx={st.x} cy={st.y} r={haloR} fill={haloFill} />
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={st.isInterchange ? 12 : 9}
                      fill="#080E1C"
                      stroke={isSelected ? '#FFFFFF' : color}
                      strokeWidth={isSelected ? 3.5 : 2.5}
                    />
                    <circle cx={st.x} cy={st.y} r={4} fill={color} />
                    <text
                      x={st.x}
                      y={nameY}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      stroke="#080E1C"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {st.name}
                    </text>
                    <text
                      x={st.x}
                      y={subY}
                      textAnchor="middle"
                      fill={color}
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                      stroke="#080E1C"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {`${flow.utilizationPct.toFixed(0)}% · ${flow.waitingPassengers} pax`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Normal (&lt;55%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
              Elevated (55–74%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
              High Congestion (75–89%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              Critical Overcrowding (≥90%)
            </span>
          </div>
        </div>

        {/* Selected Station Passenger Flow Inspector */}
        {selectedFlow && selectedStation && (
          <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-indigo-400">
                    STATION FLOW · {selectedFlow.stationCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-medium ${tierBadgeClass(selectedFlow.crowdingTier)}`}
                  >
                    {selectedFlow.crowdingTier}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  {selectedFlow.stationName}
                </h3>
                <p className="text-xs text-slate-400">
                  {selectedStation.zone} · Lines {selectedFlow.lineIds.join(', ')}
                  {selectedFlow.isInterchange ? ' · Interchange Transfer Hub' : ''}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Waiting Queue</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedFlow.waitingPassengers} / {selectedFlow.platformCapacity}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400">
                    {selectedFlow.utilizationPct.toFixed(1)}% utilization
                  </div>
                </div>
                <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Passenger Density</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-amber-300 mt-0.5">
                    {selectedFlow.densityPaxPer100Sqm.toFixed(1)} pax/100m²
                  </div>
                  <div className="text-[11px] text-slate-400">Concourse cap {selectedFlow.concourseCapacity}</div>
                </div>
                <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-sky-400" />
                    <span>Est. Wait Time</span>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedFlow.estimatedWaitMin.toFixed(2)} min
                  </div>
                </div>
                <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Activity className="w-3 h-3 text-emerald-400" />
                    <span>Station Throughput</span>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-emerald-400 mt-0.5">
                    {selectedFlow.throughputPaxPerHour.toLocaleString()} pax/h
                  </div>
                </div>
              </div>

              <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3 space-y-2 text-xs">
                <div className="font-medium text-slate-200 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Flow Rates (per minute)</span>
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 font-mono tabular-nums text-[11px]">
                  <span className="text-slate-400">Arrivals:</span>
                  <span className="text-right text-slate-200">
                    {selectedFlow.arrivalRatePerMin.toFixed(1)} pax/m
                  </span>
                  <span className="text-slate-400">Boarding:</span>
                  <span className="text-right text-emerald-300">
                    {selectedFlow.boardingRatePerMin.toFixed(1)} pax/m
                  </span>
                  <span className="text-slate-400">Alighting:</span>
                  <span className="text-right text-sky-300">
                    {selectedFlow.alightingRatePerMin.toFixed(1)} pax/m
                  </span>
                  <span className="text-slate-400">Transfers:</span>
                  <span className="text-right text-indigo-300">
                    {selectedFlow.isInterchange
                      ? `${selectedFlow.transferRatePerMin.toFixed(1)} pax/m`
                      : 'Non-Interchange'}
                  </span>
                </div>
              </div>

              <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200 flex items-center gap-1.5">
                    <TrainFront className="w-3.5 h-3.5 text-sky-400" />
                    <span>Serving Train Occupancy</span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-100">
                    {selectedFlow.avgServingTrainOccupancyPct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {servingTrains.slice(0, 4).map((tr) => (
                    <span
                      key={tr.id}
                      className="px-2 py-0.5 rounded bg-[#0F1729] border border-slate-800 text-[11px] font-mono tabular-nums text-slate-300"
                    >
                      {tr.code}: {Math.round((tr.passengerLoad / Math.max(1, tr.capacity)) * 100)}%
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedAsset({ type: 'station', id: selectedFlow.stationId });
                setActiveModule('twin');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-100 transition-colors"
            >
              <span>Inspect in Network Digital Twin</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 24h Demand vs Capacity Curve */}
      <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Hourly Network Demand vs. Scheduled Line Capacity
            </h2>
            <p className="text-xs text-slate-400">
              Bimodal commuter demand curve scaled by active headways and {demandMultiplier.toFixed(2)}x multiplier
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
              Projected Demand (pax/h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
              Scheduled Capacity (pax/h)
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={hourlyProfile} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gradDemand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradCap" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis
                dataKey="hourLabel"
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                tickLine={false}
              />
              <YAxis
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                tickLine={false}
                tickFormatter={(v) => (Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(0)}k` : `${v}`)}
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
              <Area
                type="monotone"
                dataKey="scheduledCapacityPax"
                name="Scheduled Capacity"
                stroke="#10B981"
                strokeWidth={2}
                fill="url(#gradCap)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="projectedDemandPax"
                name="Projected Demand"
                stroke="#F59E0B"
                strokeWidth={2}
                fill="url(#gradDemand)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Station Saturation & OD Matrix Split */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Station Platform Load & Density Breakdown */}
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Station-Wise Crowding, Density & Wait Breakdown
            </h2>
            <span className="text-[11px] text-slate-400">Click row to focus heatmap</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0A1020]">
                  <th className="py-2.5 px-4">Station</th>
                  <th className="py-2.5 px-3 text-right">Queue / Cap</th>
                  <th className="py-2.5 px-3 text-right">Wait</th>
                  <th className="py-2.5 px-3 text-right">Train Occ.</th>
                  <th className="py-2.5 px-3 text-right">Throughput</th>
                  <th className="py-2.5 px-4">Congestion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {sortedFlowMetrics.map((m) => (
                  <tr
                    key={m.stationId}
                    onClick={() => setSelectedStationId(m.stationId)}
                    className={`hover:bg-slate-800/40 cursor-pointer transition-colors ${
                      selectedFlow?.stationId === m.stationId ? 'bg-indigo-950/25' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-200">
                      <div>{m.stationName}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        {m.densityPaxPer100Sqm.toFixed(0)} pax/100m² · {m.isInterchange ? `${m.transferRatePerMin.toFixed(1)} xfer/m` : 'Direct'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {m.waitingPassengers}/{m.platformCapacity} ({m.utilizationPct.toFixed(0)}%)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-300">
                      {m.estimatedWaitMin.toFixed(1)}m
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {m.avgServingTrainOccupancyPct.toFixed(0)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-400">
                      {m.throughputPaxPerHour.toLocaleString()}/h
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusLabel status={m.status} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Origin-Destination High-Volume Corridors */}
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Primary Origin–Destination Flows
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0A1020]">
                  <th className="py-2.5 px-4">Corridor</th>
                  <th className="py-2.5 px-4">Line</th>
                  <th className="py-2.5 px-4 text-right">Volume (pax/h)</th>
                  <th className="py-2.5 px-4 text-right">Saturation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {scaledOd.map((flow) => (
                  <tr key={flow.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-200">
                      {flow.corridorName}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-400">
                      {flow.primaryLineId}
                      {flow.transferStationId ? ' · Transfer' : ''}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-100">
                      {flow.liveHourlyVolume.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {flow.congestionIndexPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
