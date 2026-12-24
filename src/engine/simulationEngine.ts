import {
  AlertNotification,
  AssetStatus,
  CrowdingTier,
  DemandPeriod,
  DisruptionEvent,
  FailurePrediction,
  MetroLine,
  OptimizationStrategy,
  RailwayConnection,
  SimulationHistoryPoint,
  SimulationMetrics,
  Station,
  StationPassengerFlowMetric,
  Train,
} from '../types/metro';
import { evaluateAllFailurePredictions } from './predictiveEngine';

export interface SimulationState {
  simTimeMin: number;
  tickCount: number;
  demandMultiplier: number;
  demandPeriod?: DemandPeriod;
  transferIntensity?: number;
  seed?: number;
  totalPassengersTransported?: number;
  lines: MetroLine[];
  stations: Station[];
  connections: RailwayConnection[];
  trains: Train[];
  disruptions: DisruptionEvent[];
  appliedStrategyIds: string[];
}

export const DEMAND_PERIOD_CONFIG: Record<
  DemandPeriod,
  {
    label: string;
    defaultHour: number;
    arrivalScale: number;
    transferScale: number;
    description: string;
  }
> = {
  morning_peak: {
    label: 'Morning Peak',
    defaultHour: 8.25,
    arrivalScale: 1.32,
    transferScale: 1.15,
    description: '07:00–10:00 heavy inbound commuter demand across central interchanges',
  },
  afternoon: {
    label: 'Afternoon',
    defaultHour: 13.5,
    arrivalScale: 0.88,
    transferScale: 0.95,
    description: '11:00–16:00 balanced midday business & campus circulation',
  },
  evening_peak: {
    label: 'Evening Peak',
    defaultHour: 18.25,
    arrivalScale: 1.38,
    transferScale: 1.22,
    description: '16:30–20:30 outbound commuter wave & stadium/commercial peaks',
  },
  off_peak: {
    label: 'Off-Peak',
    defaultHour: 22.5,
    arrivalScale: 0.58,
    transferScale: 0.72,
    description: '21:00–05:30 light evening traffic with maintenance window margins',
  },
};

