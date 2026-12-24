import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  GitBranch,
  History,
  Layers,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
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
import { useMetro } from '../../context/MetroContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { DisruptionInput, getFailureModePenalties } from '../../engine/disruptionEngine';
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
    runMultiCascadeAnalysis,
    launchWhatIfFromDisruption,
    disruptionDraft,
    clearDisruptionDraft,
  } = useMetro();
  const { notify } = useUiFeedback();

  const [targetType, setTargetType] = useState<'connection' | 'station'>('connection');
  const [targetId, setTargetId] = useState<string>('C-L1-3');
  const [failureMode, setFailureMode] = useState<FailureMode>('signal_fault');
  const [severity, setSeverity] = useState<1 | 2 | 3>(2);
  const [durationMin, setDurationMin] = useState<number>(45);
  const [queuedIncidents, setQueuedIncidents] = useState<DisruptionInput[]>([]);
  const [replayVisibleCount, setReplayVisibleCount] = useState<number>(0);
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);

  useEffect(() => {
    if (!disruptionDraft) return;
    setTargetType(disruptionDraft.targetType);
    setTargetId(disruptionDraft.targetId);
    setFailureMode(disruptionDraft.failureMode);
    setSeverity(disruptionDraft.severity);
    setDurationMin(disruptionDraft.durationMin);
    clearDisruptionDraft();
  }, [disruptionDraft, clearDisruptionDraft]);

  useEffect(() => {
    if (!replayPlaying) return;
    const timer = window.setInterval(() => {
      setReplayVisibleCount((prev) => {
        if (prev >= 5) {
          setReplayPlaying(false);
          return 5;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [replayPlaying]);

  const stationMap = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const connectionMap = useMemo(
    () => new Map(connections.map((c) => [c.id, c])),
    [connections]
  );
  const activeDisruptions = disruptions.filter((d) => d.active);

  const describeInput = (inp: DisruptionInput) => {
    const pen = getFailureModePenalties(inp.failureMode, inp.severity);
    if (inp.targetType === 'station') {
      return `${pen.label} @ ${stationMap.get(inp.targetId)?.name ?? inp.targetId}`;
    }
    const c = connectionMap.get(inp.targetId);
    const label = c
      ? `${stationMap.get(c.fromStationId)?.code ?? c.fromStationId}↔${stationMap.get(c.toStationId)?.code ?? c.toStationId}`
      : inp.targetId;
    return `${pen.label} @ ${label}`;
  };

  const handleTypeSwitch = (nextType: 'connection' | 'station') => {
    setTargetType(nextType);
    setTargetId(nextType === 'connection' ? connections[0]?.id ?? '' : stations[0]?.id ?? '');
  };

  const handleAnalyzeOnly = (e: React.FormEvent) => {
    e.preventDefault();
    const list =
      queuedIncidents.length > 0
        ? queuedIncidents
        : [{ targetType, targetId, failureMode, severity, durationMin }];
    runMultiCascadeAnalysis(list);
    notify(
      'info',
      'Cascade analysis updated',
      `Evaluated ${list.length} ${list.length === 1 ? 'incident' : 'simultaneous incidents'} across the network.`
    );
  };

  const handleAddToMultiQueue = () => {
    const nextItem: DisruptionInput = {
      targetType,
      targetId,
      failureMode,
      severity,
      durationMin,
    };
    const nextList = [...queuedIncidents, nextItem];
    setQueuedIncidents(nextList);
    runMultiCascadeAnalysis(nextList);
    notify('info', 'Added to simultaneous queue', describeInput(nextItem));
  };

  const handleLoadCompoundPreset = () => {
    const compound: DisruptionInput[] = [
      {
        targetType: 'connection',
        targetId: 'C-L1-3',
        failureMode: 'traction_power_drop',
        severity: 3,
        durationMin: 40,
      },
      {
        targetType: 'station',
        targetId: 'ST-MX',
        failureMode: 'crowd_surge',
        severity: 2,
        durationMin: 35,
      },
      {
        targetType: 'connection',
        targetId: 'C-L2-2',
        failureMode: 'signal_fault',
        severity: 2,
        durationMin: 30,
      },
    ];
    setQueuedIncidents(compound);
    runMultiCascadeAnalysis(compound);
    notify('warning', 'Compound preset staged', 'Loaded 3 simultaneous disruptions into the cascade simulator.');
  };

  const handleInjectIntoSim = () => {
    const list =
      queuedIncidents.length > 0
        ? queuedIncidents
        : [{ targetType, targetId, failureMode, severity, durationMin }];
    for (const item of list) {
      injectDisruption(item);
    }
    if (list.length > 1) {
      runMultiCascadeAnalysis(list);
    }
    notify(
      'warning',
      `${list.length === 1 ? 'Disruption' : `${list.length} disruptions`} injected`,
      'Live digital twin state updated with simulated fault penalties.'
    );
  };

  const impactByStationId = useMemo(() => {
    const map = new Map<string, { hopDistance: number; addedDelayMin: number; projectedLoadPct: number }>();
    if (!cascadeResult) return map;
    for (const imp of cascadeResult.stationImpacts) {
      map.set(imp.stationId, imp);
    }
    return map;
  }, [cascadeResult]);

  const edgeImpactByConnId = useMemo(() => {
    const map = new Map<string, { hopLevel: number; severityScore: number }>();
    if (!cascadeResult?.affectedEdges) return map;
    for (const edge of cascadeResult.affectedEdges) {
      map.set(edge.connectionId, edge);
    }
    return map;
  }, [cascadeResult]);

  const replayStages = useMemo(() => {
    if (!cascadeResult) return [];
    const primary = cascadeResult.stationImpacts[0];
    const secondary = cascadeResult.stationImpacts[1];
    const modeLabel = FAILURE_MODES.find((m) => m.value === failureMode)?.label ?? 'Corridor Fault';
    return [
      {
        id: 'detect',
        offset: 'T+00m',
        phase: 'Anomaly Detection',
        tone: 'text-amber-300 border-amber-500/35 bg-amber-950/20',
        title: `Automated telemetry alert on ${cascadeResult.targetName}`,
        detail: `${modeLabel} triggered threshold breach (severity ${severity}).`,
        link: `Root Cause -> Severity ${severity} Fault`,
      },
      {
        id: 'hold',
        offset: 'T+03m',
        phase: 'Speed Limit / Consist Hold',
        tone: 'text-rose-300 border-rose-500/35 bg-rose-950/20',
        title: `Control applied protective headway hold (-${cascadeResult.trainAvailabilityPenaltyPct ?? 18}% fleet avail.)`,
        detail: primary
          ? `Hop-0 station ${primary.stationName} absorbed +${primary.addedDelayMin.toFixed(1)} min immediate delay.`
          : 'Adjacent consists throttled to safe spacing.',
        link: `Affected Service -> Hop-0 Locus`,
      },
      {
        id: 'spillover',
        offset: 'T+11m',
        phase: 'Transfer Spillover Wave',
        tone: 'text-orange-300 border-orange-500/35 bg-orange-950/20',
        title: `Queue spillover (+${cascadeResult.transferSpilloverPct ?? 24}%) propagates to ${cascadeResult.affectedStationsCount} stations`,
        detail: secondary
          ? `${secondary.stationName} reached ${secondary.projectedLoadPct}% projected load via ${secondary.cascadeMechanism}.`
          : 'Interchange platforms absorb rerouted rider demand.',
        link: `Network Impact -> Peak Load ${cascadeResult.peakNetworkLoadPct.toFixed(0)}%`,
      },
      {
        id: 'rca',
        offset: 'T+16m',
        phase: 'Root-Cause Diagnosis',
        tone: 'text-cyan-300 border-cyan-500/35 bg-cyan-950/20',
        title: `Causal chain linked ${cascadeResult.incidentCount ?? 1} fault locus to ${cascadeResult.throughputDropPct ?? 22}% throughput loss`,
        detail: `Projected recovery under fixed plan is ~${cascadeResult.estimatedRecoveryMin ?? cascadeResult.durationMin + 20} min (${cascadeResult.totalPassengerHoursLost.toLocaleString()} pax-hrs lost).`,
        link: `Diagnosis -> Verified Simulation Trace`,
      },
      {
        id: 'mitigate',
        offset: 'T+18m',
        phase: 'Adaptive Recommendation',
        tone: 'text-emerald-300 border-emerald-500/35 bg-emerald-950/20',
        title: 'Deploy spare consist headway compression & interchange crowd metering',
        detail: 'Recommended plan reduces peak wait build-up and speeds post-fault stabilization.',
        link: 'Next Action -> Open What-If Comparison',
      },
    ];
  }, [cascadeResult, failureMode, severity]);

  const handleStartReplay = () => {
    setReplayVisibleCount(1);
    setReplayPlaying(true);
    notify('info', 'Incident replay started', 'Stepping through recorded 5-stage operational sequence.');
  };

  return (
    <div className="space-y-6">
      {/* Configuration + Multi-Incident Queue & Active Incidents Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Disruption Injection Form */}
        <form
          onSubmit={handleAnalyzeOnly}
          className="xl:col-span-2 bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Single & Simultaneous Multi-Disruption Simulator
              </h2>
              <p className="text-xs text-slate-400">
                Inject individual faults or stage simultaneous incidents to trace network-wide cascading delays and recovery curves.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadCompoundPreset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-medium text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Load 3-Incident Compound Cascade</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Target Asset Type
              </label>
              <div className="flex items-center bg-[#080E1C] border border-slate-800 rounded-lg p-1 gap-1">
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
                className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {targetType === 'connection'
                  ? connections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}: {stationMap.get(c.fromStationId)?.name} ↔ {stationMap.get(c.toStationId)?.name}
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
                className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                className="w-full h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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

          {queuedIncidents.length > 0 && (
            <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">
                  Queued Simultaneous Incidents ({queuedIncidents.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setQueuedIncidents([]);
                    runCascadeAnalysis({ targetType, targetId, failureMode, severity, durationMin });
                  }}
                  className="text-[11px] text-slate-400 hover:text-slate-200"
                >
                  Clear Queue
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {queuedIncidents.map((q, idx) => (
                  <span
                    key={`${q.targetId}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0F1729] border border-slate-700 text-[11px] text-slate-200"
                  >
                    <span>
                      {describeInput(q)} · Sev {q.severity} ({q.durationMin}m)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = queuedIncidents.filter((_, i) => i !== idx);
                        setQueuedIncidents(next);
                        if (next.length > 0) runMultiCascadeAnalysis(next);
                      }}
                      aria-label="Remove queued incident"
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleAddToMultiQueue}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add to Simultaneous Queue</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {queuedIncidents.length > 1
                  ? `Analyze ${queuedIncidents.length}-Incident Cascade`
                  : 'Run Cascading Analysis'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleInjectIntoSim}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Inject Into Live Simulation</span>
            </button>
            <button
              type="button"
              onClick={() =>
                launchWhatIfFromDisruption(
                  queuedIncidents.length > 0
                    ? queuedIncidents
                    : [{ targetType, targetId, failureMode, severity, durationMin }]
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-medium text-emerald-300 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Simulate Adaptive Plan Response</span>
            </button>
          </div>
        </form>

        {/* Active Live Disruptions */}
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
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
              <div className="text-xs text-slate-300">
                No active disruptions in the live simulation.
              </div>
              <div className="text-[11px] text-slate-500">
                Stage single or simultaneous incidents on the left to evaluate downstream cascading ripples.
              </div>
            </div>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {activeDisruptions.map((d) => (
                <div
                  key={d.id}
                  className="bg-[#080E1C] border border-rose-500/30 rounded-lg p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-medium text-rose-300">{d.title}</div>
                    <button
                      type="button"
                      onClick={() => {
                        resolveDisruption(d.id);
                        notify('success', 'Incident cleared', `Resolved "${d.title}" in the live simulation.`);
                      }}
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
          {/* Systemic Impact Scorecard */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Affected Stations</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-slate-100 mt-1">
                {cascadeResult.affectedStationsCount} / {stations.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                {cascadeResult.incidentCount ?? 1} incident locus
              </div>
            </div>
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Max Station Delay</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-amber-300 mt-1">
                +{cascadeResult.maxStationDelayMin.toFixed(1)} min
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Peak hop-0 penalty</div>
            </div>
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Train Availability Drop</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-orange-300 mt-1">
                -{cascadeResult.trainAvailabilityPenaltyPct ?? 18}%
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Corridor held consists</div>
            </div>
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Transfer Spillover</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-sky-300 mt-1">
                +{cascadeResult.transferSpilloverPct ?? 24}%
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Interchange queue surge</div>
            </div>
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Throughput Drop</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-rose-300 mt-1">
                -{cascadeResult.throughputDropPct ?? 22}%
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Peak load {cascadeResult.peakNetworkLoadPct.toFixed(0)}%</div>
            </div>
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Service Recovery</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-emerald-300 mt-1">
                ~{cascadeResult.estimatedRecoveryMin ?? cascadeResult.durationMin + 20} min
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {cascadeResult.totalPassengerHoursLost.toLocaleString()} pax-hrs lost
              </div>
            </div>
          </div>

          {/* Network Cascade Propagation Graph + Timeline */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-rose-400" />
                    <span>Disruption Propagation Wave Across Stations</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Hop 0 primary loci (red) ripple along downstream links (Hop 1 orange, Hop 2+ yellow)
                  </p>
                </div>
              </div>

              <div className="w-full bg-[#080E1C] border border-slate-800/80 rounded-lg overflow-hidden">
                <svg
                  viewBox="0 -10 1020 630"
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label="Network Disruption Propagation Map"
                >
                  {connections.map((conn) => {
                    const s1 = stationMap.get(conn.fromStationId);
                    const s2 = stationMap.get(conn.toStationId);
                    if (!s1 || !s2) return null;
                    const offset = conn.lineId === 'L4' ? 4 : conn.lineId === 'L3' ? -4 : 0;
                    const edgeImpact = edgeImpactByConnId.get(conn.id);
                    const strokeColor = !edgeImpact
                      ? '#1E293B'
                      : edgeImpact.hopLevel === 0
                        ? '#EF4444'
                        : edgeImpact.hopLevel === 1
                          ? '#F97316'
                          : '#FACC15';
                    return (
                      <g key={conn.id}>
                        {edgeImpact && (
                          <line
                            x1={s1.x + offset}
                            y1={s1.y + offset}
                            x2={s2.x + offset}
                            y2={s2.y + offset}
                            stroke={strokeColor}
                            strokeOpacity={0.22}
                            strokeWidth={edgeImpact.hopLevel === 0 ? 14 : 9}
                            strokeLinecap="round"
                          />
                        )}
                        <line
                          x1={s1.x + offset}
                          y1={s1.y + offset}
                          x2={s2.x + offset}
                          y2={s2.y + offset}
                          stroke={strokeColor}
                          strokeWidth={edgeImpact ? 4.5 : 2.5}
                          strokeDasharray={edgeImpact?.hopLevel === 0 ? '7 4' : undefined}
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })}

                  {stations.map((st) => {
                    const imp = impactByStationId.get(st.id);
                    const nodeColor = !imp
                      ? '#475569'
                      : imp.hopDistance === 0
                        ? '#EF4444'
                        : imp.hopDistance === 1
                          ? '#F97316'
                          : imp.hopDistance === 2
                            ? '#FACC15'
                            : '#38BDF8';
                    const isBottom = st.id === 'ST-S1' || st.id === 'ST-P1';
                    const nameY = isBottom ? st.y + 24 : st.y - 18;
                    const subY = isBottom ? st.y + 37 : st.y + 23;
                    return (
                      <g key={st.id}>
                        {imp && imp.hopDistance <= 1 && (
                          <circle
                            cx={st.x}
                            cy={st.y}
                            r={imp.hopDistance === 0 ? 22 : 16}
                            fill={nodeColor}
                            fillOpacity={0.18}
                          />
                        )}
                        <circle
                          cx={st.x}
                          cy={st.y}
                          r={st.isInterchange ? 10 : 7.5}
                          fill="#080E1C"
                          stroke={nodeColor}
                          strokeWidth={imp ? 3 : 1.5}
                        />
                        <text
                          x={st.x}
                          y={nameY}
                          textAnchor="middle"
                          fill={imp ? '#E2E8F0' : '#64748B'}
                          fontSize="11"
                          fontWeight="600"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                          stroke="#080E1C"
                          strokeWidth={4}
                          paintOrder="stroke"
                        >
                          {st.name}
                        </text>
                        {imp && (
                          <text
                            x={st.x}
                            y={subY}
                            textAnchor="middle"
                            fill={nodeColor}
                            fontSize="10"
                            fontWeight="600"
                            fontFamily="JetBrains Mono, monospace"
                            stroke="#080E1C"
                            strokeWidth={4}
                            paintOrder="stroke"
                          >
                            {`H${imp.hopDistance} · +${imp.addedDelayMin.toFixed(1)}m`}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  90-Minute Disruption Buildup & Recovery Curve
                </h3>
                <p className="text-xs text-slate-400">
                  Projected average network delay (min) and saturation (%) across incident and recovery horizon
                </p>
              </div>
              <div className="h-72 w-full">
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
                        backgroundColor: '#080E1C',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E2E8F0',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area
                      type="monotone"
                      dataKey="avgLoadPct"
                      name="Avg Network Load (%)"
                      stroke="#F59E0B"
                      fill="#F59E0B"
                      fillOpacity={0.18}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="networkDelayMin"
                      name="Avg Network Delay (min)"
                      stroke="#EF4444"
                      fill="#EF4444"
                      fillOpacity={0.22}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recorded Incident Replay & Root-Cause Event Stream */}
          <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <History className="w-4 h-4 text-cyan-400" />
                  <span>Recorded Incident Replay & Root-Cause Stream</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Trace how the simulated root cause propagates to service holds, transfer spillover, and recommended actions.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleStartReplay}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{replayPlaying ? 'Replaying...' : 'Replay Incident Sequence'}</span>
                </button>
                {replayVisibleCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setReplayPlaying(false);
                      setReplayVisibleCount(0);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 transition-colors"
                    aria-label="Reset incident replay"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {replayVisibleCount === 0 ? (
              <div className="rounded-lg bg-[#080E1C] border border-slate-800/80 px-4 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-xs text-slate-400">
                  Press <strong className="text-slate-200">Replay Incident Sequence</strong> to animate the 5-stage root-cause-to-mitigation timeline for <span className="text-cyan-300">{cascadeResult.targetName}</span>.
                </div>
                <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                  Simulated Replay · 5 Stages
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                <AnimatePresence initial={false}>
                  {replayStages.slice(0, replayVisibleCount).map((stage) => (
                    <motion.div
                      key={stage.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 ${stage.tone}`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                          <span className="font-semibold">{stage.offset}</span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase tracking-wider">{stage.phase}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-100">{stage.title}</div>
                        <p className="text-xs text-slate-300/90 leading-relaxed">{stage.detail}</p>
                      </div>
                      <div className="text-[11px] font-mono text-slate-300 whitespace-nowrap shrink-0 self-start">
                        {stage.link}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {replayVisibleCount >= 5 && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        launchWhatIfFromDisruption(
                          queuedIncidents.length > 0
                            ? queuedIncidents
                            : [{ targetType, targetId, failureMode, severity, durationMin }]
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-medium text-emerald-300 transition-colors"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Compare Fixed vs. Adaptive Plan</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cascading Station Spillover Matrix */}
          <div className="bg-[#0F1729] border border-slate-800/90 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Cascading Station Spillover Matrix
              </h3>
              <span className="text-xs text-slate-400">
                {cascadeResult.targetName}
              </span>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0A1020]">
                    <th className="py-2 px-4">Station</th>
                    <th className="py-2 px-3 text-right">Hop</th>
                    <th className="py-2 px-3 text-right">Added Delay</th>
                    <th className="py-2 px-3 text-right">Proj. Load</th>
                    <th className="py-2 px-3 text-right">Queue Overflow</th>
                    <th className="py-2 px-4">Cascade Mechanism</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {cascadeResult.stationImpacts.map((imp) => (
                    <tr key={imp.stationId} className="hover:bg-slate-800/40">
                      <td className="py-2 px-4 font-medium text-slate-200">{imp.stationName}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-400">
                        Hop {imp.hopDistance}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-300">
                        +{imp.addedDelayMin.toFixed(1)}m
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-100">
                        {imp.projectedLoadPct}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-300">
                        {imp.queueOverflowPax > 0 ? `+${imp.queueOverflowPax} pax` : '—'}
                      </td>
                      <td className="py-2 px-4 text-slate-400">{imp.cascadeMechanism}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
