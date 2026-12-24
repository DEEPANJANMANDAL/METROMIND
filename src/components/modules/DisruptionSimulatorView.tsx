import React, { useEffect, useState } from 'react';
import { CheckCircle2, Play, Trash2, Zap } from 'lucide-react';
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
import { FailureMode } from '../../types/metro';

const FAILURE_MODES: { value: FailureMode; label: string }[] = [
  { value: 'signal_fault', label: 'Signal Block Interlocking Fault' },
  { value: 'traction_power_drop', label: 'Traction Power Voltage Drop' },
  { value: 'track_circuit_failure', label: 'Track Circuit Occupancy Fault' },
  { value: 'platform_closure', label: 'Platform Gate / Berth Closure' },
  { value: 'rolling_stock_stall', label: 'Disabled Consist Blocking Line' },
  { value: 'crowd_surge', label: 'Extreme Crowd Surge Saturation' },
];

export const DisruptionSimulatorView: React.FC = () => {
  const {
    stations,
    connections,
    disruptions,
    injectDisruption,
    resolveDisruption,
    cascadeResult,
    runCascadeAnalysis,
    disruptionDraft,
    clearDisruptionDraft,
  } = useMetro();

  const [targetType, setTargetType] = useState<'connection' | 'station'>('connection');
  const [targetId, setTargetId] = useState<string>('C-L1-3');
  const [failureMode, setFailureMode] = useState<FailureMode>('signal_fault');
  const [severity, setSeverity] = useState<1 | 2 | 3>(2);
  const [durationMin, setDurationMin] = useState<number>(45);

  useEffect(() => {
    if (!disruptionDraft) return;
    setTargetType(disruptionDraft.targetType);
    setTargetId(disruptionDraft.targetId);
    setFailureMode(disruptionDraft.failureMode);
    setSeverity(disruptionDraft.severity);
    setDurationMin(disruptionDraft.durationMin);
    clearDisruptionDraft();
  }, [disruptionDraft, clearDisruptionDraft]);

  const stationNameMap = new Map(stations.map((s) => [s.id, s.name]));
  const activeDisruptions = disruptions.filter((d) => d.active);

  const handleTypeSwitch = (nextType: 'connection' | 'station') => {
    setTargetType(nextType);
    setTargetId(nextType === 'connection' ? connections[0]?.id ?? '' : stations[0]?.id ?? '');
  };

  const handleAnalyzeOnly = (e: React.FormEvent) => {
    e.preventDefault();
    runCascadeAnalysis({ targetType, targetId, failureMode, severity, durationMin });
  };

  const handleInjectIntoSim = () => {
    injectDisruption({ targetType, targetId, failureMode, severity, durationMin });
  };

  return (
    <div className="space-y-6">
      {/* Configuration + Active Incidents Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Disruption Injection Form */}
        <form
          onSubmit={handleAnalyzeOnly}
          className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Incident Injection & Cascading Impact Simulator
            </h2>
            <p className="text-xs text-slate-400">
              Model infrastructure failures or platform surges and compute graph-hop delay propagation across interchanges.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Target Asset Type
              </label>
              <div className="flex items-center bg-[#080D1A] border border-slate-800 rounded-lg p-1 gap-1">
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('connection')}
                  className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    targetType === 'connection'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Track Corridor
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('station')}
                  className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    targetType === 'station'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Station
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="dis-target" className="block text-xs font-medium text-slate-300 mb-1.5">
                Target Location
              </label>
              <select
                id="dis-target"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {targetType === 'connection'
                  ? connections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}: {stationNameMap.get(c.fromStationId)} ↔ {stationNameMap.get(c.toStationId)}
                      </option>
                    ))
                  : stations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code}: {s.name}
                      </option>
                    ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="dis-mode" className="block text-xs font-medium text-slate-300 mb-1.5">
                Failure Mode
              </label>
              <select
                id="dis-mode"
                value={failureMode}
                onChange={(e) => setFailureMode(e.target.value as FailureMode)}
                className="w-full h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {FAILURE_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dis-severity" className="block text-xs font-medium text-slate-300 mb-1.5">
                Severity Level
              </label>
              <select
                id="dis-severity"
                value={severity}
                onChange={(e) => setSeverity(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value={1}>Level 1 — Minor Degradation</option>
                <option value={2}>Level 2 — Major Slowdown</option>
                <option value={3}>Level 3 — Severe Blockage</option>
              </select>
            </div>

            <div>
              <label htmlFor="dis-duration" className="block text-xs font-medium text-slate-300 mb-1.5">
                Duration ({durationMin} min)
              </label>
              <input
                id="dis-duration"
                type="range"
                min={15}
                max={90}
                step={5}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full mt-2 accent-indigo-500"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-100 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Cascading Analysis</span>
            </button>
            <button
              type="button"
              onClick={handleInjectIntoSim}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Inject Into Live Simulation</span>
            </button>
          </div>
        </form>

        {/* Active Live Disruptions */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Active Simulated Incidents
            </h2>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              {activeDisruptions.length} active
            </span>
          </div>

          {activeDisruptions.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
              <div className="text-xs text-slate-300">No active disruptions in the live simulation.</div>
              <div className="text-[11px] text-slate-500">
                Use the panel on the left to inject an incident or run a hypothetical cascade.
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {activeDisruptions.map((d) => (
                <div
                  key={d.id}
                  className="bg-[#080D1A] border border-rose-500/30 rounded-lg p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-medium text-rose-300">{d.title}</div>
                    <button
                      type="button"
                      onClick={() => resolveDisruption(d.id)}
                      aria-label={`Clear ${d.title}`}
                      className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Sev {d.severity} · -{d.speedPenaltyPct}% speed · {Math.ceil(d.remainingMin)}m left
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cascading Result Output */}
      {cascadeResult && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Affected Stations</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100 mt-1">
                {cascadeResult.affectedStationsCount}
              </div>
              <div className="text-xs text-slate-400 mt-0.5 truncate">{cascadeResult.targetName}</div>
            </div>
            <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Max Station Delay</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-amber-300 mt-1">
                +{cascadeResult.maxStationDelayMin.toFixed(1)} min
              </div>
              <div className="text-xs text-slate-400 mt-0.5">At incident locus</div>
            </div>
            <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Peak Network Load</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-rose-300 mt-1">
                {cascadeResult.peakNetworkLoadPct.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Projected saturation peak</div>
            </div>
            <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Passenger-Hours Lost</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100 mt-1">
                {cascadeResult.totalPassengerHoursLost.toLocaleString()}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Cumulative cascade penalty</div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  90-Minute Disruption Buildup & Recovery Curve
                </h3>
                <p className="text-xs text-slate-400">
                  Projected average network delay (min) and saturation (%) over recovery window
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={cascadeResult.timeline}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="label" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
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
                      dataKey="avgLoadPct"
                      name="Avg Network Load (%)"
                      stroke="#F59E0B"
                      fill="#F59E0B"
                      fillOpacity={0.18}
                    />
                    <Area
                      type="monotone"
                      dataKey="networkDelayMin"
                      name="Avg Network Delay (min)"
                      stroke="#EF4444"
                      fill="#EF4444"
                      fillOpacity={0.22}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800/80">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Cascading Station Spillover Matrix
                </h3>
              </div>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B1120]">
                      <th className="py-2 px-4">Station</th>
                      <th className="py-2 px-3 text-right">Hop</th>
                      <th className="py-2 px-3 text-right">Added Delay</th>
                      <th className="py-2 px-3 text-right">Proj. Load</th>
                      <th className="py-2 px-4">Cascade Mechanism</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {cascadeResult.stationImpacts.map((imp) => (
                      <tr key={imp.stationId} className="hover:bg-slate-800/40">
                        <td className="py-2 px-4 font-medium text-slate-200">{imp.stationName}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-400">
                          {imp.hopDistance}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-300">
                          +{imp.addedDelayMin.toFixed(1)}m
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-100">
                          {imp.projectedLoadPct}%
                        </td>
                        <td className="py-2 px-4 text-slate-400">{imp.cascadeMechanism}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