/**
 * Mulberry32 deterministic PRNG so seeded simulation scenarios reproduce identically
 */
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatSimClock(simTimeMin: number, format: '24h' | '12h' = '24h'): string {
  const totalMinutes = ((simTimeMin % 1440) + 1440) % 1440;
  const hrs24 = Math.floor(totalMinutes / 60);
  const mins = Math.floor(totalMinutes % 60);
  const secs = Math.floor((totalMinutes - Math.floor(totalMinutes)) * 60);

  if (format === '12h') {
    const period = hrs24 >= 12 ? 'PM' : 'AM';
    const hrs12 = hrs24 % 12 === 0 ? 12 : hrs24 % 12;
    return `${String(hrs12).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} ${period}`;
  }
  return `${String(hrs24).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Bimodal commuter demand curve across 24 hours (AM peak ~08:30, PM peak ~18:00)
 */
export function getTimeOfDayDemandFactor(simTimeMin: number): number {
  const hour = (((simTimeMin % 1440) + 1440) % 1440) / 60;
  const amPeak = 0.72 * Math.exp(-Math.pow((hour - 8.5) / 1.75, 2));
  const pmPeak = 0.68 * Math.exp(-Math.pow((hour - 18.0) / 2.0, 2));
  const eveningEvent = 0.35 * Math.exp(-Math.pow((hour - 21.25) / 1.1, 2));
  const nightDip = hour < 5 || hour > 23.2 ? -0.32 : 0;
  return Math.max(0.3, Math.round((0.68 + amPeak + pmPeak + eveningEvent + nightDip) * 100) / 100);
}

export const MIN_SAFE_HEADWAY_MIN = 2.2;

export function applyStrategyEffectsToState(
  lines: MetroLine[],
  stations: Station[],
  strategy: OptimizationStrategy,
  enable: boolean
): { lines: MetroLine[]; stations: Station[] } {
  const nextLines = lines.map((l) => {
    if (strategy.category === 'fleet_reallocation') {
      if (l.id === strategy.targetLineId) {
        const delta = enable ? 1 : 0;
        const targetHeadway = enable
          ? Math.max(MIN_SAFE_HEADWAY_MIN, Math.round((l.baseHeadwayMin - 0.85) * 10) / 10)
          : l.baseHeadwayMin;
        return {
          ...l,
          headwayMin: targetHeadway,
          allocatedFleetDelta: delta,
        };
      }
      if (strategy.sourceLineId && l.id === strategy.sourceLineId) {
        // Respect fleet availability: donor line only adjusts headway slightly while keeping >= 2 active sets
        const donorHeadway = enable
          ? Math.round((l.baseHeadwayMin + 0.5) * 10) / 10
          : l.baseHeadwayMin;
        return {
          ...l,
          headwayMin: donorHeadway,
          allocatedFleetDelta: enable ? -1 : 0,
        };
      }
      return l;
    }

    if (l.id !== strategy.targetLineId) return l;
    if (strategy.category === 'headway_compression') {
      if (enable && l.fleetSpare <= 0) {
        return l;
      }
      const targetHeadway = enable
        ? Math.max(MIN_SAFE_HEADWAY_MIN, Math.round((l.baseHeadwayMin - 1.1) * 10) / 10)
        : l.baseHeadwayMin;
      return { ...l, headwayMin: targetHeadway };
    }
    if (strategy.category === 'short_turn') {
      return { ...l, shortTurnEnabled: enable };
    }
    if (strategy.category === 'skip_stop') {
      return {
        ...l,
        skipStopStationIds: enable ? strategy.targetStationIds : [],
      };
    }
    return l;
  });

  const nextStations = stations.map((st) => {
    if (!strategy.targetStationIds.includes(st.id)) return st;
    if (strategy.category === 'shuttle_metering') {
      return {
        ...st,
        meteringActive: enable,
        shuttleReliefActive: enable,
      };
    }
    if (strategy.category === 'route_diversion') {
      return {
        ...st,
        routeDiversionActive: enable,
      };
    }
    return st;
  });

  return { lines: nextLines, stations: nextStations };
}

function buildConnLookup(connections: RailwayConnection[]): Map<string, RailwayConnection> {
  const lookup = new Map<string, RailwayConnection>();
  for (const c of connections) {
    lookup.set(`${c.lineId}:${c.fromStationId}:${c.toStationId}`, c);
    if (c.bidirectional) {
      lookup.set(`${c.lineId}:${c.toStationId}:${c.fromStationId}`, c);
    }
  }
  return lookup;
}

function isSegmentAvailable(
  lookup: Map<string, RailwayConnection>,
  lineId: string,
  fromId: string | undefined,
  toId: string | undefined
): boolean {
  if (!fromId || !toId) return false;
  const conn = lookup.get(`${lineId}:${fromId}:${toId}`);
  return Boolean(conn && conn.operationalState !== 'inactive');
}

export function stepSimulation(
  prev: SimulationState,
  dtMinutes = 0.5
): {
  nextState: SimulationState;
  metrics: SimulationMetrics;
  predictions: FailurePrediction[];
  alerts: AlertNotification[];
} {
  const safeDt = Math.max(0.05, dtMinutes);
  const nextSimTimeMin = prev.simTimeMin + safeDt;
  const nextTick = prev.tickCount + 1;
  const seed = prev.seed ?? 202604;
  const rng = createSeededRng(seed ^ Math.imul(nextTick + 17, 2654435761));
  const transferIntensity = prev.transferIntensity ?? 1.0;

  const todFactor = getTimeOfDayDemandFactor(nextSimTimeMin);
  const periodBlend = prev.demandPeriod
    ? DEMAND_PERIOD_CONFIG[prev.demandPeriod].arrivalScale * 0.35 + todFactor * 0.65
    : todFactor;

  // 1. Update disruptions remaining time (enables automatic service recovery upon resolution)
  const nextDisruptions = prev.disruptions.map((d) => {
    if (!d.active) return d;
    const rem = Math.max(0, d.remainingMin - safeDt);
    return {
      ...d,
      remainingMin: rem,
      active: rem > 0,
    };
  });

  const activeDisruptions = nextDisruptions.filter((d) => d.active);
  const lineMap = new Map(prev.lines.map((l) => [l.id, l]));

  // 2. Update connections with operational availability, active disruption limits & load factors
  const nextConnections = prev.connections.map((conn) => {
    const isInactive = conn.operationalState === 'inactive';
    const dis = activeDisruptions.find(
      (d) => d.targetType === 'connection' && d.targetId === conn.id
    );

    if (isInactive) {
      return {
        ...conn,
        operationalState: 'inactive' as const,
        activeSpeedLimitKmh: 0,
        loadFactorPct: 0,
        status: 'unavailable' as AssetStatus,
      };
    }

    const speedFactor = dis ? 1 - dis.speedPenaltyPct / 100 : 1;
    const activeSpeedLimitKmh = Math.max(12, Math.round(conn.maxSpeedKmh * speedFactor));
    const trainsOnSegment = prev.trains.filter((t) => {
      const a = t.routeStationIds[t.currentSegmentIndex];
      const b = t.routeStationIds[t.currentSegmentIndex + 1];
      return (
        t.lineId === conn.lineId &&
        ((a === conn.fromStationId && b === conn.toStationId) ||
          (b === conn.fromStationId && a === conn.toStationId))
      );
    });

    const loadFactorPct =
      trainsOnSegment.length > 0
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round(
                (trainsOnSegment.reduce((sum, t) => sum + t.passengerLoad / Math.max(1, t.capacity), 0) /
                  trainsOnSegment.length) *
                  100
              )
            )
          )
        : Math.max(20, Math.round(conn.loadFactorPct * 0.96));

    const status: AssetStatus = dis
      ? dis.severity === 3
        ? 'critical'
        : 'high'
      : conn.signalBlockHealthPct < 70 || conn.trackConditionPct < 68 || loadFactorPct >= 88
        ? 'high'
        : conn.signalBlockHealthPct < 82 || loadFactorPct >= 70
          ? 'elevated'
          : 'nominal';

    return {
      ...conn,
      operationalState: 'active' as const,
      activeSpeedLimitKmh,
      loadFactorPct,
      status,
    };
  });

  const connLookup = buildConnLookup(nextConnections);

  // 3. Generate deterministic passenger arrivals into stations
  const stationArrivalRate = new Map<string, number>();
  const stationExitAccumulator = new Map<string, number>();
  const stationTransferAccumulator = new Map<string, number>();
  const stationBoardingAccumulator = new Map<string, number>();

  const stationDraft = prev.stations.map((st) => {
    const dis = activeDisruptions.find(
      (d) => d.targetType === 'station' && d.targetId === st.id
    );
    const shuttleRelief = st.shuttleReliefActive ? 0.76 : 1.0;
    const meteringFactor = st.meteringActive ? 0.88 : 1.0;
    const diversionFactor = st.routeDiversionActive ? 0.82 : 1.0;
    // Small deterministic ±4% stochastic ripple from scenario seed
    const ripple = 0.96 + rng() * 0.08;
    const arrivalRate =
      st.baseDemandRatePerMin *
      prev.demandMultiplier *
      periodBlend *
      shuttleRelief *
      meteringFactor *
      diversionFactor *
      ripple *
      (dis && dis.failureMode === 'crowd_surge' ? 1.35 : 1.0);

    const addedPax = Math.max(0, Math.round(arrivalRate * safeDt));
    const maxStationOccupancy = Math.round(st.concourseCapacity * 1.15);
    const nextWaiting = Math.min(
      maxStationOccupancy,
      Math.max(0, Math.round(st.currentWaitingPassengers + addedPax))
    );

    stationArrivalRate.set(st.id, Math.round(arrivalRate * 10) / 10);
    stationExitAccumulator.set(st.id, 0);
    stationTransferAccumulator.set(st.id, 0);
    stationBoardingAccumulator.set(st.id, 0);

    return {
      ...st,
      currentWaitingPassengers: nextWaiting,
    };
  });

  const stationIndexMap = new Map(stationDraft.map((s, idx) => [s.id, idx]));
  let stepPassengersTransported = 0;
  let stepTransferPassengers = 0;

  // 4. Advance trains with headway buffer, unavailable-corridor protection, boarding/alighting/transfers
  const nextTrains: Train[] = prev.trains.map((train) => {
    if (train.status === 'out_of_service') {
      return {
        ...train,
        speedKmh: 0,
        passengerLoad: 0,
        dwellRemainingSec: 0,
      };
    }
    const line = lineMap.get(train.lineId);
    if (!line || train.routeStationIds.length < 2) return train;

    const segCount = train.routeStationIds.length - 1;
    let segIdx = Math.max(0, Math.min(segCount - 1, train.currentSegmentIndex));
    let prog = Math.max(0, Math.min(1, train.progressAlongSegment));
    let dir = train.direction;
    let dwellSec = Math.max(0, train.dwellRemainingSec);
    let pax = Math.max(0, Math.min(train.capacity, train.passengerLoad));
    let delaySec = Math.max(0, train.delaySec);
    let status: Train['status'] = train.status;
    let speedKmh = Math.max(0, train.speedKmh);

    const fromId = train.routeStationIds[segIdx];
    const toId = train.routeStationIds[segIdx + 1];
    const conn = connLookup.get(`${train.lineId}:${fromId}:${toId}`);

    if (dwellSec > 0) {
      const targetStationId = dir === 1 ? fromId : toId;
      const stIdx = stationIndexMap.get(targetStationId);
      const st = stIdx !== undefined ? stationDraft[stIdx] : undefined;

      const stationDis = activeDisruptions.find(
        (d) => d.targetType === 'station' && d.targetId === targetStationId
      );
      const capPenalty = stationDis ? 1 - stationDis.capacityPenaltyPct / 100 : 1;

      if (st) {
        // Alighting (never negative, never exceeds onboard pax)
        const alighting = Math.min(
          pax,
          Math.max(0, Math.round(pax * st.alightingRatio * (safeDt / 0.5) * 0.4))
        );
        pax = Math.max(0, pax - alighting);

        // Transfers occur strictly at valid interchange stations with >1 line
        let transfers = 0;
        if (st.isInterchange && st.lineIds.length > 1 && alighting > 0) {
          const baseTransferShare = st.transferRatio ?? 0.32;
          const desiredTransfers = Math.round(
            alighting * Math.min(0.65, baseTransferShare * transferIntensity)
          );
          const concourseHeadroom = Math.max(
            0,
            Math.round(st.concourseCapacity * 1.15) - st.currentWaitingPassengers
          );
          transfers = Math.min(alighting, desiredTransfers, concourseHeadroom);
        }
        const exits = Math.max(0, alighting - transfers);
        st.currentWaitingPassengers = Math.max(0, st.currentWaitingPassengers + transfers);

        stepPassengersTransported += exits;
        stepTransferPassengers += transfers;
        stationExitAccumulator.set(
          st.id,
          (stationExitAccumulator.get(st.id) ?? 0) + exits
        );
        stationTransferAccumulator.set(
          st.id,
          (stationTransferAccumulator.get(st.id) ?? 0) + transfers
        );

        // Boarding capped strictly by waiting queue, train spare capacity, and platform boarding rate
        const freeSpace = Math.max(0, train.capacity - pax);
        const headwayBoost = line.headwayMin < line.baseHeadwayMin ? 1.12 : 1.0;
        const maxBoard = Math.max(0, Math.round(st.boardingRatePerMin * safeDt * capPenalty * headwayBoost));
        const boarding = Math.min(st.currentWaitingPassengers, freeSpace, maxBoard);
        pax = Math.min(train.capacity, pax + boarding);
        st.currentWaitingPassengers = Math.max(0, st.currentWaitingPassengers - boarding);
        stationBoardingAccumulator.set(
          st.id,
          (stationBoardingAccumulator.get(st.id) ?? 0) + boarding
        );
      }

      const nextDwell = Math.max(0, dwellSec - safeDt * 60);
      if (stationDis) {
        delaySec = Math.min(1800, delaySec + Math.round(safeDt * 18 * stationDis.severity));
      } else {
        // Gradual recovery during clean dwells
        delaySec = Math.max(0, delaySec - Math.round(safeDt * 4));
      }
      dwellSec = nextDwell;

      // Before departing dwell, verify the upcoming track segment is active
      if (nextDwell === 0 && conn?.operationalState === 'inactive') {
        const altSegIdx = dir === 1 ? segIdx - 1 : segIdx + 1;
        if (
          altSegIdx >= 0 &&
          altSegIdx < segCount &&
          isSegmentAvailable(
            connLookup,
            train.lineId,
            train.routeStationIds[altSegIdx],
            train.routeStationIds[altSegIdx + 1]
          )
        ) {
          dir = dir === 1 ? -1 : 1;
          segIdx = altSegIdx;
          prog = dir === 1 ? 0 : 1;
          status = 'running';
        } else {
          status = 'held';
          speedKmh = 0;
          delaySec = Math.min(1800, delaySec + Math.round(safeDt * 30));
          return {
            ...train,
            currentSegmentIndex: segIdx,
            progressAlongSegment: prog,
            direction: dir,
            speedKmh: 0,
            passengerLoad: pax,
            delaySec,
            status: 'held',
            dwellRemainingSec: 0,
          };
        }
      } else {
        status = nextDwell > 0 ? 'dwelling' : delaySec > 90 ? 'delayed' : 'running';
      }
      speedKmh = 0;
    } else {
      // Running state: check if train is on an unavailable segment
      const currentSegInactive = !conn || conn.operationalState === 'inactive';

      if (currentSegInactive && (prog <= 0.05 || prog >= 0.95)) {
        // Turn back safely at boundary rather than traversing an inactive corridor
        const altSegIdx = dir === 1 ? segIdx - 1 : segIdx + 1;
        if (
          altSegIdx >= 0 &&
          altSegIdx < segCount &&
          isSegmentAvailable(
            connLookup,
            train.lineId,
            train.routeStationIds[altSegIdx],
            train.routeStationIds[altSegIdx + 1]
          )
        ) {
          dir = dir === 1 ? -1 : 1;
          segIdx = altSegIdx;
          prog = dir === 1 ? 0.04 : 0.96;
        } else {
          return {
            ...train,
            currentSegmentIndex: segIdx,
            progressAlongSegment: prog,
            direction: dir,
            speedKmh: 0,
            passengerLoad: pax,
            delaySec: Math.min(1800, delaySec + Math.round(safeDt * 25)),
            status: 'held',
            dwellRemainingSec: 0,
          };
        }
      }

      // Check headway buffer against leading train on same line & direction
      const myPos = segIdx + prog;
      let heldByLead = false;
      for (const other of prev.trains) {
        if (
          other.id === train.id ||
          other.status === 'out_of_service' ||
          other.lineId !== train.lineId ||
          other.direction !== dir
        ) {
          continue;
        }
        const otherPos = other.currentSegmentIndex + other.progressAlongSegment;
        const gap = dir === 1 ? otherPos - myPos : myPos - otherPos;
        if (gap > 0 && gap < 0.34) {
          heldByLead = true;
          break;
        }
      }

      const headwayScale = line.baseHeadwayMin / Math.max(2.4, line.headwayMin);
      const activeConn = connLookup.get(
        `${train.lineId}:${train.routeStationIds[segIdx]}:${train.routeStationIds[segIdx + 1]}`
      );
      const baseLimit =
        activeConn && activeConn.operationalState !== 'inactive'
          ? activeConn.activeSpeedLimitKmh
          : currentSegInactive
            ? 14 // Crawl safely out of newly closed block to nearest station
            : line.baseSpeedKmh;

      const effectiveSpeed = heldByLead
        ? Math.max(8, Math.round(baseLimit * 0.25))
        : Math.round(baseLimit * (0.94 + 0.06 * headwayScale));

      speedKmh = effectiveSpeed;
      const distKm = activeConn ? activeConn.distanceKm : 2.1;
      const deltaProg = ((effectiveSpeed / 60) * safeDt) / Math.max(0.5, distKm);

      const expectedSpeed = activeConn ? activeConn.maxSpeedKmh : line.baseSpeedKmh;
      if (heldByLead || effectiveSpeed < expectedSpeed * 0.78 || currentSegInactive) {
        delaySec = Math.min(1800, delaySec + Math.round(safeDt * 24));
        status = heldByLead ? 'held' : 'delayed';
      } else {
        // Post-disruption schedule recovery on healthy corridors
        delaySec = Math.max(0, delaySec - Math.round(safeDt * 12));
        status = delaySec > 90 ? 'delayed' : 'running';
      }

      prog += dir * deltaProg;

      if (dir === 1 && prog >= 1) {
        prog = 0;
        const arrivedStationId = train.routeStationIds[segIdx + 1];
        const skipStop = line.skipStopStationIds.includes(arrivedStationId);
        const atShortTurnEnd =
          line.shortTurnEnabled &&
          line.shortTurnRange &&
          segIdx + 1 >= line.shortTurnRange[1];

        const nextSegActive =
          segIdx + 1 < segCount &&
          isSegmentAvailable(
            connLookup,
            train.lineId,
            train.routeStationIds[segIdx + 1],
            train.routeStationIds[segIdx + 2]
          );

        if (segIdx + 1 >= segCount || atShortTurnEnd || !nextSegActive) {
          if (line.isLoop && nextSegActive && !atShortTurnEnd) {
            segIdx = 0;
          } else {
            dir = -1;
            prog = 1;
          }
        } else {
          segIdx += 1;
        }

        if (!skipStop) {
          const stIdx = stationIndexMap.get(arrivedStationId);
          const st = stIdx !== undefined ? stationDraft[stIdx] : undefined;
          const loadRatio = st ? st.currentWaitingPassengers / Math.max(1, st.platformCapacity) : 0.3;
          dwellSec = Math.round((st?.dwellTimeSec ?? 28) * (0.85 + Math.min(0.6, loadRatio * 0.5)));
          status = 'dwelling';
          speedKmh = 0;
        }
      } else if (dir === -1 && prog <= 0) {
        prog = 1;
        const arrivedStationId = train.routeStationIds[segIdx];
        const skipStop = line.skipStopStationIds.includes(arrivedStationId);
        const atShortTurnStart =
          line.shortTurnEnabled &&
          line.shortTurnRange &&
          segIdx <= line.shortTurnRange[0];

        const prevSegActive =
          segIdx > 0 &&
          isSegmentAvailable(
            connLookup,
            train.lineId,
            train.routeStationIds[segIdx - 1],
            train.routeStationIds[segIdx]
          );

        if (segIdx <= 0 || atShortTurnStart || !prevSegActive) {
          dir = 1;
          prog = 0;
        } else {
          segIdx -= 1;
        }

        if (!skipStop) {
          const stIdx = stationIndexMap.get(arrivedStationId);
          const st = stIdx !== undefined ? stationDraft[stIdx] : undefined;
          const loadRatio = st ? st.currentWaitingPassengers / Math.max(1, st.platformCapacity) : 0.3;
          dwellSec = Math.round((st?.dwellTimeSec ?? 28) * (0.85 + Math.min(0.6, loadRatio * 0.5)));
          status = 'dwelling';
          speedKmh = 0;
        }
      }
    }

    return {
      ...train,
      currentSegmentIndex: Math.max(0, Math.min(segCount - 1, segIdx)),
      progressAlongSegment: Math.max(0, Math.min(1, prog)),
      direction: dir,
      speedKmh: Math.max(0, speedKmh),
      passengerLoad: Math.max(0, Math.min(train.capacity, pax)),
      delaySec: Math.max(0, delaySec),
      status,
      dwellRemainingSec: Math.max(0, dwellSec),
    };
  });

  // 5. Refresh station statuses & per-minute entry/exit/transfer telemetry
  const nextStations = stationDraft.map((st) => {
    const loadPct = (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100;
    const dis = activeDisruptions.find(
      (d) => d.targetType === 'station' && d.targetId === st.id
    );
    let status: AssetStatus = 'nominal';
    if (dis?.severity === 3 || loadPct >= 90) status = 'critical';
    else if (dis || loadPct >= 75 || st.infrastructure.signalHealthPct < 68) status = 'high';
    else if (loadPct >= 55 || st.infrastructure.signalHealthPct < 82) status = 'elevated';

    const exitsThisStep = stationExitAccumulator.get(st.id) ?? 0;
    const transfersThisStep = stationTransferAccumulator.get(st.id) ?? 0;
    const boardingsThisStep = stationBoardingAccumulator.get(st.id) ?? 0;
    const entryRate = stationArrivalRate.get(st.id) ?? st.baseDemandRatePerMin;
    const instantExitRate = exitsThisStep / safeDt;
    const instantTransferRate = transfersThisStep / safeDt;
    const instantBoardingRate = boardingsThisStep / safeDt;
    const prevExitRate = st.lastExitRatePerMin ?? 0;
    const prevTransferRate = st.lastTransferRatePerMin ?? 0;
    const prevBoardingRate = st.lastBoardingRatePerMin ?? st.boardingRatePerMin * 0.45;

    const smoothedExitRate =
      instantExitRate > 0
        ? Math.round((prevExitRate * 0.45 + instantExitRate * 0.55) * 10) / 10
        : Math.round(prevExitRate * 0.85 * 10) / 10;

    const smoothedBoardingRate =
      instantBoardingRate > 0
        ? Math.round((prevBoardingRate * 0.45 + instantBoardingRate * 0.55) * 10) / 10
        : Math.round(prevBoardingRate * 0.88 * 10) / 10;

    const smoothedTransferRate =
      !st.isInterchange || st.lineIds.length <= 1
        ? 0
        : instantTransferRate > 0
          ? Math.round((prevTransferRate * 0.45 + instantTransferRate * 0.55) * 10) / 10
          : Math.round(prevTransferRate * 0.85 * 10) / 10;

    return {
      ...st,
      status,
      lastEntryRatePerMin: entryRate,
      lastExitRatePerMin: smoothedExitRate,
      lastTransferRatePerMin: smoothedTransferRate,
      lastBoardingRatePerMin: smoothedBoardingRate,
      cumulativeDelayedPassengers:
        st.cumulativeDelayedPassengers +
        (loadPct >= 75 ? Math.round(st.currentWaitingPassengers * 0.04) : 0),
    };
  });

  const predictions = evaluateAllFailurePredictions(nextStations, nextConnections);

  // 6. Compute exact aggregate operational KPIs
  const totalWaiting = nextStations.reduce((s, st) => s + st.currentWaitingPassengers, 0);
  const totalPlatformCap = nextStations.reduce((s, st) => s + st.platformCapacity, 0);
  const operationalTrains = nextTrains.filter((t) => t.status !== 'out_of_service');
  const totalOnboard = operationalTrains.reduce((s, t) => s + t.passengerLoad, 0);
  const totalTrainCap = operationalTrains.reduce((s, t) => s + t.capacity, 0);

  const stationOccupancyPct =
    Math.round((totalWaiting / Math.max(1, totalPlatformCap)) * 1000) / 10;
  const trainUtilizationPct =
    Math.round((totalOnboard / Math.max(1, totalTrainCap)) * 1000) / 10;

  const networkLoadPct =
    Math.round(
      ((totalWaiting + totalOnboard) / Math.max(1, totalPlatformCap + totalTrainCap)) * 1000
    ) / 10;

  const openConnectionsCount = nextConnections.filter(
    (c) => c.operationalState !== 'inactive' && c.status !== 'critical'
  ).length;
  const networkAvailabilityPct =
    Math.round((openConnectionsCount / Math.max(1, nextConnections.length)) * 1000) / 10;

  const avgHeadway =
    prev.lines.reduce((s, l) => s + l.headwayMin, 0) / Math.max(1, prev.lines.length);
  const avgDelayMin =
    operationalTrains.reduce((s, t) => s + t.delaySec, 0) / Math.max(1, operationalTrains.length) / 60;
  const backlogPenaltyMin = Math.max(0, (totalWaiting / Math.max(1, totalPlatformCap) - 0.5) * 3.8);

  const avgWaitTimeMin =
    Math.round((avgHeadway / 2 + avgDelayMin * 0.65 + backlogPenaltyMin) * 100) / 100;

  const baseAvgHeadway =
    prev.lines.reduce((s, l) => s + l.baseHeadwayMin, 0) / Math.max(1, prev.lines.length);
  const baselineWaitTimeMin =
    Math.round((baseAvgHeadway / 2 + avgDelayMin * 0.8 + backlogPenaltyMin * 1.25) * 100) / 100;

  const delayedTrains = operationalTrains.filter((t) => t.delaySec > 90 || t.status === 'held').length;
  const onTimePerformancePct =
    Math.round(((operationalTrains.length - delayedTrains) / Math.max(1, operationalTrains.length)) * 1000) /
    10;

  const overcrowdedStationsCount = nextStations.filter(
    (s) => s.currentWaitingPassengers / Math.max(1, s.platformCapacity) >= 0.75
  ).length;

  const highRiskAssetsCount = predictions.filter(
    (p) => p.riskTier === 'high' || p.riskTier === 'critical'
  ).length;

  const totalPassengersTransported =
    (prev.totalPassengersTransported ?? 0) + stepPassengersTransported;
  const smoothedTransfersPerMin = nextStations.reduce(
    (sum, st) => sum + (st.lastTransferRatePerMin ?? 0),
    0
  );
  const transferPassengersPerHour = Math.round(
    Math.max(smoothedTransfersPerMin, stepTransferPassengers / safeDt) * 60
  );

  const throughputPerHour = Math.round(
    operationalTrains.reduce((sum, t) => sum + t.passengerLoad * (t.speedKmh > 0 ? 1.85 : 0.9), 0) * 1.4
  );

  const timeLabel = formatSimClock(nextSimTimeMin);

  // 7. Generate deterministic threshold-driven alerts
  const alerts: AlertNotification[] = [];
  for (const conn of nextConnections) {
    if (conn.operationalState === 'inactive') {
      alerts.push({
        id: `ALR-OFF-${conn.id}`,
        timestampLabel: timeLabel,
        severity: 'warning',
        category: 'disruption',
        title: `Corridor Closed: ${conn.code}`,
        detail: `${conn.fromStationId} ↔ ${conn.toStationId} unavailable · trains short-turning at boundary`,
        targetId: conn.id,
        read: false,
      });
    }
  }

  for (const dis of activeDisruptions) {
    alerts.push({
      id: `ALR-DIS-${dis.id}`,
      timestampLabel: timeLabel,
      severity: dis.severity === 3 ? 'critical' : 'warning',
      category: 'disruption',
      title: dis.title,
      detail: `${dis.targetName} · ${dis.speedPenaltyPct}% speed penalty · ${Math.ceil(dis.remainingMin)}m remaining`,
      targetId: dis.targetId,
      read: false,
    });
  }

  for (const st of nextStations) {
    const loadPct = Math.round((st.currentWaitingPassengers / st.platformCapacity) * 100);
    if (loadPct >= 82) {
      alerts.push({
        id: `ALR-CG-${st.id}`,
        timestampLabel: timeLabel,
        severity: loadPct >= 90 ? 'critical' : 'warning',
        category: 'congestion',
        title: `Platform Saturation at ${st.name}`,
        detail: `${st.currentWaitingPassengers} waiting (${loadPct}% of ${st.platformCapacity} platform capacity)`,
        targetId: st.id,
        read: false,
      });
    }
  }

  for (const pred of predictions.slice(0, 3)) {
    if (pred.riskTier === 'high' || pred.riskTier === 'critical') {
      alerts.push({
        id: `ALR-PR-${pred.assetId}`,
        timestampLabel: timeLabel,
        severity: pred.riskTier === 'critical' ? 'critical' : 'warning',
        category: 'predictive',
        title: `Elevated Failure Risk: ${pred.assetName}`,
        detail: `${pred.failureProbabilityPct}% failure probability · RUL ~${pred.estimatedRulHours}h · ${pred.primaryDriver}`,
        targetId: pred.assetId,
        read: false,
      });
    }
  }

  const metrics: SimulationMetrics = {
    simTimeMin: nextSimTimeMin,
    timeLabel,
    tickCount: nextTick,
    activeTrains: operationalTrains.length,
    delayedTrains,
    avgWaitTimeMin,
    baselineWaitTimeMin,
    networkLoadPct,
    stationOccupancyPct,
    trainUtilizationPct,
    networkAvailabilityPct,
    onTimePerformancePct,
    overcrowdedStationsCount,
    highRiskAssetsCount,
    totalPassengersWaiting: totalWaiting,
    totalPassengersOnboard: totalOnboard,
    totalPassengersTransported,
    transferPassengersPerHour,
    throughputPerHour,
    activeDisruptionsCount: activeDisruptions.length,
  };

  return {
    nextState: {
      ...prev,
      simTimeMin: nextSimTimeMin,
      tickCount: nextTick,
      demandPeriod: prev.demandPeriod,
      transferIntensity,
      seed,
      totalPassengersTransported,
      lines: prev.lines,
      stations: nextStations,
      connections: nextConnections,
      trains: nextTrains,
      disruptions: nextDisruptions,
    },
    metrics,
    predictions,
    alerts,
  };
}

/**
 * Advances simulation deterministically by a chosen interval in sub-steps of 0.5 minutes
 */
export function advanceSimulationByInterval(
  initialState: SimulationState,
  intervalMinutes: number,
  subStepMin = 0.5
): {
  nextState: SimulationState;
  metrics: SimulationMetrics;
  predictions: FailurePrediction[];
  alerts: AlertNotification[];
  historyPoints: SimulationHistoryPoint[];
} {
  const steps = Math.max(1, Math.round(intervalMinutes / subStepMin));
  let current = initialState;
  let last = stepSimulation(current, subStepMin);
  const historyPoints: SimulationHistoryPoint[] = [
    {
      tick: last.metrics.tickCount,
      timeLabel: last.metrics.timeLabel,
      avgWaitTimeMin: last.metrics.avgWaitTimeMin,
      networkLoadPct: last.metrics.networkLoadPct,
      onTimePerformancePct: last.metrics.onTimePerformancePct,
      totalWaitingPax: last.metrics.totalPassengersWaiting,
      totalOnboardPax: last.metrics.totalPassengersOnboard,
      throughputPerHour: last.metrics.throughputPerHour,
    },
  ];
  current = last.nextState;

  for (let i = 1; i < steps; i++) {
    last = stepSimulation(current, subStepMin);
    current = last.nextState;
    historyPoints.push({
      tick: last.metrics.tickCount,
      timeLabel: last.metrics.timeLabel,
      avgWaitTimeMin: last.metrics.avgWaitTimeMin,
      networkLoadPct: last.metrics.networkLoadPct,
      onTimePerformancePct: last.metrics.onTimePerformancePct,
      totalWaitingPax: last.metrics.totalPassengersWaiting,
      totalOnboardPax: last.metrics.totalPassengersOnboard,
      throughputPerHour: last.metrics.throughputPerHour,
    });
  }

  return {
    nextState: last.nextState,
    metrics: last.metrics,
    predictions: last.predictions,
    alerts: last.alerts,
    historyPoints,
  };
}

export function classifyStationCrowdingTier(utilizationPct: number): CrowdingTier {
  if (utilizationPct >= 90) return 'Critical Overcrowding';
  if (utilizationPct >= 75) return 'High Congestion';
  if (utilizationPct >= 55) return 'Elevated';
  return 'Normal';
}

export function computeStationPassengerFlowMetrics(
  stations: Station[],
  lines: MetroLine[],
  trains: Train[]
): StationPassengerFlowMetric[] {
  const lineMap = new Map(lines.map((l) => [l.id, l]));

  return stations.map((st) => {
    const utilizationPct = Math.round(
      (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 1000
    ) / 10;
    // Platform footprint modeled as ~1.8 pax per sqm at 100% platformCapacity (i.e. 180 pax/100m² nominal cap)
    const densityPaxPer100Sqm = Math.round(utilizationPct * 1.8 * 10) / 10;

    const servingLines = st.lineIds
      .map((lid) => lineMap.get(lid))
      .filter((l): l is MetroLine => Boolean(l));
    const avgServingHeadway =
      servingLines.length > 0
        ? servingLines.reduce((sum, l) => sum + l.headwayMin, 0) / servingLines.length
        : 4.5;

    const servingTrains = trains.filter(
      (t) =>
        t.status !== 'out_of_service' &&
        (st.lineIds.includes(t.lineId) ||
          t.routeStationIds[t.currentSegmentIndex] === st.id ||
          t.routeStationIds[t.currentSegmentIndex + 1] === st.id)
    );
    const avgServingTrainOccupancyPct =
      servingTrains.length > 0
        ? Math.round(
            (servingTrains.reduce((s, t) => s + t.passengerLoad / Math.max(1, t.capacity), 0) /
              servingTrains.length) *
              1000
          ) / 10
        : 0;
    const avgServingDelayMin =
      servingTrains.length > 0
        ? servingTrains.reduce((s, t) => s + t.delaySec, 0) / servingTrains.length / 60
        : 0;

    const queueOverflowRatio = Math.max(0, utilizationPct / 100 - 0.65);
    const estimatedWaitMin = Math.round(
      (avgServingHeadway / (2 * Math.max(1, servingLines.length * 0.65)) +
        avgServingDelayMin * 0.6 +
        queueOverflowRatio * 4.5) *
        100
    ) / 100;

    const arrivalRatePerMin = st.lastEntryRatePerMin ?? st.baseDemandRatePerMin;
    const boardingRatePerMin =
      st.lastBoardingRatePerMin ?? Math.round(Math.min(st.boardingRatePerMin, arrivalRatePerMin * 0.92) * 10) / 10;
    const alightingRatePerMin =
      st.lastExitRatePerMin ?? Math.round(arrivalRatePerMin * st.alightingRatio * 10) / 10;
    const transferRatePerMin = st.isInterchange ? st.lastTransferRatePerMin ?? 0 : 0;

    const throughputPaxPerHour = Math.round((boardingRatePerMin + alightingRatePerMin) * 60);
    const crowdingTier = classifyStationCrowdingTier(utilizationPct);

    return {
      stationId: st.id,
      stationCode: st.code,
      stationName: st.name,
      lineIds: st.lineIds,
      isInterchange: st.isInterchange,
      waitingPassengers: st.currentWaitingPassengers,
      platformCapacity: st.platformCapacity,
      concourseCapacity: st.concourseCapacity,
      utilizationPct,
      densityPaxPer100Sqm,
      arrivalRatePerMin,
      boardingRatePerMin,
      alightingRatePerMin,
      transferRatePerMin,
      estimatedWaitMin,
      throughputPaxPerHour,
      avgServingTrainOccupancyPct,
      crowdingTier,
      status: st.status,
    };
  });
}
