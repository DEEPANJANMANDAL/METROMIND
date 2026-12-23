import {
  CascadingStationImpact,
  CascadingTimelinePoint,
  DisruptionCascadeResult,
  FailureMode,
  MetroLine,
  RailwayConnection,
  Station,
} from '../types/metro';

export interface DisruptionInput {
  targetType: 'station' | 'connection';
  targetId: string;
  failureMode: FailureMode;
  severity: 1 | 2 | 3;
  durationMin: number;
}

export function getFailureModePenalties(
  failureMode: FailureMode,
  severity: 1 | 2 | 3
): { speedPenaltyPct: number; capacityPenaltyPct: number; label: string } {
  const sevScale = severity === 1 ? 0.65 : severity === 2 ? 1.0 : 1.35;
  switch (failureMode) {
    case 'signal_fault':
      return {
        speedPenaltyPct: Math.min(85, Math.round(45 * sevScale)),
        capacityPenaltyPct: Math.min(60, Math.round(28 * sevScale)),
        label: 'Signal Block Interlocking Fault',
      };
    case 'traction_power_drop':
      return {
        speedPenaltyPct: Math.min(90, Math.round(55 * sevScale)),
        capacityPenaltyPct: Math.min(70, Math.round(35 * sevScale)),
        label: 'Traction Power Voltage Drop',
      };
    case 'track_circuit_failure':
      return {
        speedPenaltyPct: Math.min(80, Math.round(50 * sevScale)),
        capacityPenaltyPct: Math.min(55, Math.round(25 * sevScale)),
        label: 'Track Circuit Occupancy Fault',
      };
    case 'platform_closure':
      return {
        speedPenaltyPct: Math.min(65, Math.round(35 * sevScale)),
        capacityPenaltyPct: Math.min(85, Math.round(55 * sevScale)),
        label: 'Platform Gate / Track Berth Closure',
      };
    case 'rolling_stock_stall':
      return {
        speedPenaltyPct: Math.min(95, Math.round(68 * sevScale)),
        capacityPenaltyPct: Math.min(75, Math.round(45 * sevScale)),
        label: 'Disabled Consist Blocking Corridor',
      };
    case 'crowd_surge':
      return {
        speedPenaltyPct: Math.min(40, Math.round(18 * sevScale)),
        capacityPenaltyPct: Math.min(70, Math.round(40 * sevScale)),
        label: 'Extreme Platform Crowd Saturation',
      };
  }
}

