import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Ban,
  CheckCircle2,
  Layers,
  Maximize2,
  Minus,
  Plus,
  Route,
  Search,
  ShieldAlert,
  TrainFront,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useMetro } from '../../context/MetroContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { planShortestMetroRoute } from '../../engine/journeyPlannerEngine';
import { AssetStatus } from '../../types/metro';
import { StatusLabel, formatSpeed } from '../StatusText';

type OverlayMode = 'congestion' | 'risk' | 'speed';

const BASE_W = 1020;
const BASE_H = 640;

function statusHexColor(status: AssetStatus): string {
  switch (status) {
    case 'unavailable':
      return '#64748B';
    case 'critical':
      return '#EF4444';
    case 'high':
      return '#F97316';
    case 'elevated':
      return '#FACC15';
    case 'nominal':
    default:
      return '#10B981';
  }
}

export const NetworkDigitalTwin: React.FC = () => {
  const {
    lines,
    stations,
    connections,
    trains,
    disruptions,
    predictions,
    metrics,
    selectedAsset,
    setSelectedAsset,
    injectDisruption,
    toggleConnectionAvailability,
    setActiveModule,
    settings,
  } = useMetro();

  const { notify, requestConfirm } = useUiFeedback();
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('congestion');
  const [lineFilter, setLineFilter] = useState<string>('ALL');
  const [stationSearch, setStationSearch] = useState<string>('');
  const [showDensityOverlay, setShowDensityOverlay] = useState<boolean>(true);
  const [originStationId, setOriginStationId] = useState<string>('');
  const [destinationStationId, setDestinationStationId] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: -12 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0, moved: false });

  const clampZoom = (z: number) => Math.max(0.8, Math.min(2.6, Math.round(z * 100) / 100));

  const clampPan = (px: number, py: number, z: number) => {
    const viewW = BASE_W / z;
    const viewH = BASE_H / z;
    const minX = -BASE_W * 0.25;
    const maxX = BASE_W - viewW + BASE_W * 0.25;
    const minY = -BASE_H * 0.25;
    const maxY = BASE_H - viewH + BASE_H * 0.25;
    return {
      x: Math.max(minX, Math.min(maxX, px)),
      y: Math.max(minY, Math.min(maxY, py)),
    };
  };

  const applyZoom = (nextZ: number) => {
    const clamped = clampZoom(nextZ);
    const oldW = BASE_W / zoom;
    const oldH = BASE_H / zoom;
    const newW = BASE_W / clamped;
    const newH = BASE_H / clamped;
    const centerX = pan.x + oldW / 2;
    const centerY = pan.y + oldH / 2;
    const nextPan = clampPan(centerX - newW / 2, centerY - newH / 2, clamped);
    setZoom(clamped);
    setPan(nextPan);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: -12 });
  };

  const matchingStations = useMemo(() => {
    const q = stationSearch.trim().toLowerCase();
    if (!q) return [];
    return stations
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.zone.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [stationSearch, stations]);

  const stationMap = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const lineMap = useMemo(() => new Map(lines.map((l) => [l.id, l])), [lines]);
  const predMap = useMemo(() => new Map(predictions.map((p) => [p.assetId, p])), [predictions]);

  const journeyPlan = useMemo(() => {
    if (!originStationId && !destinationStationId) return null;
    return planShortestMetroRoute(
      originStationId,
      destinationStationId,
      stations,
      connections,
      lines
    );
  }, [originStationId, destinationStationId, stations, connections, lines]);

  const activeRouteConnIds = useMemo(
    () => new Set(journeyPlan?.valid ? journeyPlan.pathConnectionIds : []),
    [journeyPlan]
  );
  const activeRouteStationIds = useMemo(
    () => new Set(journeyPlan?.valid ? journeyPlan.pathStationIds : []),
    [journeyPlan]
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

  const connectedNeighbors = useMemo(() => {
    if (!selectedStation) return [];
    return connections
      .filter(
        (c) =>
          c.fromStationId === selectedStation.id || c.toStationId === selectedStation.id
      )
      .map((conn) => {
        const neighborId =
          conn.fromStationId === selectedStation.id ? conn.toStationId : conn.fromStationId;
        const neighbor = stationMap.get(neighborId);
        const line = lineMap.get(conn.lineId);
        return { conn, neighbor, line };
      })
      .filter((item) => Boolean(item.neighbor));
  }, [selectedStation, connections, stationMap, lineMap]);

  const trainsNearStation = useMemo(() => {
    if (!selectedStation) return [];
    return trains.filter((t) => {
      const a = t.routeStationIds[t.currentSegmentIndex];
      const b = t.routeStationIds[t.currentSegmentIndex + 1];
      return a === selectedStation.id || b === selectedStation.id;
    });
  }, [selectedStation, trains]);

  const viewBoxStr = `${pan.x.toFixed(1)} ${pan.y.toFixed(1)} ${(BASE_W / zoom).toFixed(1)} ${(BASE_H / zoom).toFixed(1)}`;

  return (
    <div className="space-y-4">
      {/* Real-Time Network State Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Sim Clock</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
            {metrics.timeLabel}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Active Trains</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
            {metrics.activeTrains} <span className="text-xs font-normal text-amber-400">({metrics.delayedTrains} delayed)</span>
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Station Occupancy</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
            {metrics.stationOccupancyPct.toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Platform Queues</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
            {metrics.totalPassengersWaiting.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Train Utilization</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
            {metrics.trainUtilizationPct.toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Network Availability</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-emerald-400">
            {metrics.networkAvailabilityPct.toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Avg Wait Time</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
            {metrics.avgWaitTimeMin.toFixed(2)} min
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-lg px-3 py-2">
          <div className="text-[11px] text-slate-400">Transported</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-indigo-300">
            {metrics.totalPassengersTransported.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 mr-1">
            <Layers className="w-3.5 h-3.5" />
            <span>Overlay:</span>
          </span>
          {(
            [
              { id: 'congestion', label: 'Operational Status' },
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
                  : 'bg-[#080E1C] text-slate-300 border border-slate-800 hover:border-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowDensityOverlay((v) => !v)}
            aria-pressed={showDensityOverlay}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap border ${
              showDensityOverlay
                ? 'bg-purple-500/20 border-purple-500/40 text-purple-200'
                : 'bg-[#080E1C] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            Density Rings {showDensityOverlay ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Station Search */}
          <div className="relative">
            <label htmlFor="twin-station-search" className="sr-only">
              Search stations
            </label>
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="twin-station-search"
              type="text"
              value={stationSearch}
              onChange={(e) => setStationSearch(e.target.value)}
              placeholder="Find station..."
              className="h-8 pl-8 pr-3 w-40 rounded-lg bg-[#080E1C] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {matchingStations.length > 0 && (
              <div className="absolute right-0 mt-1.5 w-56 bg-[#0F1729] border border-slate-700 rounded-lg shadow-xl z-20 py-1">
                {matchingStations.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedAsset({ type: 'station', id: st.id });
                      setStationSearch('');
                      notify('info', `Inspecting ${st.name} (${st.code})`);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-slate-800 text-xs flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-100 truncate">{st.name}</span>
                    <span className="font-mono text-[11px] text-slate-400">{st.code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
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
      </div>

      {/* Shortest-Path Journey Planner Strip */}
      <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 shrink-0 mr-1">
            <Route className="w-3.5 h-3.5" />
            <span>Journey Planner</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0 sm:min-w-[240px]">
            <label htmlFor="journey-origin" className="sr-only">
              Origin station
            </label>
            <select
              id="journey-origin"
              value={originStationId}
              onChange={(e) => setOriginStationId(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-[#080E1C] border border-slate-700/90 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500 w-full sm:flex-1 sm:min-w-[140px] sm:max-w-[240px]"
            >
              <option value="">Origin station...</option>
              {stations.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.code})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setOriginStationId(destinationStationId);
                setDestinationStationId(originStationId);
              }}
              aria-label="Swap origin and destination stations"
              title="Swap stations"
              className="h-8 w-8 self-center rounded-lg bg-[#080E1C] border border-slate-700/90 hover:border-cyan-500/60 flex items-center justify-center text-slate-300 hover:text-cyan-300 transition-colors shrink-0"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>

            <label htmlFor="journey-destination" className="sr-only">
              Destination station
            </label>
            <select
              id="journey-destination"
              value={destinationStationId}
              onChange={(e) => setDestinationStationId(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-[#080E1C] border border-slate-700/90 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500 w-full sm:flex-1 sm:min-w-[140px] sm:max-w-[240px]"
            >
              <option value="">Destination station...</option>
              {stations.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.code})
                </option>
              ))}
            </select>

            {(originStationId || destinationStationId) && (
              <button
                type="button"
                onClick={() => {
                  setOriginStationId('');
                  setDestinationStationId('');
                }}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-700/80 hover:border-slate-500 text-xs text-slate-300 hover:text-white transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {journeyPlan && !journeyPlan.valid && originStationId && destinationStationId && (
          <div
            role="alert"
            className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2"
          >
            {journeyPlan.error}
          </div>
        )}

        {journeyPlan && journeyPlan.valid && (
          <div
            data-testid="journey-plan-summary"
            className="flex flex-wrap items-center justify-between gap-3 bg-[#080E1C] border border-cyan-500/35 rounded-lg px-3.5 py-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-mono tabular-nums font-semibold text-cyan-300">
                {journeyPlan.estimatedTravelMin} min est.
              </span>
              <span className="text-slate-300">
                {journeyPlan.stopCount} stop{journeyPlan.stopCount === 1 ? '' : 's'}
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {journeyPlan.totalDistanceKm} km
              </span>
              <span className="text-slate-300">
                {journeyPlan.interchanges.length === 0
                  ? 'Direct (no transfer)'
                  : `${journeyPlan.interchanges.length} interchange${journeyPlan.interchanges.length === 1 ? '' : 's'}: ${journeyPlan.interchanges
                      .map((ic) => `${ic.stationName} (${ic.fromLineCode}→${ic.toLineCode})`)
                      .join(', ')}`}
              </span>
            </div>
            {journeyPlan.avoidedClosedSegments > 0 && (
              <span className="text-[11px] text-amber-300">
                Avoids {journeyPlan.avoidedClosedSegments} closed segment(s)
              </span>
            )}
          </div>
        )}
      </div>

      {/* Schematic Viewport + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Interactive SVG Digital Twin */}
        <div className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Drag to pan · Scroll or +/- to zoom · Click any station, corridor, or train to inspect
            </span>

            {/* Zoom & Pan Navigation Controls */}
            <div className="flex items-center gap-1 bg-[#080D1A] border border-slate-800 rounded-lg p-1">
              <button
                type="button"
                onClick={() => applyZoom(zoom - 0.25)}
                aria-label="Zoom out network schematic"
                title="Zoom out"
                className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span
                data-testid="twin-zoom-readout"
                className="px-1.5 font-mono tabular-nums text-[11px] text-slate-200 min-w-[44px] text-center"
              >
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => applyZoom(zoom + 0.25)}
                aria-label="Zoom in network schematic"
                title="Zoom in"
                className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetView}
                aria-label="Reset zoom and pan"
                title="Reset view"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div
            data-testid="digital-twin-canvas"
            className="w-full bg-[#080D1A] border border-slate-800/80 rounded-lg overflow-hidden cursor-grab active:cursor-grabbing touch-none"
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.15 : -0.15;
              applyZoom(zoom + delta);
            }}
            onPointerDown={(e) => {
              dragRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                origPanX: pan.x,
                origPanY: pan.y,
                moved: false,
              };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.startX;
              const dy = e.clientY - dragRef.current.startY;
              if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                dragRef.current.moved = true;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const scaleX = (BASE_W / zoom) / Math.max(1, rect.width);
              const scaleY = (BASE_H / zoom) / Math.max(1, rect.height);
              setPan(
                clampPan(
                  dragRef.current.origPanX - dx * scaleX,
                  dragRef.current.origPanY - dy * scaleY,
                  zoom
                )
              );
            }}
            onPointerUp={() => {
              dragRef.current.active = false;
            }}
            onPointerLeave={() => {
              dragRef.current.active = false;
            }}
          >
            <svg
              viewBox={viewBoxStr}
              className="w-full h-auto block select-none"
              role="img"
              aria-label="MetroMind AI Interactive Network Schematic"
            >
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
              <rect x="-400" y="-400" width="1820" height="1410" fill="url(#metroGrid)" />

              {/* Track Corridors */}
              {visibleConnections.map((conn) => {
                const s1 = stationMap.get(conn.fromStationId);
                const s2 = stationMap.get(conn.toStationId);
                if (!s1 || !s2) return null;
                const line = lineMap.get(conn.lineId);
                const pred = predMap.get(conn.id);
                const isSelected =
                  selectedAsset?.type === 'connection' && selectedAsset.id === conn.id;
                const isUnavailable = conn.operationalState === 'inactive';
                const hasDisruption = disruptions.some(
                  (d) => d.active && d.targetType === 'connection' && d.targetId === conn.id
                );

                let strokeColor = line?.color ?? '#38BDF8';
                if (isUnavailable) {
                  strokeColor = '#64748B';
                } else if (overlayMode === 'risk' && pred) {
                  strokeColor = statusHexColor(pred.riskTier);
                } else if (overlayMode === 'speed') {
                  const ratio = conn.activeSpeedLimitKmh / Math.max(1, conn.maxSpeedKmh);
                  strokeColor =
                    ratio < 0.6 ? '#EF4444' : ratio < 0.85 ? '#F97316' : ratio < 0.95 ? '#FACC15' : '#10B981';
                } else if (hasDisruption || conn.status === 'critical') {
                  strokeColor = '#EF4444';
                }

                const offset = conn.lineId === 'L4' ? 4 : conn.lineId === 'L3' ? -4 : 0;
                const midX = (s1.x + s2.x) / 2 + offset;
                const midY = (s1.y + s2.y) / 2 + offset;

                const isOnJourney = activeRouteConnIds.has(conn.id);
                return (
                  <g
                    key={conn.id}
                    tabIndex={0}
                    aria-label={`Corridor ${conn.code}: ${s1.name} to ${s2.name}, status ${conn.status}`}
                    onClick={() => {
                      if (!dragRef.current.moved) {
                        setSelectedAsset({ type: 'connection', id: conn.id });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedAsset({ type: 'connection', id: conn.id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <title>
                      {`${conn.code} (${s1.name} ↔ ${s2.name}) · ${isUnavailable ? 'Unavailable / Closed' : `${conn.activeSpeedLimitKmh} km/h · ${conn.loadFactorPct}% load`}`}
                    </title>
                    <line
                      x1={s1.x + offset}
                      y1={s1.y + offset}
                      x2={s2.x + offset}
                      y2={s2.y + offset}
                      stroke="transparent"
                      strokeWidth={18}
                    />
                    {isOnJourney && (
                      <line
                        x1={s1.x + offset}
                        y1={s1.y + offset}
                        x2={s2.x + offset}
                        y2={s2.y + offset}
                        stroke="#22D3EE"
                        strokeWidth={11}
                        strokeOpacity={0.42}
                        strokeLinecap="round"
                      />
                    )}
                    {hasDisruption && !isUnavailable && (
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
                      stroke={isOnJourney ? '#22D3EE' : strokeColor}
                      strokeWidth={isOnJourney ? 6.5 : isSelected ? 6 : 4}
                      strokeOpacity={
                        activeRouteConnIds.size > 0 && !isOnJourney
                          ? 0.25
                          : isUnavailable
                            ? 0.65
                            : isSelected || isOnJourney
                              ? 1
                              : 0.85
                      }
                      strokeDasharray={isUnavailable ? '6 6' : hasDisruption ? '8 5' : undefined}
                      strokeLinecap="round"
                    />
                    {isUnavailable && (
                      <text
                        x={midX}
                        y={midY - 6}
                        textAnchor="middle"
                        fill="#CBD5E1"
                        fontSize="9"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                        stroke="#080D1A"
                        strokeWidth={3.5}
                        paintOrder="stroke"
                      >
                        CLOSED
                      </text>
                    )}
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

                const effectiveStatus: AssetStatus = hasDisruption
                  ? 'critical'
                  : overlayMode === 'risk' && pred
                    ? pred.riskTier
                    : st.status;
                const ringColor = statusHexColor(effectiveStatus);

                const isBottomTerminus = st.id === 'ST-S1' || st.id === 'ST-P1';
                const nameY = isBottomTerminus ? st.y + 24 : st.y - 18;
                const subY = isBottomTerminus ? st.y + 37 : st.y + 23;
                const statusTag =
                  effectiveStatus === 'critical'
                    ? 'CRIT'
                    : effectiveStatus === 'high'
                      ? 'HIGH'
                      : effectiveStatus === 'elevated'
                        ? 'ELEV'
                        : 'NORM';

                return (
                  <g
                    key={st.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Station ${st.name} (${st.code}), ${loadPct}% platform load, status ${st.status}`}
                    onClick={() => {
                      if (!dragRef.current.moved) {
                        setSelectedAsset({ type: 'station', id: st.id });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedAsset({ type: 'station', id: st.id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <title>
                      {`${st.name} (${st.code}) · ${st.currentWaitingPassengers}/${st.platformCapacity} waiting (${loadPct}%) · Status: ${st.status}`}
                    </title>
                    {(showDensityOverlay || hasDisruption || loadPct >= 75) && (
                      <circle
                        cx={st.x}
                        cy={st.y}
                        r={
                          showDensityOverlay
                            ? Math.max(15, Math.min(46, 12 + loadPct * 0.34))
                            : st.isInterchange
                              ? 19
                              : 15
                        }
                        fill={
                          hasDisruption || loadPct >= 90
                            ? '#EF4444'
                            : loadPct >= 75
                              ? '#F97316'
                              : loadPct >= 55
                                ? '#FACC15'
                                : '#10B981'
                        }
                        fillOpacity={hasDisruption ? 0.28 : loadPct >= 75 ? 0.22 : 0.12}
                      />
                    )}
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={st.isInterchange ? 11 : 8}
                      fill="#080D1A"
                      stroke={
                        isSelected
                          ? '#FFFFFF'
                          : activeRouteStationIds.has(st.id)
                            ? '#22D3EE'
                            : ringColor
                      }
                      strokeWidth={isSelected || activeRouteStationIds.has(st.id) ? 3.5 : 2.5}
                    />
                    {(st.id === journeyPlan?.originStationId ||
                      st.id === journeyPlan?.destinationStationId) &&
                      journeyPlan?.valid && (
                        <circle
                          cx={st.x}
                          cy={st.y}
                          r={st.isInterchange ? 17 : 14}
                          fill="none"
                          stroke="#22D3EE"
                          strokeWidth={2}
                          strokeDasharray="4 3"
                        />
                      )}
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
                      fill={loadPct >= 75 || hasDisruption ? ringColor : '#94A3B8'}
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      stroke="#080D1A"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {overlayMode === 'risk' && pred
                        ? `${pred.failureProbabilityPct}% risk`
                        : `${loadPct}% · ${statusTag}`}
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
                  train.status === 'held'
                    ? '#EF4444'
                    : train.delaySec > 90
                      ? '#F97316'
                      : line?.color ?? '#38BDF8';

                return (
                  <g
                    key={train.id}
                    transform={`translate(${x}, ${y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={`Train ${train.code}, ${train.passengerLoad} of ${train.capacity} passengers, status ${train.status}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!dragRef.current.moved) {
                        setSelectedAsset({ type: 'train', id: train.id });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedAsset({ type: 'train', id: train.id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <title>
                      {`${train.code} (${line?.code}) · ${train.passengerLoad}/${train.capacity} pax · ${train.speedKmh} km/h · ${train.status}`}
                    </title>
                    <rect
                      x={-10}
                      y={-5.5}
                      width={20}
                      height={11}
                      rx={3.5}
                      fill={fill}
                      stroke={isSelected ? '#FFFFFF' : '#080E1C'}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />
                    <circle
                      cx={train.direction === 1 ? 5 : -5}
                      cy={0}
                      r={1.6}
                      fill="#FFFFFF"
                      fillOpacity={0.9}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Accessible Color + Label + Symbol Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Green: Normal (&lt;55%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
                <span>Yellow: Elevated Demand (55–74%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                <span>Orange: High Congestion (75–89%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                <span>Red: Major Disruption (≥90%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5 text-slate-400" />
                <span>Grey Dashed: Inactive / Unavailable</span>
              </span>
            </div>
          </div>
        </div>

        {/* Asset Telemetry Inspector */}
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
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

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-400">Platform Queue</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedStation.currentWaitingPassengers} / {selectedStation.platformCapacity}
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-400">Station Capacity</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {Math.round((selectedStation.currentWaitingPassengers / Math.max(1, selectedStation.concourseCapacity)) * 100)}% of {selectedStation.concourseCapacity}
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-400">Entry / Exit Rate</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {(selectedStation.lastEntryRatePerMin ?? selectedStation.baseDemandRatePerMin).toFixed(1)} / {(selectedStation.lastExitRatePerMin ?? 0).toFixed(1)} p/m
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-400">Interchange Transfers</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedStation.isInterchange
                      ? `${(selectedStation.lastTransferRatePerMin ?? 0).toFixed(1)} pax/m`
                      : 'Non-Interchange'}
                  </div>
                </div>
              </div>

              {/* Connected Stations */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    Connected Stations ({connectedNeighbors.length})
                  </span>
                  <span className="text-[11px] text-slate-400">Click to navigate</span>
                </div>
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {connectedNeighbors.map(({ conn, neighbor, line }) => {
                    if (!neighbor) return null;
                    return (
                      <button
                        key={conn.id}
                        type="button"
                        data-testid={`connected-station-${neighbor.id}`}
                        onClick={() => setSelectedAsset({ type: 'station', id: neighbor.id })}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-800 hover:border-indigo-500/50 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-200 truncate flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-sm shrink-0"
                              style={{ backgroundColor: line?.color ?? '#38BDF8' }}
                            />
                            <span>{neighbor.name}</span>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400">
                            {conn.code} · {conn.distanceKm} km · {conn.baseTravelTimeMin} min
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <StatusLabel status={conn.status} compact />
                          <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Trains near station */}
              {trainsNearStation.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-200">
                    Adjacent Consists ({trainsNearStation.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {trainsNearStation.slice(0, 6).map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => setSelectedAsset({ type: 'train', id: tr.id })}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#080D1A] border border-slate-800 hover:border-indigo-500/50 text-[11px] font-mono tabular-nums text-slate-200"
                      >
                        <TrainFront className="w-3 h-3 text-sky-400" />
                        <span>{tr.code}</span>
                        <span className="text-slate-400">
                          {Math.round((tr.passengerLoad / Math.max(1, tr.capacity)) * 100)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedPred && (
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                      Failure Probability
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-amber-300">
                      {selectedPred.failureProbabilityPct}% · RUL {selectedPred.estimatedRulHours}h
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{selectedPred.recommendedAction}</p>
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
                    notify('warning', `Crowd surge injected at ${selectedStation.name}`, 'Severity 2 · 35 min duration.');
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

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Active Speed Limit</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedConn.operationalState === 'inactive'
                      ? 'Closed (0)'
                      : formatSpeed(selectedConn.activeSpeedLimitKmh, settings.speedUnit)}
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Segment Utilization</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedConn.loadFactorPct}%
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Signal Block Health</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedConn.signalBlockHealthPct}%
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Track Condition</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                    {selectedConn.trackConditionPct}%
                  </div>
                </div>
              </div>

              {/* Endpoint Quick Navigation */}
              <div className="grid grid-cols-2 gap-2">
                {[selectedConn.fromStationId, selectedConn.toStationId].map((stId) => {
                  const st = stationMap.get(stId);
                  if (!st) return null;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedAsset({ type: 'station', id: st.id })}
                      className="px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-800 hover:border-indigo-500/50 text-left text-xs text-slate-200 truncate"
                    >
                      Inspect {st.name}
                    </button>
                  );
                })}
              </div>

              {selectedPred && (
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">Predicted Failure Risk</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-300">
                      {selectedPred.failureProbabilityPct}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{selectedPred.recommendedAction}</p>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const willClose = selectedConn.operationalState !== 'inactive';
                    if (willClose) {
                      requestConfirm({
                        title: `Close Corridor ${selectedConn.code}?`,
                        description:
                          'Setting this corridor inactive will mark it unavailable in the Digital Twin, reroute passenger pressure onto neighboring stations, and restrict optimization recommendations across this track.',
                        confirmLabel: 'Close Corridor',
                        tone: 'danger',
                        onConfirm: () => {
                          toggleConnectionAvailability(selectedConn.id);
                          notify('warning', `Corridor ${selectedConn.code} closed`);
                        },
                      });
                    } else {
                      toggleConnectionAvailability(selectedConn.id);
                      notify('success', `Corridor ${selectedConn.code} reopened`);
                    }
                  }}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    selectedConn.operationalState === 'inactive'
                      ? 'bg-emerald-600/20 hover:bg-emerald-600/30 border-emerald-500/40 text-emerald-200'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>
                    {selectedConn.operationalState === 'inactive'
                      ? 'Reopen Corridor Connection'
                      : 'Close Corridor (Set Unavailable)'}
                  </span>
                </button>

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
                    notify('warning', `Signal fault injected on ${selectedConn.code}`, 'Severity 2 · 40 min duration.');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-xs font-medium text-rose-200 transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Inject Signal Fault on Corridor</span>
                </button>
              </div>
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
                  {stationMap.get(selectedTrain.routeStationIds[selectedTrain.currentSegmentIndex])?.name} →{' '}
                  {stationMap.get(selectedTrain.routeStationIds[selectedTrain.currentSegmentIndex + 1])?.name}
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
                    {selectedTrain.passengerLoad} / {selectedTrain.capacity} (
                    {Math.round((selectedTrain.passengerLoad / Math.max(1, selectedTrain.capacity)) * 100)}%)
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

              <div className="grid grid-cols-2 gap-2 pt-1">
                {[
                  selectedTrain.routeStationIds[selectedTrain.currentSegmentIndex],
                  selectedTrain.routeStationIds[selectedTrain.currentSegmentIndex + 1],
                ].map((stId) => {
                  const st = stationMap.get(stId);
                  if (!st) return null;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedAsset({ type: 'station', id: st.id })}
                      className="px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-800 hover:border-indigo-500/50 text-left text-xs text-slate-200 truncate"
                    >
                      Inspect {st.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
