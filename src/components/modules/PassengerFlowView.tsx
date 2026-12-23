import React, { useMemo } from 'react';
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
import { DemandPeriod } from '../../types/metro';
import { StatusLabel } from '../StatusText';

export const PassengerFlowView: React.FC = () => {
  const {
    stations,
    lines,
    odFlows,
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

  const hourlyProfile = useMemo(
    () => buildHourlyDemandProfile(stations, lines, demandMultiplier),
    [stations, lines, demandMultiplier]
  );

  const scaledOd = useMemo(
    () => computeScaledOdFlows(odFlows, demandMultiplier, metrics.simTimeMin),
    [odFlows, demandMultiplier, metrics.simTimeMin]
  );

  const sortedStations = useMemo(
    () =>
      [...stations].sort(
        (a, b) =>
          b.currentWaitingPassengers / b.platformCapacity -
          a.currentWaitingPassengers / a.platformCapacity
      ),
    [stations]
  );

  const periods: DemandPeriod[] = ['morning_peak', 'afternoon', 'evening_peak', 'off_peak'];

  return (
    <div className="space-y-6">
      {/* Demand Period, Intensity & Seed Control */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Passenger Demand Period & Transfer Behavior Model
            </h2>
            <p className="text-xs text-slate-400">
              {DEMAND_PERIOD_CONFIG[demandPeriod].description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#080D1A] border border-slate-800 rounded-lg p-1">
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
          <div className="flex items-center justify-between gap-3 bg-[#080D1A] border border-slate-800 rounded-lg px-3.5 py-2.5">
            <label htmlFor="demand-slider" className="text-xs text-slate-300 whitespace-nowrap">
              Arrival Scale: <span className="font-mono tabular-nums font-semibold text-indigo-300">{demandMultiplier.toFixed(2)}x</span>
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

          <div className="flex items-center justify-between gap-3 bg-[#080D1A] border border-slate-800 rounded-lg px-3.5 py-2.5">
            <label htmlFor="transfer-slider" className="text-xs text-slate-300 whitespace-nowrap">
              Transfer Rate: <span className="font-mono tabular-nums font-semibold text-sky-300">{transferIntensity.toFixed(2)}x</span>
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

          <div className="flex items-center justify-between gap-3 bg-[#080D1A] border border-slate-800 rounded-lg px-3.5 py-2.5">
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
              className="w-28 h-7 px-2 rounded bg-[#0F172A] border border-slate-700 text-xs font-mono tabular-nums text-slate-100 text-right focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Live Flow Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Platform Queues</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-slate-100 mt-1">
            {metrics.totalPassengersWaiting.toLocaleString()} pax
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400">
            {metrics.stationOccupancyPct.toFixed(1)}% station occupancy
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Onboard Consist Load</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-slate-100 mt-1">
            {metrics.totalPassengersOnboard.toLocaleString()} pax
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400">
            {metrics.trainUtilizationPct.toFixed(1)}% fleet utilization
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Interchange Transfers</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-sky-400 mt-1">
            {metrics.transferPassengersPerHour.toLocaleString()} /hr
          </div>
          <div className="text-[11px] text-slate-400">Cross-line interchange flow</div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Total Transported</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-emerald-400 mt-1">
            {metrics.totalPassengersTransported.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400">Completed passenger trips</div>
        </div>
      </div>

      {/* 24h Demand vs Capacity Curve */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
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
                type="monotone"
                dataKey="scheduledCapacityPax"
                name="Scheduled Capacity"
                stroke="#10B981"
                strokeWidth={2}
                fill="url(#gradCap)"
              />
              <Area
                type="monotone"
                dataKey="projectedDemandPax"
                name="Projected Demand"
                stroke="#F59E0B"
                strokeWidth={2}
                fill="url(#gradDemand)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Station Saturation & OD Matrix Split */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Station Platform Load Table */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Station Platform Queue, Entry & Interchange Flow
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B1120]">
                  <th className="py-2.5 px-4">Station</th>
                  <th className="py-2.5 px-4 text-right">Queue / Cap</th>
                  <th className="py-2.5 px-4 text-right">Entry / Exit</th>
                  <th className="py-2.5 px-4 text-right">Transfers</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {sortedStations.map((st) => {
                  const loadPct = Math.round(
                    (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100
                  );
                  return (
                    <tr
                      key={st.id}
                      onClick={() => {
                        setSelectedAsset({ type: 'station', id: st.id });
                        setActiveModule('twin');
                      }}
                      className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-200">
                        {st.name}
                        {st.shuttleReliefActive && (
                          <span className="ml-2 text-[11px] text-emerald-400">Shuttle Relief</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                        {st.currentWaitingPassengers}/{st.platformCapacity} ({loadPct}%)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400">
                        {(st.lastEntryRatePerMin ?? st.baseDemandRatePerMin).toFixed(0)} / {(st.lastExitRatePerMin ?? 0).toFixed(0)} p/m
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-sky-300">
                        {st.isInterchange ? `${(st.lastTransferRatePerMin ?? 0).toFixed(1)} p/m` : '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusLabel status={st.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Origin-Destination High-Volume Corridors */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Primary Origin–Destination Flows
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B1120]">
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
