import React, { useMemo, useState } from 'react';
import {
  Layers,
  ShieldAlert,
  TrainFront,
  Wrench,
  Zap,
} from 'lucide-react';
import { useMetro } from '../../context/MetroContext';
import { StatusLabel, formatSpeed } from '../StatusText';

type OverlayMode = 'congestion' | 'risk' | 'speed';

export const NetworkDigitalTwin: React.FC = () => {
  const {
    lines,
    stations,
    connections,
    trains,
    disruptions,
    predictions,
    selectedAsset,
    setSelectedAsset,
    injectDisruption,
    setActiveModule,
    settings,
  } = useMetro();

  const [overlayMode, setOverlayMode] = useState<OverlayMode>('congestion');
  const [lineFilter, setLineFilter] = useState<string>('ALL');

  const stationMap = useMemo(
    () => new Map(stations.map((s) => [s.id, s])),
    [stations]
  );
  const lineMap = useMemo(() => new Map(lines.map((l) => [l.id, l])), [lines]);
  const predMap = useMemo(
    () => new Map(predictions.map((p) => [p.assetId, p])),
    [predictions]
  );

  const visibleConnections = useMemo(
    () =>
      lineFilter === 'ALL'
        ? connections
        : connections.filter((c) => c.lineId === lineFilter),
    [connections, lineFilter]
  );

  const visibleStations = useMemo(
    () =>
      lineFilter === 'ALL'
        ? stations
        : stations.filter((s) => s.lineIds.includes(lineFilter)),
    [stations, lineFilter]
  );

  const visibleTrains = useMemo(
    () =>
      lineFilter === 'ALL'
        ? trains
        : trains.filter((t) => t.lineId === lineFilter),
    [trains, lineFilter]
  );

  // Compute SVG coordinates for each train along its current segment
  const trainPositions = useMemo(() => {
    return visibleTrains.map((train) => {
      const fromId = train.routeStationIds[train.currentSegmentIndex];
      const toId = train.routeStationIds[train.currentSegmentIndex + 1];
      const sA = stationMap.get(fromId);
      const sB = stationMap.get(toId);
      if (!sA || !sB) return { train, x: 0, y: 0 };
      const x = sA.x + (sB.x - sA.x) * train.progressAlongSegment;
      const y = sA.y + (sB.y - sA.y) * train.progressAlongSegment;
      return { train, x, y };
    });
  }, [visibleTrains, stationMap]);

  const selectedStation =
    selectedAsset?.type === 'station' ? stationMap.get(selectedAsset.id) : undefined;
  const selectedConn =
    selectedAsset?.type === 'connection'
      ? connections.find((c) => c.id === selectedAsset.id)
      : undefined;
  const selectedTrain =
    selectedAsset?.type === 'train'
      ? trains.find((t) => t.id === selectedAsset.id)
      : undefined;

  const selectedPred = selectedAsset ? predMap.get(selectedAsset.id) : undefined;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 mr-1">
            <Layers className="w-3.5 h-3.5" />
            <span>Overlay:</span>
          </span>
          {(
            [
              { id: 'congestion', label: 'Passenger Congestion' },
              { id: 'risk', label: 'Failure Risk' },
              { id: 'speed', label: 'Corridor Speed' },
            ] as { id: OverlayMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOverlayMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                overlayMode === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[#080D1A] text-slate-300 border border-slate-800 hover:border-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLineFilter('ALL')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              lineFilter === 'ALL'
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Lines
          </button>
          {lines.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLineFilter(l.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                lineFilter === l.id
                  ? 'bg-slate-800 text-white border border-slate-600'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: l.color }}
              />
              <span>{l.code}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Schematic Viewport + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Interactive SVG Digital Twin */}
        <div className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Interactive Schematic · Click any station, corridor, or train to inspect live telemetry
            </span>
            <span className="font-mono tabular-nums">
              {visibleTrains.length} consists · {visibleStations.length} stations
            </span>
          </div>

          <div
            data-testid="digital-twin-canvas"
            className="w-full bg-[#080D1A] border border-slate-800/80 rounded-lg overflow-hidden"
          >
            <svg
              viewBox="0 0 1020 610"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="MetroMind AI Interactive Network Schematic"
            >
              {/* Subtle schematic coordinate grid */}
              <defs>
                <pattern id="metroGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="rgba(148,163,184,0.06)"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width="1020" height="610" fill="url(#metroGrid)" />

              {/* Track Corridors */}
              {visibleConnections.map((conn) => {
                const s1 = stationMap.get(conn.fromStationId);
                const s2 = stationMap.get(conn.toStationId);
                if (!s1 || !s2) return null;
                const line = lineMap.get(conn.lineId);
                const pred = predMap.get(conn.id);
                const isSelected =
                  selectedAsset?.type === 'connection' && selectedAsset.id === conn.id;
                const hasDisruption = disruptions.some(
                  (d) => d.active && d.targetType === 'connection' && d.targetId === conn.id
                );

                let strokeColor = line?.color ?? '#38BDF8';
                if (overlayMode === 'risk' && pred) {
                  strokeColor =
                    pred.riskTier === 'critical'
                      ? '#EF4444'
                      : pred.riskTier === 'high'
                        ? '#F59E0B'
                        : pred.riskTier === 'elevated'
                          ? '#38BDF8'
                          : '#10B981';
                } else if (overlayMode === 'speed') {
                  const ratio = conn.activeSpeedLimitKmh / conn.maxSpeedKmh;
                  strokeColor =
                    ratio < 0.65 ? '#EF4444' : ratio < 0.88 ? '#F59E0B' : '#10B981';
                }

                // Slight parallel offset for overlapping L4/L1 segments
                const offset = conn.lineId === 'L4' ? 4 : conn.lineId === 'L3' ? -4 : 0;

                return (
                  <g
                    key={conn.id}
                    onClick={() => setSelectedAsset({ type: 'connection', id: conn.id })}
                    className="cursor-pointer"
                  >
                    <line
                      x1={s1.x + offset}
                      y1={s1.y + offset}
                      x2={s2.x + offset}
                      y2={s2.y + offset}
                      stroke="transparent"
                      strokeWidth={18}
                    />
                    {hasDisruption && (
                      <line
                        x1={s1.x + offset}
                        y1={s1.y + offset}
                        x2={s2.x + offset}
                        y2={s2.y + offset}
                        stroke="#EF4444"
                        strokeWidth={10}
                        strokeOpacity={0.35}
                        strokeLinecap="round"
                      />
                    )}
                    <line
                      x1={s1.x + offset}
                      y1={s1.y + offset}
                      x2={s2.x + offset}
                      y2={s2.y + offset}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 6 : 4}
                      strokeOpacity={isSelected ? 1 : 0.82}
                      strokeDasharray={hasDisruption ? '8 5' : undefined}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {/* Stations */}
              {visibleStations.map((st) => {
                const loadPct = Math.round(
                  (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100
                );
                const pred = predMap.get(st.id);
                const isSelected =
                  selectedAsset?.type === 'station' && selectedAsset.id === st.id;
                const hasDisruption = disruptions.some(
                  (d) => d.active && d.targetType === 'station' && d.targetId === st.id
                );

                let ringColor = '#38BDF8';
                if (overlayMode === 'congestion') {
                  ringColor =
                    loadPct >= 90
                      ? '#EF4444'
                      : loadPct >= 75
                        ? '#F59E0B'
                        : loadPct >= 55
                          ? '#38BDF8'
                          : '#10B981';
                } else if (overlayMode === 'risk' && pred) {
                  ringColor =
                    pred.riskTier === 'critical'
                      ? '#EF4444'
                      : pred.riskTier === 'high'
                        ? '#F59E0B'
                        : '#10B981';
                } else {
                  ringColor = st.isInterchange ? '#818CF8' : '#38BDF8';
                }

                // Clean non-overlapping label placement
                const isBottomTerminus = st.id === 'ST-S1' || st.id === 'ST-P1';
                const nameY = isBottomTerminus ? st.y + 24 : st.y - 18;
                const subY = isBottomTerminus ? st.y + 37 : st.y + 23;

                return (
                  <g
                    key={st.id}
                    onClick={() => setSelectedAsset({ type: 'station', id: st.id })}
                    className="cursor-pointer"
                  >
                    {(hasDisruption || loadPct >= 82) && (
                      <circle
                        cx={st.x}
                        cy={st.y}
                        r={st.isInterchange ? 19 : 15}
                        fill={hasDisruption ? '#EF4444' : '#F59E0B'}
                        fillOpacity={0.18}
                      />
                    )}
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={st.isInterchange ? 11 : 8}
                      fill="#080D1A"
                      stroke={isSelected ? '#FFFFFF' : ringColor}
                      strokeWidth={isSelected ? 3.5 : 2.5}
                    />
                    {st.isInterchange && (
                      <circle cx={st.x} cy={st.y} r={3.5} fill={ringColor} />
                    )}
                    <text
                      x={st.x}
                      y={nameY}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      stroke="#080D1A"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {st.name}
                    </text>
                    <text
                      x={st.x}
                      y={subY}
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      stroke="#080D1A"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {overlayMode === 'risk' && pred
                        ? `${pred.failureProbabilityPct}% risk`
                        : `${loadPct}% load`}
                    </text>
                  </g>
                );
              })}

              {/* Moving Trains */}
              {trainPositions.map(({ train, x, y }) => {
                const line = lineMap.get(train.lineId);
                const isSelected =
                  selectedAsset?.type === 'train' && selectedAsset.id === train.id;
                const fill =
                  train.status === 'held' || train.delaySec > 120
                    ? '#F59E0B'
                    : line?.color ?? '#38BDF8';

                return (
                  <g
                    key={train.id}
                    transform={`translate(${x}, ${y})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAsset({ type: 'train', id: train.id });
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={-9}
                      y={-5}
                      width={18}
                      height={10}
                      rx={3}
                      fill={fill}
                      stroke={isSelected ? '#FFFFFF' : '#080D1A'}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                Nominal (&lt;55%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                Elevated (55–74%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                High Load / Delayed (75–89%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                Critical / Disrupted (≥90%)
              </span>
            </div>
          </div>
        </div>

        {/* Asset Telemetry Inspector */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-5">
          {selectedStation && (
            <>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-indigo-400">
                    STATION · {selectedStation.code}
                  </span>
                  <StatusLabel status={selectedStation.status} />
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  {selectedStation.name}
                </h2>
                <p className="text-xs text-slate-400">
                  {selectedStation.zone} · Lines {selectedStation.lineIds.join(', ')}
                  {selectedStation.isInterchange ? ' · Interchange Hub' : ''}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Platform Waiting</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedStation.currentWaitingPassengers} / {selectedStation.platformCapacity}
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Demand Inflow</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedStation.baseDemandRatePerMin} pax/m
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Signal Health</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedStation.infrastructure.signalHealthPct}%
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Track Wear</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedStation.infrastructure.trackWearPct}%
                  </div>
                </div>
              </div>

              {selectedPred && (
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                      Failure Probability
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-amber-300">
                      {selectedPred.failureProbabilityPct}% · RUL {selectedPred.estimatedRulHours}h
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{selectedPred.recommendedAction}</p>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    injectDisruption({
                      targetType: 'station',
                      targetId: selectedStation.id,
                      failureMode: 'crowd_surge',
                      severity: 2,
                      durationMin: 35,
                    });
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-xs font-medium text-rose-200 transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Simulate Surge Disruption Here</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule('predictive')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Open Predictive Diagnostics</span>
                </button>
              </div>
            </>
          )}

          {selectedConn && (
            <>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-indigo-400">
                    CORRIDOR · {selectedConn.code}
                  </span>
                  <StatusLabel status={selectedConn.status} />
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  {stationMap.get(selectedConn.fromStationId)?.name} ↔{' '}
                  {stationMap.get(selectedConn.toStationId)?.name}
                </h2>
                <p className="text-xs text-slate-400">
                  Line {lineMap.get(selectedConn.lineId)?.code} · {selectedConn.distanceKm} km · Base{' '}
                  {selectedConn.baseTravelTimeMin} min
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Active Speed Limit</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {formatSpeed(selectedConn.activeSpeedLimitKmh, settings.speedUnit)}
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Signal Block Health</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedConn.signalBlockHealthPct}%
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Track Condition</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedConn.trackConditionPct}%
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Vibration</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedConn.vibrationMmS} mm/s
                  </div>
                </div>
              </div>

              {selectedPred && (
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">Predicted Failure Risk</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-300">
                      {selectedPred.failureProbabilityPct}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{selectedPred.recommendedAction}</p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  injectDisruption({
                    targetType: 'connection',
                    targetId: selectedConn.id,
                    failureMode: 'signal_fault',
                    severity: 2,
                    durationMin: 40,
                  });
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-xs font-medium text-rose-200 transition-colors"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Inject Signal Fault on Corridor</span>
              </button>
            </>
          )}

          {selectedTrain && (
            <>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-indigo-400">
                    CONSIST · {selectedTrain.code}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 capitalize">
                    <TrainFront className="w-3.5 h-3.5" />
                    {selectedTrain.status}
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  {lineMap.get(selectedTrain.lineId)?.name}
                </h2>
                <p className="text-xs text-slate-400">
                  Segment:{' '}
                  {stationMap.get(selectedTrain.routeStationIds[selectedTrain.currentSegmentIndex])?.code} →{' '}
                  {stationMap.get(selectedTrain.routeStationIds[selectedTrain.currentSegmentIndex + 1])?.code}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Current Speed</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {formatSpeed(selectedTrain.speedKmh, settings.speedUnit)}
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Onboard Load</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedTrain.passengerLoad} / {selectedTrain.capacity}
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Schedule Drift</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    +{selectedTrain.delaySec}s
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Direction</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                    {selectedTrain.direction === 1 ? 'Inbound / Fwd' : 'Outbound / Rev'}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
