import {
  AlertNotification,
  AssetStatus,
  DisruptionEvent,
  FailurePrediction,
  MetroLine,
  OptimizationStrategy,
  RailwayConnection,
  SimulationMetrics,
  Station,
  Train,
} from '../types/metro';
import { evaluateAllFailurePredictions } from './predictiveEngine';

export interface SimulationState {
  simTimeMin: number;
  tickCount: number;
  demandMultiplier: number;
  lines: MetroLine[];
  stations: Station[];
  connections: RailwayConnection[];
  trains: Train[];
  disruptions: DisruptionEvent[];
  appliedStrategyIds: string[];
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
  const hour = (simTimeMin % 1440) / 60;
  const amPeak = 0.72 * Math.exp(-Math.pow((hour - 8.5) / 1.75, 2));
  const pmPeak = 0.68 * Math.exp(-Math.pow((hour - 18.0) / 2.0, 2));
  const eveningEvent = 0.35 * Math.exp(-Math.pow((hour - 21.25) / 1.1, 2));
  const nightDip = hour < 5 || hour > 23.2 ? -0.32 : 0;
  return Math.max(0.3, Math.round((0.68 + amPeak + pmPeak + eveningEvent + nightDip) * 100) / 100);
}

export function applyStrategyEffectsToState(
  lines: MetroLine[],
  stations: Station[],
  strategy: OptimizationStrategy,
  enable: boolean
): { lines: MetroLine[]; stations: Station[] } {
  const nextLines = lines.map((l) => {
    if (l.id !== strategy.targetLineId) return l;
    if (strategy.category === 'headway_compression') {
      const targetHeadway = enable
        ? Math.max(2.6, Math.round((l.baseHeadwayMin - 1.1) * 10) / 10)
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
    if (strategy.category !== 'shuttle_metering') return st;
    if (!strategy.targetStationIds.includes(st.id)) return st;
    return {
      ...st,
      meteringActive: enable,
      shuttleReliefActive: enable,
    };
  });

  return { lines: nextLines, stations: nextStations };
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
  const nextSimTimeMin = prev.simTimeMin + dtMinutes;
  const nextTick = prev.tickCount + 1;
  const todFactor = getTimeOfDayDemandFactor(nextSimTimeMin);

  // 1. Update disruptions remaining time
  const nextDisruptions = prev.disruptions.map((d) => {
    if (!d.active) return d;
    const rem = Math.max(0, d.remainingMin - dtMinutes);
    return {
      ...d,
      remainingMin: rem,
      active: rem > 0,
    };
  });

  const activeDisruptions = nextDisruptions.filter((d) => d.active);
  const lineMap = new Map(prev.lines.map((l) => [l.id, l]));

  // 2. Update connections with active disruption speed limits & load factors
  const nextConnections = prev.connections.map((conn) => {
    const dis = activeDisruptions.find(
      (d) => d.targetType === 'connection' && d.targetId === conn.id
    );
    const speedFactor = dis ? 1 - dis.speedPenaltyPct / 100 : 1;
    const activeSpeedLimitKmh = Math.max(
      12,
      Math.round(conn.maxSpeedKmh * speedFactor)
    );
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
        ? Math.round(
            (trainsOnSegment.reduce((sum, t) => sum + t.passengerLoad / t.capacity, 0) /
              trainsOnSegment.length) *
              100
          )
        : Math.max(25, Math.round(conn.loadFactorPct * 0.96));

    const status: AssetStatus = dis
      ? dis.severity === 3
        ? 'critical'
        : 'high'
      : conn.signalBlockHealthPct < 70 || conn.trackConditionPct < 68
        ? 'high'
        : conn.signalBlockHealthPct < 82
          ? 'elevated'
          : 'nominal';

    return {
      ...conn,
      activeSpeedLimitKmh,
      loadFactorPct,
      status,
    };
  });

  const connLookup = new Map<string, RailwayConnection>();
  for (const c of nextConnections) {
    connLookup.set(`${c.lineId}:${c.fromStationId}:${c.toStationId}`, c);
    if (c.bidirectional) {
      connLookup.set(`${c.lineId}:${c.toStationId}:${c.fromStationId}`, c);
    }
  }

  // Clone stations for mutable passenger accumulation & boarding
  const stationDraft = prev.stations.map((st) => {
    const dis = activeDisruptions.find(
      (d) => d.targetType === 'station' && d.targetId === st.id
    );
    const shuttleRelief = st.shuttleReliefActive ? 0.76 : 1.0;
    const meteringFactor = st.meteringActive ? 0.88 : 1.0;
    const arrivalRate =
      st.baseDemandRatePerMin *
      prev.demandMultiplier *
      todFactor *
      shuttleRelief *
      meteringFactor *
      (dis && dis.failureMode === 'crowd_surge' ? 1.35 : 1.0);

    const addedPax = arrivalRate * dtMinutes;
    return {
      ...st,
      currentWaitingPassengers: Math.min(
        Math.round(st.concourseCapacity * 1.15),
        Math.round(st.currentWaitingPassengers + addedPax)
      ),
    };
  });

  const stationIndexMap = new Map(stationDraft.map((s, idx) => [s.id, idx]));

  // 3. Advance trains with safe headway spacing & station boarding/alighting
  const nextTrains: Train[] = prev.trains.map((train) => {
    const line = lineMap.get(train.lineId);
    if (!line) return train;

    const segCount = train.routeStationIds.length - 1;
    let segIdx = train.currentSegmentIndex;
    let prog = train.progressAlongSegment;
    let dir = train.direction;
    let dwellSec = train.dwellRemainingSec;
    let pax = train.passengerLoad;
    let delaySec = train.delaySec;
    let status: Train['status'] = train.status;
    let speedKmh = train.speedKmh;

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
        const alighting = Math.round(pax * st.alightingRatio * (dtMinutes / 0.5) * 0.45);
        pax = Math.max(20, pax - alighting);
        const freeSpace = Math.max(0, train.capacity - pax);
        const maxBoard = Math.round(st.boardingRatePerMin * dtMinutes * capPenalty);
        const boarding = Math.min(st.currentWaitingPassengers, freeSpace, maxBoard);
        pax += boarding;
        st.currentWaitingPassengers = Math.max(0, st.currentWaitingPassengers - boarding);
      }

      const nextDwell = Math.max(0, dwellSec - dtMinutes * 60);
      if (stationDis) {
        delaySec += Math.round(dtMinutes * 18 * stationDis.severity);
      }
      dwellSec = nextDwell;
      status = nextDwell > 0 ? 'dwelling' : 'running';
      speedKmh = 0;
    } else {
      // Check headway buffer against leading train on same line & direction
      const myPos = segIdx + prog;
      let heldByLead = false;
      for (const other of prev.trains) {
        if (other.id === train.id || other.lineId !== train.lineId || other.direction !== dir) {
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
      const baseLimit = conn ? conn.activeSpeedLimitKmh : line.baseSpeedKmh;
      const effectiveSpeed = heldByLead
        ? Math.round(baseLimit * 0.25)
        : Math.round(baseLimit * (0.94 + 0.06 * headwayScale));

      speedKmh = effectiveSpeed;
      const distKm = conn ? conn.distanceKm : 2.1;
      const deltaProg = ((effectiveSpeed / 60) * dtMinutes) / Math.max(0.5, distKm);

      const expectedSpeed = conn ? conn.maxSpeedKmh : line.baseSpeedKmh;
      if (heldByLead || effectiveSpeed < expectedSpeed * 0.78) {
        delaySec = Math.min(1800, delaySec + Math.round(dtMinutes * 26));
        status = heldByLead ? 'held' : 'delayed';
      } else {
        delaySec = Math.max(0, delaySec - Math.round(dtMinutes * 6));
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

        if (segIdx + 1 >= segCount || atShortTurnEnd) {
          if (line.isLoop) {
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
          const loadRatio = st ? st.currentWaitingPassengers / st.platformCapacity : 0.3;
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

        if (segIdx <= 0 || atShortTurnStart) {
          dir = 1;
          prog = 0;
        } else {
          segIdx -= 1;
        }

        if (!skipStop) {
          const stIdx = stationIndexMap.get(arrivedStationId);
          const st = stIdx !== undefined ? stationDraft[stIdx] : undefined;
          const loadRatio = st ? st.currentWaitingPassengers / st.platformCapacity : 0.3;
          dwellSec = Math.round((st?.dwellTimeSec ?? 28) * (0.85 + Math.min(0.6, loadRatio * 0.5)));
          status = 'dwelling';
          speedKmh = 0;
        }
      }
    }

    return {
      ...train,
      currentSegmentIndex: segIdx,
      progressAlongSegment: Math.max(0, Math.min(1, prog)),
      direction: dir,
      speedKmh,
      passengerLoad: pax,
      delaySec,
      status,
      dwellRemainingSec: dwellSec,
    };
  });

  // 4. Refresh station statuses & predictive failure risk
  const nextStations = stationDraft.map((st) => {
    const loadPct = (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100;
    const dis = activeDisruptions.find(
      (d) => d.targetType === 'station' && d.targetId === st.id
    );
    let status: AssetStatus = 'nominal';
    if (dis?.severity === 3 || loadPct >= 95) status = 'critical';
    else if (dis || loadPct >= 78 || st.infrastructure.signalHealthPct < 70) status = 'high';
    else if (loadPct >= 58 || st.infrastructure.signalHealthPct < 82) status = 'elevated';

    return {
      ...st,
      status,
      cumulativeDelayedPassengers:
        st.cumulativeDelayedPassengers +
        (loadPct >= 75 ? Math.round(st.currentWaitingPassengers * 0.04) : 0),
    };
  });

  const predictions = evaluateAllFailurePredictions(nextStations, nextConnections);

  // 5. Compute exact aggregate operational KPIs
  const totalWaiting = nextStations.reduce((s, st) => s + st.currentWaitingPassengers, 0);
  const totalPlatformCap = nextStations.reduce((s, st) => s + st.platformCapacity, 0);
  const totalOnboard = nextTrains.reduce((s, t) => s + t.passengerLoad, 0);
  const totalTrainCap = nextTrains.reduce((s, t) => s + t.capacity, 0);

  const networkLoadPct =
    Math.round(
      ((totalWaiting + totalOnboard) / Math.max(1, totalPlatformCap + totalTrainCap)) * 1000
    ) / 10;

  const avgHeadway =
    prev.lines.reduce((s, l) => s + l.headwayMin, 0) / Math.max(1, prev.lines.length);
  const avgDelayMin =
    nextTrains.reduce((s, t) => s + t.delaySec, 0) / Math.max(1, nextTrains.length) / 60;
  const backlogPenaltyMin = Math.max(0, (totalWaiting / Math.max(1, totalPlatformCap) - 0.5) * 3.8);

  const avgWaitTimeMin =
    Math.round((avgHeadway / 2 + avgDelayMin * 0.65 + backlogPenaltyMin) * 100) / 100;

  const baseAvgHeadway =
    prev.lines.reduce((s, l) => s + l.baseHeadwayMin, 0) / Math.max(1, prev.lines.length);
  const baselineWaitTimeMin =
    Math.round((baseAvgHeadway / 2 + avgDelayMin * 0.8 + backlogPenaltyMin * 1.25) * 100) / 100;

  const delayedTrains = nextTrains.filter((t) => t.delaySec > 90).length;
  const onTimePerformancePct =
    Math.round(((nextTrains.length - delayedTrains) / Math.max(1, nextTrains.length)) * 1000) /
    10;

  const overcrowdedStationsCount = nextStations.filter(
    (s) => s.currentWaitingPassengers / Math.max(1, s.platformCapacity) >= 0.78
  ).length;

  const highRiskAssetsCount = predictions.filter(
    (p) => p.riskTier === 'high' || p.riskTier === 'critical'
  ).length;

  const throughputPerHour = Math.round(
    nextTrains.reduce((sum, t) => sum + (t.passengerLoad * (t.speedKmh > 0 ? 1.85 : 0.9)), 0) * 1.4
  );

  const timeLabel = formatSimClock(nextSimTimeMin);

  // 6. Generate deterministic threshold-driven alerts
  const alerts: AlertNotification[] = [];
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
        severity: loadPct >= 95 ? 'critical' : 'warning',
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
    activeTrains: nextTrains.length,
    delayedTrains,
    avgWaitTimeMin,
    baselineWaitTimeMin,
    networkLoadPct,
    onTimePerformancePct,
    overcrowdedStationsCount,
    highRiskAssetsCount,
    totalPassengersWaiting: totalWaiting,
    totalPassengersOnboard: totalOnboard,
    throughputPerHour,
    activeDisruptionsCount: activeDisruptions.length,
  };

  return {
    nextState: {
      ...prev,
      simTimeMin: nextSimTimeMin,
      tickCount: nextTick,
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
