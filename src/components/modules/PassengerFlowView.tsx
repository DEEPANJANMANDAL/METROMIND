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
import { StatusLabel } from '../StatusText';

export const PassengerFlowView: React.FC = () => {
  const {
    stations,
    lines,
    odFlows,
    demandMultiplier,
    setDemandMultiplier,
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

  return (
    <div className="space-y-6">
      {/* Demand Multiplier Control */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Passenger Demand & Crowd Sensitivity Control
          </h2>
          <p className="text-xs text-slate-400">
            Adjust network-wide arrival elasticity to stress-test platform saturation and interchange transfers.
          </p>
        </div>

        <div className="flex items-center gap-4 min-w-[260px]">
          <label htmlFor="demand-slider" className="text-xs text-slate-300 whitespace-nowrap">
            Demand Scale: <span className="font-mono tabular-nums font-semibold">{demandMultiplier.toFixed(2)}x</span>
          </label>
          <input
            id="demand-slider"
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={demandMultiplier}
            onChange={(e) => setDemandMultiplier(Number(e.target.value))}
            className="w-40 accent-indigo-500"
          />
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
              Station Platform & Dwell Telemetry
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B1120]">
                  <th className="py-2.5 px-4">Station</th>
                  <th className="py-2.5 px-4 text-right">Waiting</th>
                  <th className="py-2.5 px-4 text-right">Cap</th>
                  <th className="py-2.5 px-4 text-right">Load</th>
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
                        {st.currentWaitingPassengers}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400">
                        {st.platformCapacity}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-100">
                        {loadPct}%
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
