import {
  CascadingEdgeImpact,
  CascadingStationImpact,
  CascadingTimelinePoint,
  DisruptionCascadeResult,
  FailureMode,
  MetroLine,
  RailwayConnection,
  Station,
  Train,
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

export function simulateMultiDisruptionCascade(
  inputs: DisruptionInput[],
  stations: Station[],
  connections: RailwayConnection[],
  lines: MetroLine[],
  trains: Train[] = []
): DisruptionCascadeResult {
  const safeInputs = inputs.length > 0
    ? inputs
    : [
        {
          targetType: 'connection' as const,
          targetId: connections[0]?.id ?? 'C-L1-3',
          failureMode: 'signal_fault' as const,
          severity: 2 as const,
          durationMin: 45,
        },
      ];

  const stationMap = new Map(stations.map((s) => [s.id, s]));
  const lineHeadwayMap = new Map(lines.map((l) => [l.id, l.headwayMin]));

  const adjacency = new Map<
    string,
    { connectionId: string; neighborId: string; lineId: string; travelMin: number }[]
  >();
  for (const st of stations) {
    adjacency.set(st.id, []);
  }
  for (const conn of connections) {
    adjacency.get(conn.fromStationId)?.push({
      connectionId: conn.id,
      neighborId: conn.toStationId,
      lineId: conn.lineId,
      travelMin: conn.baseTravelTimeMin,
    });
    if (conn.bidirectional) {
      adjacency.get(conn.toStationId)?.push({
        connectionId: conn.id,
        neighborId: conn.fromStationId,
        lineId: conn.lineId,
        travelMin: conn.baseTravelTimeMin,
      });
    }
  }

  // Accumulate hop distance, effective impact, and mechanism across all simultaneous disruptions
  const stationAcc = new Map<
    string,
    {
      minHop: number;
      combinedImpact: number;
      mechanisms: Set<string>;
      primaryLineId: string;
    }
  >();
  const edgeAcc = new Map<string, CascadingEdgeImpact>();
  const incidentSummaries: string[] = [];
  const affectedLineIds = new Set<string>();

  let maxDurationMin = 0;
  let maxSeverity: 1 | 2 | 3 = 1;

  for (const input of safeInputs) {
    const penalties = getFailureModePenalties(input.failureMode, input.severity);
    maxDurationMin = Math.max(maxDurationMin, input.durationMin);
    if (input.severity > maxSeverity) maxSeverity = input.severity;

    let seedStationIds: string[] = [];
    let sourceLineId = '';
    let labelName = input.targetId;

    if (input.targetType === 'station') {
      const st = stationMap.get(input.targetId);
      if (st) {
        seedStationIds = [st.id];
        sourceLineId = st.lineIds[0] ?? '';
        labelName = st.name;
        st.lineIds.forEach((lid) => affectedLineIds.add(lid));
      }
    } else {
      const conn = connections.find((c) => c.id === input.targetId);
      if (conn) {
        seedStationIds = [conn.fromStationId, conn.toStationId];
        sourceLineId = conn.lineId;
        affectedLineIds.add(conn.lineId);
        const fromName = stationMap.get(conn.fromStationId)?.name ?? conn.fromStationId;
        const toName = stationMap.get(conn.toStationId)?.name ?? conn.toStationId;
        labelName = `${fromName} ↔ ${toName}`;
        edgeAcc.set(conn.id, {
          connectionId: conn.id,
          fromStationId: conn.fromStationId,
          toStationId: conn.toStationId,
          lineId: conn.lineId,
          hopLevel: 0,
          severityScore: Math.round(
            (penalties.speedPenaltyPct * 0.6 + penalties.capacityPenaltyPct * 0.4) * 10
          ) / 10,
        });
      }
    }

    incidentSummaries.push(`${penalties.label} @ ${labelName} (Sev ${input.severity}, ${input.durationMin}m)`);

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

        const edgeDecay = Math.pow(nextSameLine ? 0.74 : 0.56, nextHop);
        const edgeScore =
          Math.round(
            (penalties.speedPenaltyPct * 0.55 + penalties.capacityPenaltyPct * 0.45) * edgeDecay * 10
          ) / 10;
        if (edgeScore >= 12) {
          const existingEdge = edgeAcc.get(edge.connectionId);
          if (!existingEdge || edgeScore > existingEdge.severityScore) {
            edgeAcc.set(edge.connectionId, {
              connectionId: edge.connectionId,
              fromStationId: current.stationId,
              toStationId: edge.neighborId,
              lineId: edge.lineId,
              hopLevel: Math.min(existingEdge?.hopLevel ?? nextHop, nextHop),
              severityScore: existingEdge
                ? Math.min(100, Math.round((existingEdge.severityScore + edgeScore * 0.45) * 10) / 10)
                : edgeScore,
            });
          }
        }
      }
    }

    const baseImpactFactor =
      (penalties.speedPenaltyPct * 0.55 + penalties.capacityPenaltyPct * 0.45) / 100;
    const durationScale = Math.min(1.6, Math.max(0.55, input.durationMin / 35));

    for (const st of stations) {
      const hopInfo = hopMap.get(st.id);
      if (!hopInfo) continue;

      const { hop, sameLine } = hopInfo;
      const hopDecay = Math.pow(sameLine ? 0.72 : 0.54, hop);
      const interchangeAmplifier = st.isInterchange ? 1.25 : 1.0;
      const effectiveImpact = baseImpactFactor * hopDecay * durationScale * interchangeAmplifier;
      if (effectiveImpact < 0.08) continue;

      let mechanism = 'Downstream headway gap & dwell accumulation';
      if (hop === 0) {
        mechanism = `Primary incident locus (${penalties.label})`;
      } else if (sameLine) {
        mechanism = 'Upstream train holding & headway bunching';
      } else if (st.isInterchange) {
        mechanism = 'Interchange transfer surge & platform spillover';
      }

      const prevAcc = stationAcc.get(st.id);
      if (!prevAcc) {
        const mechs = new Set<string>([mechanism]);
        stationAcc.set(st.id, {
          minHop: hop,
          combinedImpact: effectiveImpact,
          mechanisms: mechs,
          primaryLineId: st.lineIds[0] ?? '',
        });
      } else {
        // Compounding simultaneous cascades scale sub-additively up to a bounded envelope
        const compounded = prevAcc.combinedImpact + effectiveImpact * 0.72;
        prevAcc.minHop = Math.min(prevAcc.minHop, hop);
        prevAcc.combinedImpact = Math.min(2.4, compounded);
        prevAcc.mechanisms.add(mechanism);
      }
    }
  }

  const stationImpacts: CascadingStationImpact[] = [];
  let totalPassengerHoursLost = 0;

  for (const st of stations) {
    const acc = stationAcc.get(st.id);
    if (!acc) continue;

    const primaryHeadway = lineHeadwayMap.get(acc.primaryLineId) ?? 4.5;
    const addedDelayMin =
      Math.round((acc.combinedImpact * (primaryHeadway * 2.4 + 4.5)) * 10) / 10;

    const currentLoadPct = (st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 100;
    const queueGrowthPax = Math.round(
      st.baseDemandRatePerMin * addedDelayMin * (st.isInterchange ? 1.15 : 0.9)
    );
    const projectedLoadPct = Math.min(
      185,
      Math.round(currentLoadPct + (queueGrowthPax / Math.max(1, st.platformCapacity)) * 100)
    );
    const queueOverflowPax = Math.max(
      0,
      st.currentWaitingPassengers + queueGrowthPax - st.platformCapacity
    );

    totalPassengerHoursLost += (queueGrowthPax * addedDelayMin) / 60;
    const mechList = Array.from(acc.mechanisms);
    const cascadeMechanism =
      mechList.length > 1 ? `Compound cascade: ${mechList[0]} + ${mechList[1]}` : mechList[0];

    stationImpacts.push({
      stationId: st.id,
      stationCode: st.code,
      stationName: st.name,
      lineIds: st.lineIds,
      hopDistance: acc.minHop,
      addedDelayMin,
      projectedLoadPct,
      queueOverflowPax,
      cascadeMechanism,
    });
  }

  stationImpacts.sort(
    (a, b) => a.hopDistance - b.hopDistance || b.addedDelayMin - a.addedDelayMin
  );

  // Train availability, transfer spillover & throughput impact
  const activeTrains = trains.filter((t) => t.status !== 'out_of_service');
  const impactedTrainCount =
    activeTrains.length > 0
      ? activeTrains.filter((t) => affectedLineIds.has(t.lineId)).length
      : Math.max(1, Math.round(affectedLineIds.size * 3));
  const trainAvailabilityPenaltyPct = Math.min(
    65,
    Math.round(
      (impactedTrainCount / Math.max(1, activeTrains.length || 14)) *
        (safeInputs.length > 1 ? 58 : 42)
    )
  );

  const interchangeImpacted = stationImpacts.filter(
    (imp) => stationMap.get(imp.stationId)?.isInterchange
  ).length;
  const transferSpilloverPct = Math.min(
    75,
    Math.round(interchangeImpacted * 11 + safeInputs.length * 6)
  );

  const maxDelay = stationImpacts.reduce((m, s) => Math.max(m, s.addedDelayMin), 0);
  const throughputDropPct = Math.min(
    55,
    Math.round(maxDelay * 1.45 + trainAvailabilityPenaltyPct * 0.38)
  );

  // Recovery time estimate: incident duration + exponential queue bleed-off horizon
  const estimatedRecoveryMin = Math.round(
    maxDurationMin + Math.min(55, maxDelay * 1.9 + safeInputs.length * 4)
  );

  const timeline: CascadingTimelinePoint[] = [];
  const baseLoadPct =
    (stations.reduce((s, st) => s + st.currentWaitingPassengers, 0) /
      Math.max(1, stations.reduce((s, st) => s + st.platformCapacity, 0))) *
    100;
  const peakPaxOverflow = stationImpacts.reduce(
    (sum, s) => sum + Math.round(s.projectedLoadPct * 4.5),
    0
  );
  const meanImpact =
    stationImpacts.length > 0
      ? Array.from(stationAcc.values()).reduce((s, v) => s + v.combinedImpact, 0) /
        stationImpacts.length
      : 0.4;

  for (let m = 0; m <= 90; m += 10) {
    let curveFactor: number;
    if (m === 0) {
      curveFactor = 0.08;
    } else if (m <= maxDurationMin) {
      curveFactor = Math.sin((m / maxDurationMin) * (Math.PI / 2));
    } else {
      const elapsedAfter = m - maxDurationMin;
      curveFactor = Math.exp(-elapsedAfter / (22 + safeInputs.length * 4));
    }

    timeline.push({
      minuteOffset: m,
      label: `+${m}m`,
      networkDelayMin: Math.round(maxDelay * 0.62 * curveFactor * 10) / 10,
      affectedPax: Math.round(peakPaxOverflow * curveFactor),
      avgLoadPct: Math.round((baseLoadPct + meanImpact * 30 * curveFactor) * 10) / 10,
    });
  }

  const peakNetworkLoadPct =
    Math.round(Math.max(...timeline.map((t) => t.avgLoadPct)) * 10) / 10;

  const targetName =
    safeInputs.length === 1
      ? incidentSummaries[0]
      : `${safeInputs.length} Simultaneous Incidents`;

  return {
    disruptionId: `SIM-${Date.now()}`,
    targetName,
    failureMode: safeInputs[0].failureMode,
    severity: maxSeverity,
    durationMin: maxDurationMin,
    affectedStationsCount: stationImpacts.length,
    peakNetworkLoadPct,
    totalPassengerHoursLost: Math.round(totalPassengerHoursLost * 10) / 10,
    maxStationDelayMin: maxDelay,
    stationImpacts,
    timeline,
    incidentCount: safeInputs.length,
    affectedEdges: Array.from(edgeAcc.values()),
    trainAvailabilityPenaltyPct,
    transferSpilloverPct,
    throughputDropPct,
    estimatedRecoveryMin,
    incidentSummaries,
  };
}

export function simulateDisruptionCascade(
  input: DisruptionInput,
  stations: Station[],
  connections: RailwayConnection[],
  lines: MetroLine[]
): DisruptionCascadeResult {
  return simulateMultiDisruptionCascade([input], stations, connections, lines);
}