export function simulateDisruptionCascade(
  input: DisruptionInput,
  stations: Station[],
  connections: RailwayConnection[],
  lines: MetroLine[]
): DisruptionCascadeResult {
  const stationMap = new Map(stations.map((s) => [s.id, s]));
  const penalties = getFailureModePenalties(input.failureMode, input.severity);

  // Build adjacency list from railway connections
  const adjacency = new Map<string, { neighborId: string; lineId: string; travelMin: number }[]>();
  for (const st of stations) {
    adjacency.set(st.id, []);
  }
  for (const conn of connections) {
    adjacency.get(conn.fromStationId)?.push({
      neighborId: conn.toStationId,
      lineId: conn.lineId,
      travelMin: conn.baseTravelTimeMin,
    });
    if (conn.bidirectional) {
      adjacency.get(conn.toStationId)?.push({
        neighborId: conn.fromStationId,
        lineId: conn.lineId,
        travelMin: conn.baseTravelTimeMin,
      });
    }
  }

  let seedStationIds: string[] = [];
  let sourceLineId = '';
  let targetName = input.targetId;

  if (input.targetType === 'station') {
    const st = stationMap.get(input.targetId);
    if (st) {
      seedStationIds = [st.id];
      sourceLineId = st.lineIds[0];
      targetName = st.name;
    }
  } else {
    const conn = connections.find((c) => c.id === input.targetId);
    if (conn) {
      seedStationIds = [conn.fromStationId, conn.toStationId];
      sourceLineId = conn.lineId;
      const fromName = stationMap.get(conn.fromStationId)?.name ?? conn.fromStationId;
      const toName = stationMap.get(conn.toStationId)?.name ?? conn.toStationId;
      targetName = `${fromName} ↔ ${toName}`;
    }
  }

  // BFS propagation tracking hop distance and cumulative attenuation
  const hopMap = new Map<string, { hop: number; sameLine: boolean }>();
  const queue: { stationId: string; hop: number; sameLine: boolean }[] = [];

  for (const sid of seedStationIds) {
    hopMap.set(sid, { hop: 0, sameLine: true });
    queue.push({ stationId: sid, hop: 0, sameLine: true });
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.hop >= 4) continue;
    const neighbors = adjacency.get(current.stationId) ?? [];
    for (const edge of neighbors) {
      const nextSameLine = current.sameLine && edge.lineId === sourceLineId;
      const nextHop = current.hop + 1;
      const prev = hopMap.get(edge.neighborId);
      if (!prev || nextHop < prev.hop || (nextHop === prev.hop && nextSameLine && !prev.sameLine)) {
        hopMap.set(edge.neighborId, { hop: nextHop, sameLine: nextSameLine });
        queue.push({ stationId: edge.neighborId, hop: nextHop, sameLine: nextSameLine });
      }
    }
  }

  const lineHeadwayMap = new Map(lines.map((l) => [l.id, l.headwayMin]));
  const baseImpactFactor =
    (penalties.speedPenaltyPct * 0.55 + penalties.capacityPenaltyPct * 0.45) / 100;
  const durationScale = Math.min(1.6, Math.max(0.55, input.durationMin / 35));

  const stationImpacts: CascadingStationImpact[] = [];
  let totalPassengerHoursLost = 0;

  for (const st of stations) {
    const hopInfo = hopMap.get(st.id);
    if (!hopInfo) continue;

    const { hop, sameLine } = hopInfo;
    // Same-line train holding propagates strongly; cross-line interchange spillover attenuates by 0.68
    const hopDecay = Math.pow(sameLine ? 0.72 : 0.54, hop);
    const interchangeAmplifier = st.isInterchange ? 1.25 : 1.0;
    const effectiveImpact = baseImpactFactor * hopDecay * durationScale * interchangeAmplifier;

    if (effectiveImpact < 0.08) continue;

    const primaryHeadway = lineHeadwayMap.get(st.lineIds[0]) ?? 4.5;
    const addedDelayMin =
      Math.round((effectiveImpact * (primaryHeadway * 2.4 + 4.5)) * 10) / 10;

    const currentLoadPct = (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100;
    const queueGrowthPax = Math.round(
      st.baseDemandRatePerMin * addedDelayMin * (st.isInterchange ? 1.15 : 0.9)
    );
    const projectedLoadPct = Math.min(
      175,
      Math.round(currentLoadPct + (queueGrowthPax / Math.max(1, st.platformCapacity)) * 100)
    );
    const queueOverflowPax = Math.max(
      0,
      st.currentWaitingPassengers + queueGrowthPax - st.platformCapacity
    );

    let cascadeMechanism = 'Downstream headway gap & dwell accumulation';
    if (hop === 0) {
      cascadeMechanism = `Primary incident locus (${penalties.label})`;
    } else if (sameLine) {
      cascadeMechanism = 'Upstream train holding & headway bunching';
    } else if (st.isInterchange) {
      cascadeMechanism = 'Interchange transfer surge & platform spillover';
    }

    totalPassengerHoursLost += (queueGrowthPax * addedDelayMin) / 60;

    stationImpacts.push({
      stationId: st.id,
      stationCode: st.code,
      stationName: st.name,
      lineIds: st.lineIds,
      hopDistance: hop,
      addedDelayMin,
      projectedLoadPct,
      queueOverflowPax,
      cascadeMechanism,
    });
  }

  stationImpacts.sort(
    (a, b) => a.hopDistance - b.hopDistance || b.addedDelayMin - a.addedDelayMin
  );

  // Build 0 to +90 min projection curve in 10-min intervals
  const timeline: CascadingTimelinePoint[] = [];
  const baseLoadPct =
    (stations.reduce((s, st) => s + st.currentWaitingPassengers, 0) /
      Math.max(1, stations.reduce((s, st) => s + st.platformCapacity, 0))) *
    100;
  const maxDelay = stationImpacts.reduce((m, s) => Math.max(m, s.addedDelayMin), 0);
  const peakPaxOverflow = stationImpacts.reduce(
    (sum, s) => sum + Math.round(s.projectedLoadPct * 4.5),
    0
  );

  for (let m = 0; m <= 90; m += 10) {
    // Buildup during durationMin, then exponential recovery afterward
    let curveFactor: number;
    if (m === 0) {
      curveFactor = 0.08;
    } else if (m <= input.durationMin) {
      curveFactor = Math.sin((m / input.durationMin) * (Math.PI / 2));
    } else {
      const elapsedAfter = m - input.durationMin;
      curveFactor = Math.exp(-elapsedAfter / 26);
    }

    timeline.push({
      minuteOffset: m,
      label: `+${m}m`,
      networkDelayMin: Math.round(maxDelay * 0.62 * curveFactor * 10) / 10,
      affectedPax: Math.round(peakPaxOverflow * curveFactor),
      avgLoadPct: Math.round((baseLoadPct + baseImpactFactor * 32 * curveFactor) * 10) / 10,
    });
  }

  const peakNetworkLoadPct = Math.round(
    Math.max(...timeline.map((t) => t.avgLoadPct)) * 10
  ) / 10;

  return {
    disruptionId: `SIM-${Date.now()}`,
    targetName,
    failureMode: input.failureMode,
    severity: input.severity,
    durationMin: input.durationMin,
    affectedStationsCount: stationImpacts.length,
    peakNetworkLoadPct,
    totalPassengerHoursLost: Math.round(totalPassengerHoursLost * 10) / 10,
    maxStationDelayMin: maxDelay,
    stationImpacts,
    timeline,
  };
}
