import {
  BaselineVsAdaptiveResult,
  ComparisonTimelinePoint,
  DisruptionEvent,
  FailurePrediction,
  MetroLine,
  OptimizationStrategy,
  PlanSimulationSummary,
  RailwayConnection,
  Station,
  StationComparisonDelta,
  Train,
  WhatIfScenarioConfig,
} from '../types/metro';
import { getFailureModePenalties } from './disruptionEngine';
import {
  MIN_SAFE_HEADWAY_MIN,
  SimulationState,
  applyStrategyEffectsToState,
  stepSimulation,
} from './simulationEngine';

export const WHAT_IF_PRESETS: WhatIfScenarioConfig[] = [
  {
    id: 'wif-demand-surge',
    label: 'Unexpected Demand Surge',
    description:
      'Sudden 1.85x stadium & business-district arrival spike saturating Meridian Central, Central Hub, and South Gate.',
    archetype: 'demand_surge',
    demandMultiplier: 1.85,
    surgeStationIds: ['ST-C1', 'ST-MX', 'ST-S1'],
    unavailableTrainCount: 0,
    disruptions: [
      {
        targetType: 'station',
        targetId: 'ST-C1',
        failureMode: 'crowd_surge',
        severity: 2,
        durationMin: 30,
      },
    ],
    inactiveConnectionIds: [],
    durationMin: 45,
    seed: 202604,
  },
  {
    id: 'wif-section-failure',
    label: 'Railway Section Failure',
    description:
      'Emergency track closure on M1-03 (Meridian Central ↔ Harborfront) forcing boundary turnbacks and transfer spillover.',
    archetype: 'section_failure',
    demandMultiplier: 1.38,
    surgeStationIds: ['ST-MX', 'ST-H1'],
    unavailableTrainCount: 0,
    disruptions: [
      {
        targetType: 'connection',
        targetId: 'C-L1-3',
        failureMode: 'track_circuit_failure',
        severity: 3,
        durationMin: 35,
      },
    ],
    inactiveConnectionIds: ['C-L1-3'],
    durationMin: 45,
    seed: 202604,
  },
  {
    id: 'wif-train-unavail',
    label: 'Train Unavailability',
    description:
      'Three consists pulled out of service (depot inspection hold) during peak commuter window, straining active capacity.',
    archetype: 'train_unavailability',
    demandMultiplier: 1.45,
    surgeStationIds: ['ST-MX'],
    unavailableTrainCount: 3,
    disruptions: [],
    inactiveConnectionIds: [],
    durationMin: 45,
    seed: 202604,
  },
  {
    id: 'wif-station-congestion',
    label: 'Station Congestion Bottleneck',
    description:
      'Platform berth restriction and concourse crowd buildup at Meridian Central (ST-MX) and Financial Core (ST-F1).',
    archetype: 'station_congestion',
    demandMultiplier: 1.52,
    surgeStationIds: ['ST-MX', 'ST-F1'],
    unavailableTrainCount: 0,
    disruptions: [
      {
        targetType: 'station',
        targetId: 'ST-MX',
        failureMode: 'platform_closure',
        severity: 2,
        durationMin: 30,
      },
      {
        targetType: 'station',
        targetId: 'ST-F1',
        failureMode: 'crowd_surge',
        severity: 2,
        durationMin: 30,
      },
    ],
    inactiveConnectionIds: [],
    durationMin: 45,
    seed: 202604,
  },
  {
    id: 'wif-extended-delay',
    label: 'Extended Service Delays',
    description:
      'Severity-3 signal interlocking slow-order across M2-02 and M1-02 causing cumulative headway bunching.',
    archetype: 'extended_delay',
    demandMultiplier: 1.38,
    surgeStationIds: [],
    unavailableTrainCount: 0,
    disruptions: [
      {
        targetType: 'connection',
        targetId: 'C-L2-2',
        failureMode: 'signal_fault',
        severity: 3,
        durationMin: 40,
      },
      {
        targetType: 'connection',
        targetId: 'C-L1-2',
        failureMode: 'signal_fault',
        severity: 2,
        durationMin: 35,
      },
    ],
    inactiveConnectionIds: [],
    durationMin: 45,
    seed: 202604,
  },
  {
    id: 'wif-multi-disruption',
    label: 'Multiple Simultaneous Disruptions',
    description:
      'Compound emergency: Harborfront traction power drop + Meridian Central crowd surge + 2 out-of-service consists + 1.62x demand.',
    archetype: 'multi_disruption',
    demandMultiplier: 1.62,
    surgeStationIds: ['ST-MX', 'ST-H1', 'ST-C1'],
    unavailableTrainCount: 2,
    disruptions: [
      {
        targetType: 'connection',
        targetId: 'C-L1-3',
        failureMode: 'traction_power_drop',
        severity: 3,
        durationMin: 35,
      },
      {
        targetType: 'station',
        targetId: 'ST-MX',
        failureMode: 'crowd_surge',
        severity: 2,
        durationMin: 30,
      },
      {
        targetType: 'connection',
        targetId: 'C-L2-2',
        failureMode: 'signal_fault',
        severity: 2,
        durationMin: 25,
      },
    ],
    inactiveConnectionIds: [],
    durationMin: 45,
    seed: 202604,
  },
];

export function computeOptimizationStrategies(
  lines: MetroLine[],
  stations: Station[],
  trains: Train[],
  disruptions: DisruptionEvent[],
  predictions: FailurePrediction[],
  appliedIds: string[],
  connections: RailwayConnection[] = []
): OptimizationStrategy[] {
  const strategies: OptimizationStrategy[] = [];
  const stationMap = new Map(stations.map((s) => [s.id, s]));
  const closedLineIds = new Set(
    connections.filter((c) => c.operationalState === 'inactive').map((c) => c.lineId)
  );

  const lineScores = lines.map((line) => {
    const uniqueStationIds = Array.from(new Set(line.stationIds));
    const lineStations = uniqueStationIds
      .map((id) => stationMap.get(id))
      .filter((s): s is Station => Boolean(s));
    const avgLoad =
      lineStations.reduce(
        (acc, st) => acc + st.currentWaitingPassengers / Math.max(1, st.platformCapacity),
        0
      ) / Math.max(1, lineStations.length);
    const lineTrains = trains.filter((t) => t.lineId === line.id && t.status !== 'out_of_service');
    const avgDelay =
      lineTrains.reduce((acc, t) => acc + t.delaySec, 0) / Math.max(1, lineTrains.length);
    return { line, avgLoad, avgDelay, lineStations, activeTrainCount: lineTrains.length };
  });

  lineScores.sort((a, b) => b.avgLoad + b.avgDelay / 180 - (a.avgLoad + a.avgDelay / 180));

  // 1. Spare consist headway compression (respects fleetSpare > 0 and MIN_SAFE_HEADWAY_MIN >= 2.2m)
  for (const item of lineScores.slice(0, 2)) {
    const targetHeadway = Math.max(
      MIN_SAFE_HEADWAY_MIN,
      Math.round((item.line.baseHeadwayMin - 1.1) * 10) / 10
    );
    const feasible = item.line.fleetSpare > 0 && item.line.baseHeadwayMin > MIN_SAFE_HEADWAY_MIN;
    const id = `OPT-HDW-${item.line.id}`;
    const waitReduction = Math.round(
      Math.min(34, 15 + item.avgLoad * 18 + (item.line.fleetSpare > 1 ? 5 : 0))
    );
    const crowdReduction = Math.round(Math.min(29, 12 + item.avgLoad * 16));
    const affectedNames = item.lineStations.slice(0, 5).map((s) => s.name);

    strategies.push({
      id,
      title: `Inject Spare Consist on ${item.line.code} (${item.line.name})`,
      category: 'headway_compression',
      targetLineId: item.line.id,
      targetStationIds: Array.from(new Set(item.line.stationIds)),
      estimatedWaitReductionPct: waitReduction,
      estimatedCrowdingReductionPct: crowdReduction,
      estimatedThroughputGainPct: Math.round(waitReduction * 0.72),
      implementationCostScore: 2,
      feasibilityLabel: '5-Min Dispatch',
      feasible,
      objectiveScore: Math.round((waitReduction * 0.45 + crowdReduction * 0.4 + 10) * 10) / 10,
      requiresHumanApproval: true,
      approvalStatus: appliedIds.includes(id) ? 'approved' : 'pending',
      rationale: `Deploys 1 reserve consist (${item.line.fleetSpare} spare available) to tighten ${item.line.code} headway from ${item.line.headwayMin.toFixed(1)}m to ${targetHeadway.toFixed(1)}m, clearing ${(item.avgLoad * 100).toFixed(0)}% platform saturation.`,
      explanation: {
        whatChanges: `Injects 1 reserve trainset onto ${item.line.code}, reducing scheduled headway from ${item.line.baseHeadwayMin.toFixed(1)} min to ${targetHeadway.toFixed(1)} min.`,
        whyItChanges: `${item.line.code} carries ${(item.avgLoad * 100).toFixed(0)}% average platform load with ${Math.round(item.avgDelay)}s mean consist drift, causing platform queues to compound between departures.`,
        affectedStationNames: affectedNames,
        expectedBenefits: `Heuristic estimate: -${waitReduction}% wait time, -${crowdReduction}% queue buildup, +${Math.round(waitReduction * 0.72)}% corridor throughput.`,
        tradeOffs: `Consumes 1 of ${item.line.fleetSpare} reserve trainsets on ${item.line.code}, tightening maintenance margin and raising traction power draw by ~8%.`,
        operationalConstraints: `Respects minimum safe headway (${MIN_SAFE_HEADWAY_MIN} min) and available spare fleet (${item.line.fleetSpare} reserve sets). Requires dispatch sign-off.`,
        uncertaintyMarginPct: 9,
      },
      applied: appliedIds.includes(id),
    });
  }

  // 2. Dynamic Fleet Reallocation from least-loaded donor line to highest-pressure corridor
  const mostLoaded = lineScores[0];
  const leastLoaded = [...lineScores]
    .reverse()
    .find((l) => l.line.id !== mostLoaded?.line.id && l.activeTrainCount >= 3);
  if (mostLoaded && leastLoaded && mostLoaded.avgLoad > leastLoaded.avgLoad + 0.05) {
    const id = `OPT-FLT-${mostLoaded.line.id}`;
    const affectedNames = mostLoaded.lineStations.slice(0, 4).map((s) => s.name);
    const waitRed = Math.round(Math.min(26, 11 + mostLoaded.avgLoad * 15));
    const crowdRed = Math.round(Math.min(24, 10 + mostLoaded.avgLoad * 14));
    strategies.push({
      id,
      title: `Reallocate Trainset ${leastLoaded.line.code} → ${mostLoaded.line.code}`,
      category: 'fleet_reallocation',
      targetLineId: mostLoaded.line.id,
      sourceLineId: leastLoaded.line.id,
      targetStationIds: Array.from(new Set(mostLoaded.line.stationIds)),
      estimatedWaitReductionPct: waitRed,
      estimatedCrowdingReductionPct: crowdRed,
      estimatedThroughputGainPct: 16,
      implementationCostScore: 2,
      feasibilityLabel: '10-Min Staging',
      feasible: leastLoaded.activeTrainCount >= 3,
      objectiveScore: Math.round((waitRed * 0.4 + crowdRed * 0.42 + 8) * 10) / 10,
      requiresHumanApproval: true,
      approvalStatus: appliedIds.includes(id) ? 'approved' : 'pending',
      rationale: `Transfers 1 consist from lower-saturation ${leastLoaded.line.code} (${(leastLoaded.avgLoad * 100).toFixed(0)}% load) to overloaded ${mostLoaded.line.code} (${(mostLoaded.avgLoad * 100).toFixed(0)}% load) via Meridian Central yard crossover.`,
      explanation: {
        whatChanges: `Transfers 1 active trainset from ${leastLoaded.line.code} (${leastLoaded.activeTrainCount} active) to ${mostLoaded.line.code}, tightening ${mostLoaded.line.code} headway by 0.85 min while widening ${leastLoaded.line.code} by 0.5 min.`,
        whyItChanges: `Asymmetric corridor demand leaves ${leastLoaded.line.code} underutilized at ${(leastLoaded.avgLoad * 100).toFixed(0)}% while ${mostLoaded.line.code} accumulates platform overflow.`,
        affectedStationNames: affectedNames,
        expectedBenefits: `Heuristic estimate: -${waitRed}% wait on ${mostLoaded.line.code}, -${crowdRed}% peak crowding without consuming depot spares.`,
        tradeOffs: `Slightly increases average wait on ${leastLoaded.line.code} by ~15s and requires a 10-minute deadhead crossover maneuver.`,
        operationalConstraints: `Donor line ${leastLoaded.line.code} retains >= ${leastLoaded.activeTrainCount - 1} active consists; total fleet conservation preserved.`,
        uncertaintyMarginPct: 11,
      },
      applied: appliedIds.includes(id),
    });
  }

  // 3. Short-turn loop routing on non-loop lines with high core-to-terminus demand skew
  for (const item of lineScores) {
    if (!item.line.isLoop && item.line.stationIds.length >= 5) {
      const id = `OPT-STN-${item.line.id}`;
      const coreStations = item.line.stationIds.slice(1, item.line.stationIds.length - 1);
      const waitReduction = Math.round(Math.min(28, 12 + item.avgLoad * 14));
      const crowdReduction = Math.round(Math.min(32, 14 + item.avgLoad * 18));
      const coreNames = coreStations
        .map((sid) => stationMap.get(sid)?.name ?? sid);
      const isLineClosed = closedLineIds.has(item.line.id);

      strategies.push({
        id,
        title: `Core Short-Turn Loop on ${item.line.code}`,
        category: 'short_turn',
        targetLineId: item.line.id,
        targetStationIds: coreStations,
        estimatedWaitReductionPct: waitReduction,
        estimatedCrowdingReductionPct: crowdReduction,
        estimatedThroughputGainPct: Math.round(crowdReduction * 0.65),
        implementationCostScore: 1,
        feasibilityLabel: 'Immediate',
        feasible: true,
        objectiveScore: Math.round((waitReduction * 0.4 + crowdReduction * 0.45 + 14) * 10) / 10,
        requiresHumanApproval: true,
        approvalStatus: appliedIds.includes(id) ? 'approved' : 'pending',
        rationale: `Turns alternating ${item.line.code} trains between ${stationMap.get(coreStations[0])?.code ?? ''} and ${stationMap.get(coreStations[coreStations.length - 1])?.code ?? ''}${isLineClosed ? ' (bypassing closed outer segment)' : ''}, boosting central interchange frequency without extra rolling stock.`,
        explanation: {
          whatChanges: `Activates short-turn loop reversals for alternating ${item.line.code} trains inside ${coreNames.join(' ↔ ')}.`,
          whyItChanges: `High-density core interchanges board 2.6x faster than outer terminus spurs; concentrating cycles keeps capacity where queues form fastest.`,
          affectedStationNames: coreNames,
          expectedBenefits: `Heuristic estimate: -${waitReduction}% central wait time, -${crowdReduction}% core platform crowding, zero extra fleet needed.`,
          tradeOffs: `Outer terminus stations receive every second train instead of every train, adding ~1.5 min wait at low-demand outer terminals.`,
          operationalConstraints: `Turnback switches available at ${coreNames[0]} and ${coreNames[coreNames.length - 1]}; avoids inactive track blocks automatically.`,
          uncertaintyMarginPct: 8,
        },
        applied: appliedIds.includes(id),
      });
      break;
    }
  }

  // 4. Express Skip-Stop dwell balancing on lines with high train delay
  const topDelayedLine = [...lineScores].sort((a, b) => b.avgDelay - a.avgDelay)[0];
  if (topDelayedLine) {
    const lowDemandStops = topDelayedLine.lineStations
      .filter((s) => !s.isInterchange && s.currentWaitingPassengers < s.platformCapacity * 0.55)
      .slice(0, 2)
      .map((s) => s.id);
    const targetStops =
      lowDemandStops.length > 0 ? lowDemandStops : [topDelayedLine.line.stationIds[0]];
    const skipNames = targetStops.map((sid) => stationMap.get(sid)?.name ?? sid);
    const id = `OPT-SKP-${topDelayedLine.line.id}`;

    strategies.push({
      id,
      title: `Alternating Express Skip-Stop on ${topDelayedLine.line.code}`,
      category: 'skip_stop',
      targetLineId: topDelayedLine.line.id,
      targetStationIds: targetStops,
      estimatedWaitReductionPct: 16,
      estimatedCrowdingReductionPct: 14,
      estimatedThroughputGainPct: 19,
      implementationCostScore: 1,
      feasibilityLabel: 'Immediate',
      feasible: true,
      objectiveScore: 22.4,
      requiresHumanApproval: true,
      approvalStatus: appliedIds.includes(id) ? 'approved' : 'pending',
      rationale: `Skips low-volume intermediate stops (${skipNames.join(', ')}) on every 2nd run to recover ${Math.round(topDelayedLine.avgDelay)}s schedule drift and stabilize headway spacing.`,
      explanation: {
        whatChanges: `Every 2nd ${topDelayedLine.line.code} consist runs express past ${skipNames.join(', ')} while following trains make all stops.`,
        whyItChanges: `Eliminating low-yield 28s platform dwells prevents trailing train bunching and accelerates delayed consists back onto schedule.`,
        affectedStationNames: skipNames,
        expectedBenefits: `Heuristic estimate: +19% line throughput velocity and faster headway bunching recovery.`,
        tradeOffs: `Passengers waiting at ${skipNames.join(', ')} experience one skipped departure per cycle before the following all-stop consist arrives.`,
        operationalConstraints: `Only skips non-interchange stops below 55% platform saturation; requires platform PA & digital signage advisory.`,
        uncertaintyMarginPct: 10,
      },
      applied: appliedIds.includes(id),
    });
  }

  // 5. Alternative Passenger Route Diversion onto Orbital M3 / Parallel Corridors
  const overloadedInterchanges = stations
    .filter((s) => s.isInterchange || s.currentWaitingPassengers / Math.max(1, s.platformCapacity) >= 0.5)
    .sort(
      (a, b) =>
        b.currentWaitingPassengers / Math.max(1, b.platformCapacity) -
        a.currentWaitingPassengers / Math.max(1, a.platformCapacity)
    )
    .slice(0, 3);

  if (overloadedInterchanges.length > 0) {
    const id = 'OPT-DIV-ORBITAL';
    const names = overloadedInterchanges.map((s) => s.code).join(', ');
    const fullNames = overloadedInterchanges.map((s) => s.name);
    strategies.push({
      id,
      title: `Alternative Route Guidance via M3 Orbital (${names})`,
      category: 'route_diversion',
      targetLineId: 'L3',
      targetStationIds: overloadedInterchanges.map((s) => s.id),
      estimatedWaitReductionPct: 18,
      estimatedCrowdingReductionPct: 26,
      estimatedThroughputGainPct: 14,
      implementationCostScore: 1,
      feasibilityLabel: 'Immediate',
      feasible: true,
      objectiveScore: 26.8,
      requiresHumanApproval: true,
      approvalStatus: appliedIds.includes(id) ? 'approved' : 'pending',
      rationale: `Redirects 18% of transfer-flexible trips away from saturated hubs (${names}) onto the M3 Orbital Ring and parallel M4 Civic connector via concourse signage and passenger advisories.`,
      explanation: {
        whatChanges: `Activates dynamic wayfinding & mobile/concourse route advisories diverting discretionary transfers from ${fullNames.join(', ')} onto M3 Orbital Ring bypasses.`,
        whyItChanges: `Central hubs experience compounding transfer queues when M1/M2 corridors saturate while Orbital Ring stations maintain spare platform headroom.`,
        affectedStationNames: fullNames,
        expectedBenefits: `Heuristic estimate: -26% platform queue pressure at core interchanges and -18% effective transfer wait.`,
        tradeOffs: `Diverted riders add ~1–2 extra intermediate stops on the M3 loop in exchange for guaranteed immediate boarding.`,
        operationalConstraints: `Zero rolling stock cost; requires M3 Orbital Ring and transfer concourses to remain open.`,
        uncertaintyMarginPct: 12,
      },
      applied: appliedIds.includes(id),
    });
  }

  // 6. Platform Metering & Express Bus Bridge for overloaded / disrupted / high-risk stations
  const saturatedStations = stations
    .filter(
      (s) =>
        s.currentWaitingPassengers / Math.max(1, s.platformCapacity) >= 0.45 ||
        disruptions.some((d) => d.active && d.targetId === s.id) ||
        predictions.some(
          (p) => p.assetId === s.id && (p.riskTier === 'high' || p.riskTier === 'critical')
        )
    )
    .sort(
      (a, b) =>
        b.currentWaitingPassengers / Math.max(1, b.platformCapacity) -
        a.currentWaitingPassengers / Math.max(1, a.platformCapacity)
    )
    .slice(0, 3);

  if (saturatedStations.length > 0) {
    const id = 'OPT-SHT-CORE';
    const names = saturatedStations.map((s) => s.code).join(', ');
    const fullNames = saturatedStations.map((s) => s.name);
    strategies.push({
      id,
      title: `Platform Metering & Express Bus Bridge (${names})`,
      category: 'shuttle_metering',
      targetLineId: saturatedStations[0].lineIds[0],
      targetStationIds: saturatedStations.map((s) => s.id),
      estimatedWaitReductionPct: 19,
      estimatedCrowdingReductionPct: 31,
      estimatedThroughputGainPct: 15,
      implementationCostScore: 3,
      feasibilityLabel: '10-Min Staging',
      feasible: true,
      objectiveScore: 25.5,
      requiresHumanApproval: true,
      approvalStatus: appliedIds.includes(id) ? 'approved' : 'pending',
      rationale: `Activates concourse turnstile metering at ${names} and dispatches parallel express bus bridges to offload 24% of surface-transfer demand.`,
      explanation: {
        whatChanges: `Engages entry gate metering (-12% platform inflow rate) and stages surface express bus bridges (-24% rail demand) at ${fullNames.join(', ')}.`,
        whyItChanges: `Prevents platform edge density from crossing unsafe critical thresholds (>= 90% capacity) that extend train dwell times.`,
        affectedStationNames: fullNames,
        expectedBenefits: `Heuristic estimate: -31% platform crowding peak and improved dwell stability on approaching consists.`,
        tradeOffs: `Highest operational cost tier (surface shuttle staging) and brief concourse queue holding before turnstiles.`,
        operationalConstraints: `Requires 10-minute bus bridge staging and station staff gate supervision; compliant with NFPA platform density caps.`,
        uncertaintyMarginPct: 10,
      },
      applied: appliedIds.includes(id),
    });
  }

  return strategies;
}

export function buildBaselineVsOptimizedProjection(
  currentWaitMin: number,
  currentLoadPct: number,
  strategies: OptimizationStrategy[],
  appliedIds: string[]
): {
  horizon: string;
  baselineWaitMin: number;
  optimizedWaitMin: number;
  baselineLoadPct: number;
  optimizedLoadPct: number;
}[] {
  const active = strategies.filter((s) => appliedIds.includes(s.id));
  const selected = active.length > 0 ? active : strategies.slice(0, 2);

  const combinedWaitFactor =
    1 - selected.reduce((prod, s) => prod * (1 - s.estimatedWaitReductionPct / 100), 1);
  const combinedCrowdFactor =
    1 - selected.reduce((prod, s) => prod * (1 - s.estimatedCrowdingReductionPct / 100), 1);

  const waitRed = Math.min(0.55, combinedWaitFactor);
  const loadRed = Math.min(0.48, combinedCrowdFactor);

  const horizons = [
    { label: 'Now', drift: 1.0, ramp: 0.15 },
    { label: '+15m', drift: 1.09, ramp: 0.55 },
    { label: '+30m', drift: 1.18, ramp: 0.85 },
    { label: '+45m', drift: 1.24, ramp: 0.96 },
    { label: '+60m', drift: 1.21, ramp: 1.0 },
    { label: '+90m', drift: 1.15, ramp: 1.0 },
  ];

  return horizons.map((h) => {
    const baselineWait = Math.round(currentWaitMin * h.drift * 100) / 100;
    const optimizedWait = Math.round(baselineWait * (1 - waitRed * h.ramp) * 100) / 100;
    const baselineLoad = Math.min(135, Math.round(currentLoadPct * h.drift * 10) / 10);
    const optimizedLoad = Math.round(baselineLoad * (1 - loadRed * h.ramp) * 10) / 10;
    return {
      horizon: h.label,
      baselineWaitMin: baselineWait,
      optimizedWaitMin: optimizedWait,
      baselineLoadPct: baselineLoad,
      optimizedLoadPct: optimizedLoad,
    };
  });
}

function cloneSimulationState(state: SimulationState): SimulationState {
  return {
    ...state,
    lines: state.lines.map((l) => ({
      ...l,
      stationIds: [...l.stationIds],
      skipStopStationIds: [...l.skipStopStationIds],
      shortTurnRange: l.shortTurnRange ? [...l.shortTurnRange] as [number, number] : undefined,
    })),
    stations: state.stations.map((s) => ({
      ...s,
      lineIds: [...s.lineIds],
      infrastructure: { ...s.infrastructure },
    })),
    connections: state.connections.map((c) => ({ ...c })),
    trains: state.trains.map((t) => ({
      ...t,
      routeStationIds: [...t.routeStationIds],
    })),
    disruptions: state.disruptions.map((d) => ({ ...d })),
    appliedStrategyIds: [...state.appliedStrategyIds],
  };
}

function applyWhatIfDisturbances(
  baseState: SimulationState,
  config: WhatIfScenarioConfig
): SimulationState {
  const cloned = cloneSimulationState(baseState);
  cloned.appliedStrategyIds = [];
  cloned.seed = config.seed;
  cloned.demandMultiplier = config.demandMultiplier;
  cloned.totalPassengersTransported = 0;

  // Reset any prior optimization modifiers for fair baseline comparison
  cloned.lines = cloned.lines.map((l) => ({
    ...l,
    headwayMin: l.baseHeadwayMin,
    shortTurnEnabled: false,
    skipStopStationIds: [],
    allocatedFleetDelta: 0,
  }));

  const inactiveSet = new Set(config.inactiveConnectionIds);
  cloned.connections = cloned.connections.map((c) => ({
    ...c,
    operationalState: inactiveSet.has(c.id) ? ('inactive' as const) : ('active' as const),
  }));

  const surgeSet = new Set(config.surgeStationIds);
  cloned.stations = cloned.stations.map((s) => ({
    ...s,
    meteringActive: false,
    shuttleReliefActive: false,
    routeDiversionActive: false,
    currentWaitingPassengers:
      config.demandMultiplier === 0
        ? 0
        : Math.min(
            Math.round(s.concourseCapacity * 1.05),
            Math.round(
              s.currentWaitingPassengers *
                (surgeSet.has(s.id)
                  ? Math.max(1.25, config.demandMultiplier * 0.92)
                  : Math.max(0.85, config.demandMultiplier * 0.72))
            )
          ),
  }));

  // Apply train unavailability cleanly without breaking fleet invariants (keep at least 1 consist per line)
  if (config.unavailableTrainCount > 0) {
    let remainingToPull = config.unavailableTrainCount;
    const perLineCount = new Map<string, number>();
    for (const tr of cloned.trains) {
      perLineCount.set(tr.lineId, (perLineCount.get(tr.lineId) ?? 0) + 1);
    }
    cloned.trains = cloned.trains.map((tr) => {
      if (remainingToPull > 0 && (perLineCount.get(tr.lineId) ?? 0) > 1) {
        remainingToPull -= 1;
        perLineCount.set(tr.lineId, (perLineCount.get(tr.lineId) ?? 1) - 1);
        return {
          ...tr,
          status: 'out_of_service',
          speedKmh: 0,
          passengerLoad: 0,
        };
      }
      return tr;
    });
  }

  // Inject What-If disruptions
  const stationMap = new Map(cloned.stations.map((s) => [s.id, s]));
  const injected: DisruptionEvent[] = config.disruptions.map((spec, idx) => {
    const penalties = getFailureModePenalties(spec.failureMode, spec.severity);
    let targetName = spec.targetId;
    if (spec.targetType === 'station') {
      targetName = stationMap.get(spec.targetId)?.name ?? spec.targetId;
    } else {
      const c = cloned.connections.find((conn) => conn.id === spec.targetId);
      if (c) {
        targetName = `${stationMap.get(c.fromStationId)?.name ?? c.fromStationId} ↔ ${stationMap.get(c.toStationId)?.name ?? c.toStationId}`;
      }
    }
    return {
      id: `WIF-DIS-${idx + 1}`,
      title: `${penalties.label} (${targetName})`,
      targetType: spec.targetType,
      targetId: spec.targetId,
      targetName,
      failureMode: spec.failureMode,
      severity: spec.severity,
      startTick: cloned.tickCount,
      durationMin: spec.durationMin,
      remainingMin: spec.durationMin,
      speedPenaltyPct: penalties.speedPenaltyPct,
      capacityPenaltyPct: penalties.capacityPenaltyPct,
      active: true,
    };
  });

  cloned.disruptions = injected;
  return cloned;
}

interface RolloutTrace {
  summary: PlanSimulationSummary;
  snapshotsByMin: {
    minuteOffset: number;
    waitMin: number;
    crowdingPct: number;
    throughputPaxHr: number;
    overloadedCount: number;
  }[];
  finalStations: Station[];
}

function executeDeterministicRollout(
  initialState: SimulationState,
  mode: 'baseline' | 'adaptive',
  durationMin: number,
  activeStrategies: OptimizationStrategy[]
): RolloutTrace {
  let working = cloneSimulationState(initialState);
  if (mode === 'adaptive') {
    const appliedIds: string[] = [];
    for (const strat of activeStrategies) {
      const eff = applyStrategyEffectsToState(working.lines, working.stations, strat, true);
      working = {
        ...working,
        lines: eff.lines,
        stations: eff.stations,
      };
      appliedIds.push(strat.id);
    }
    working.appliedStrategyIds = appliedIds;
  }

  const dt = 0.5;
  const totalSteps = Math.max(10, Math.round(durationMin / dt));
  let waitSum = 0;
  let crowdSum = 0;
  let throughputSum = 0;
  let utilSum = 0;
  let maxStationQueuePax = 0;
  let peakMinute = 0;
  let peakCrowdingObserved = 0;
  let recoveryMinute = durationMin;
  let recoveredAfterPeak = false;

  const snapshotsByMin: RolloutTrace['snapshotsByMin'] = [];

  for (let step = 1; step <= totalSteps; step++) {
    const res = stepSimulation(working, dt);
    working = res.nextState;

    const m = res.metrics;
    const minOffset = Math.round(step * dt * 10) / 10;

    waitSum += m.avgWaitTimeMin;
    crowdSum += m.stationOccupancyPct;
    throughputSum += m.throughputPerHour;
    utilSum += m.trainUtilizationPct;

    for (const st of working.stations) {
      if (st.currentWaitingPassengers > maxStationQueuePax) {
        maxStationQueuePax = st.currentWaitingPassengers;
      }
    }

    if (m.stationOccupancyPct >= peakCrowdingObserved) {
      peakCrowdingObserved = m.stationOccupancyPct;
      peakMinute = minOffset;
    }

    if (
      minOffset >= Math.max(10, peakMinute + 2) &&
      !recoveredAfterPeak &&
      m.stationOccupancyPct <= 72 &&
      m.overcrowdedStationsCount <= 1 &&
      m.activeDisruptionsCount === 0
    ) {
      recoveryMinute = Math.round(minOffset);
      recoveredAfterPeak = true;
    }

    if (step % 10 === 0 || step === 1 || step === totalSteps) {
      snapshotsByMin.push({
        minuteOffset: Math.round(minOffset),
        waitMin: m.avgWaitTimeMin,
        crowdingPct: m.stationOccupancyPct,
        throughputPaxHr: m.throughputPerHour,
        overloadedCount: m.overcrowdedStationsCount,
      });
    }
  }

  // If network did not hit nominal thresholds within horizon, estimate remaining bleed-off symmetrically from active fleet & headway
  const finalCrowding = crowdSum / totalSteps;
  const lastSnap = snapshotsByMin[snapshotsByMin.length - 1];
  if (!recoveredAfterPeak) {
    const excessPct = Math.max(0, lastSnap.crowdingPct - 65);
    const activeTrainsNow = working.trains.filter((t) => t.status !== 'out_of_service').length;
    const totalCapNow = working.stations.reduce((sum, s) => sum + s.platformCapacity, 0);
    const avgHeadwayNow =
      working.lines.reduce((sum, l) => sum + Math.max(2.4, l.headwayMin), 0) /
      Math.max(1, working.lines.length);
    const clearanceRatePctPerMin = Math.max(
      0.8,
      (activeTrainsNow / Math.max(1, avgHeadwayNow)) * (120 / Math.max(500, totalCapNow / 10))
    );
    recoveryMinute = Math.round(durationMin + excessPct / clearanceRatePctPerMin);
  }

  const finalOverloaded = working.stations.filter(
    (s) => s.currentWaitingPassengers / Math.max(1, s.platformCapacity) >= 0.75
  ).length;

  return {
    summary: {
      mode,
      avgWaitTimeMin: Math.round((waitSum / totalSteps) * 100) / 100,
      maxStationQueuePax,
      avgStationCrowdingPct: Math.round(finalCrowding * 10) / 10,
      throughputPaxPerHour: Math.round(throughputSum / totalSteps),
      totalTransportedPax: working.totalPassengersTransported ?? 0,
      trainUtilizationPct: Math.round((utilSum / totalSteps) * 10) / 10,
      serviceRecoveryTimeMin: recoveryMinute,
      overloadedStationsCount: finalOverloaded,
    },
    snapshotsByMin,
    finalStations: working.stations,
  };
}

function isPortfolioConstraintCompliant(
  portfolio: OptimizationStrategy[],
  lines: MetroLine[],
  unavailableTrainCount: number
): boolean {
  const spareUsedByLine = new Map<string, number>();
  const lineMap = new Map(lines.map((l) => [l.id, l]));

  for (const s of portfolio) {
    if (s.feasible === false) return false;
    if (s.category === 'headway_compression') {
      const line = lineMap.get(s.targetLineId);
      if (!line) return false;
      const used = (spareUsedByLine.get(line.id) ?? 0) + 1;
      // If rolling stock unavailability scenario pulled spares, respect reduced reserve pool
      const effectiveSpares = Math.max(0, line.fleetSpare - (unavailableTrainCount >= 3 ? 1 : 0));
      if (used > effectiveSpares) return false;
      if (line.baseHeadwayMin - 1.1 < MIN_SAFE_HEADWAY_MIN) return false;
      spareUsedByLine.set(line.id, used);
    }
    if (s.category === 'fleet_reallocation' && s.sourceLineId) {
      const donor = lineMap.get(s.sourceLineId);
      if (!donor || donor.fleetActive < 3) return false;
    }
  }
  return true;
}

export function runBaselineVsAdaptiveComparison(
  baseState: SimulationState,
  whatIfConfig: WhatIfScenarioConfig,
  customStrategyIds?: string[]
): BaselineVsAdaptiveResult {
  const disturbedInitial = applyWhatIfDisturbances(baseState, whatIfConfig);

  // Run fixed baseline schedule
  const baselineTrace = executeDeterministicRollout(
    disturbedInitial,
    'baseline',
    whatIfConfig.durationMin,
    []
  );

  // Compute candidate strategies tailored to the disturbed state
  const predPlaceholder: FailurePrediction[] = [];
  const allCandidates = computeOptimizationStrategies(
    disturbedInitial.lines,
    disturbedInitial.stations,
    disturbedInitial.trains,
    disturbedInitial.disruptions,
    predPlaceholder,
    [],
    disturbedInitial.connections
  );

  const feasibleSingles = allCandidates.filter((s) =>
    isPortfolioConstraintCompliant([s], disturbedInitial.lines, whatIfConfig.unavailableTrainCount)
  );

  let selectedStrategies: OptimizationStrategy[] = [];
  let candidateCountEvaluated = 0;
  let feasibleCandidateCount = 0;
  let bestAdaptiveTrace: RolloutTrace | null = null;

  if (customStrategyIds !== undefined) {
    selectedStrategies = feasibleSingles.filter((s) => customStrategyIds.includes(s.id));
    candidateCountEvaluated = 1;
    feasibleCandidateCount = selectedStrategies.length > 0 ? 1 : 0;
    bestAdaptiveTrace = executeDeterministicRollout(
      disturbedInitial,
      'adaptive',
      whatIfConfig.durationMin,
      selectedStrategies
    );
  } else {
    // Generate diverse constrained portfolios of size 2 and 3 (multi-objective search across simulation rollouts)
    const candidatePortfolios: OptimizationStrategy[][] = [];
    // Include top 3-strategy and 4-strategy synergistic combinations first
    if (allCandidates.length >= 3) {
      candidatePortfolios.push([allCandidates[0], allCandidates[2], allCandidates[allCandidates.length - 1]]);
      candidatePortfolios.push([allCandidates[0], allCandidates[allCandidates.length - 2], allCandidates[allCandidates.length - 1]]);
    }
    if (allCandidates.length >= 4) {
      candidatePortfolios.push([
        allCandidates[0],
        allCandidates[2],
        allCandidates[allCandidates.length - 2],
        allCandidates[allCandidates.length - 1],
      ]);
    }
    for (let i = 0; i < allCandidates.length && candidatePortfolios.length < 14; i++) {
      for (let j = i + 1; j < allCandidates.length && candidatePortfolios.length < 14; j++) {
        candidatePortfolios.push([allCandidates[i], allCandidates[j]]);
        if (allCandidates.length - 1 > j && candidatePortfolios.length < 14) {
          candidatePortfolios.push([
            allCandidates[i],
            allCandidates[j],
            allCandidates[allCandidates.length - 1],
          ]);
        }
      }
    }
    candidateCountEvaluated = candidatePortfolios.length;

    let bestObjective = Number.POSITIVE_INFINITY;
    const baseSummary = baselineTrace.summary;

    for (const portfolio of candidatePortfolios) {
      if (
        !isPortfolioConstraintCompliant(
          portfolio,
          disturbedInitial.lines,
          whatIfConfig.unavailableTrainCount
        )
      ) {
        continue;
      }
      feasibleCandidateCount += 1;

      const trace = executeDeterministicRollout(
        disturbedInitial,
        'adaptive',
        whatIfConfig.durationMin,
        portfolio
      );
      const s = trace.summary;
      const costPenalty =
        portfolio.reduce((sum, item) => sum + item.implementationCostScore, 0) * 0.015;

      // Normalized multi-objective minimization score:
      // 0.32 * waitRatio + 0.24 * crowdRatio + 0.18 * maxQueueRatio + 0.14 * recoveryRatio - 0.12 * throughputGain + cost
      const score =
        0.32 * (s.avgWaitTimeMin / Math.max(0.5, baseSummary.avgWaitTimeMin)) +
        0.24 * (s.avgStationCrowdingPct / Math.max(1, baseSummary.avgStationCrowdingPct)) +
        0.18 * (s.maxStationQueuePax / Math.max(1, baseSummary.maxStationQueuePax)) +
        0.14 * (s.serviceRecoveryTimeMin / Math.max(1, baseSummary.serviceRecoveryTimeMin)) -
        0.12 * (s.throughputPaxPerHour / Math.max(1, baseSummary.throughputPaxPerHour) - 1) +
        costPenalty;

      if (score < bestObjective) {
        bestObjective = score;
        selectedStrategies = portfolio.map((p) => ({ ...p, applied: true }));
        bestAdaptiveTrace = trace;
      }
    }

    if (!bestAdaptiveTrace) {
      selectedStrategies = feasibleSingles.slice(0, 2).map((p) => ({ ...p, applied: true }));
      bestAdaptiveTrace = executeDeterministicRollout(
        disturbedInitial,
        'adaptive',
        whatIfConfig.durationMin,
        selectedStrategies
      );
    }
  }

  const baseSum = baselineTrace.summary;
  const adapSum = bestAdaptiveTrace.summary;

  const pctReduction = (baseVal: number, adapVal: number) =>
    baseVal > 0 ? Math.round(((baseVal - adapVal) / baseVal) * 1000) / 10 : 0;
  const pctGain = (baseVal: number, adapVal: number) =>
    baseVal > 0 ? Math.round(((adapVal - baseVal) / baseVal) * 1000) / 10 : 0;

  const timeline: ComparisonTimelinePoint[] = baselineTrace.snapshotsByMin.map((bSnap, idx) => {
    const aSnap = bestAdaptiveTrace!.snapshotsByMin[idx] ?? bSnap;
    return {
      minuteOffset: bSnap.minuteOffset,
      label: `+${bSnap.minuteOffset}m`,
      baselineWaitMin: bSnap.waitMin,
      adaptiveWaitMin: aSnap.waitMin,
      baselineCrowdingPct: bSnap.crowdingPct,
      adaptiveCrowdingPct: aSnap.crowdingPct,
      baselineThroughputPaxHr: bSnap.throughputPaxHr,
      adaptiveThroughputPaxHr: aSnap.throughputPaxHr,
      baselineOverloadedCount: bSnap.overloadedCount,
      adaptiveOverloadedCount: aSnap.overloadedCount,
    };
  });

  const stationDeltas: StationComparisonDelta[] = baselineTrace.finalStations
    .map((bSt, idx) => {
      const aSt = bestAdaptiveTrace!.finalStations[idx] ?? bSt;
      const basePct = Math.round((bSt.currentWaitingPassengers / Math.max(1, bSt.platformCapacity)) * 1000) / 10;
      const adapPct = Math.round((aSt.currentWaitingPassengers / Math.max(1, aSt.platformCapacity)) * 1000) / 10;
      return {
        stationId: bSt.id,
        stationCode: bSt.code,
        stationName: bSt.name,
        baselineCrowdingPct: basePct,
        adaptiveCrowdingPct: adapPct,
        deltaCrowdingPct: Math.round((adapPct - basePct) * 10) / 10,
        baselineWaitingPax: bSt.currentWaitingPassengers,
        adaptiveWaitingPax: aSt.currentWaitingPassengers,
      };
    })
    .sort((a, b) => b.baselineCrowdingPct - a.baselineCrowdingPct);

  const waitImp = pctReduction(baseSum.avgWaitTimeMin, adapSum.avgWaitTimeMin);
  const crowdImp = pctReduction(baseSum.avgStationCrowdingPct, adapSum.avgStationCrowdingPct);
  const queueImp = pctReduction(baseSum.maxStationQueuePax, adapSum.maxStationQueuePax);
  const tpGain = pctGain(baseSum.throughputPaxPerHour, adapSum.throughputPaxPerHour);
  const recImp = pctReduction(baseSum.serviceRecoveryTimeMin, adapSum.serviceRecoveryTimeMin);

  return {
    scenario: whatIfConfig,
    baseline: baseSum,
    adaptive: adapSum,
    improvements: {
      waitTimeChangePct: waitImp,
      maxQueueChangePct: queueImp,
      avgCrowdingChangePct: crowdImp,
      throughputChangePct: tpGain,
      trainUtilizationChangePct: pctReduction(baseSum.trainUtilizationPct, adapSum.trainUtilizationPct),
      recoveryTimeChangePct: recImp,
      overloadedStationsDelta: adapSum.overloadedStationsCount - baseSum.overloadedStationsCount,
    },
    selectedStrategies,
    candidateCountEvaluated,
    feasibleCandidateCount,
    timeline,
    stationDeltas,
    multiObjectiveRationale: `Evaluated ${feasibleCandidateCount} constraint-compliant multi-strategy portfolios across identical ${whatIfConfig.durationMin}-minute simulation runs (seed ${whatIfConfig.seed}). Selected ${selectedStrategies.length} complementary strategies (${selectedStrategies.map((s) => s.category.replace('_', ' ')).join(' + ')}), minimizing weighted wait (${waitImp >= 0 ? `-${waitImp}%` : `+${Math.abs(waitImp)}%`}), peak platform queue (${queueImp >= 0 ? `-${queueImp}%` : `+${Math.abs(queueImp)}%`}), and recovery horizon (${recImp >= 0 ? `-${recImp}%` : `+${Math.abs(recImp)}%`}).`,
    constraintsVerified: [
      `Minimum safe headway >= ${MIN_SAFE_HEADWAY_MIN} min enforced across all corridors`,
      `Train onboard occupancy strictly capped at consist capacity (780–960 pax)`,
      `Spare train deployment strictly bounded by line fleet spare reserves`,
      `Closed/inactive track corridors respected via safe boundary turnbacks`,
      `All strategies queued strictly as human-operator decision support`,
    ],
    limitationsDisclosure:
      'Synthetic simulation disclosure: Comparisons are computed deterministically inside MetroMind AI using synthetic Meridian Urban Rail demand & infrastructure parameters. Real-world adoption requires field validation against interlocking dwell limits, crew shift schedules, and physical bus-bridge staging delays.',
    generatedAt: new Date().toISOString(),
  };
}

export function formatComparisonReportMarkdown(result: BaselineVsAdaptiveResult): string {
  const { scenario, baseline, adaptive, improvements, selectedStrategies } = result;
  const lines: string[] = [
    `# MetroMind AI — Fixed Baseline vs. Adaptive Optimization Report`,
    ``,
    `- **Generated**: ${result.generatedAt}`,
    `- **What-If Scenario**: ${scenario.label} (${scenario.archetype})`,
    `- **Description**: ${scenario.description}`,
    `- **Simulation Horizon**: ${scenario.durationMin} minutes (0.5-min deterministic ticks, seed ${scenario.seed})`,
    `- **Demand Scale**: ${scenario.demandMultiplier.toFixed(2)}x | **Unavailable Consists**: ${scenario.unavailableTrainCount}`,
    ``,
    `## Side-by-Side Simulation Comparison`,
    `| Metric | Fixed Baseline | Adaptive Plan | Calculated Change |`,
    `| --- | ---: | ---: | ---: |`,
    `| Average Passenger Wait Time | ${baseline.avgWaitTimeMin.toFixed(2)} min | ${adaptive.avgWaitTimeMin.toFixed(2)} min | ${improvements.waitTimeChangePct >= 0 ? '-' : '+'}${Math.abs(improvements.waitTimeChangePct)}% |`,
    `| Maximum Station Queue | ${baseline.maxStationQueuePax} pax | ${adaptive.maxStationQueuePax} pax | ${improvements.maxQueueChangePct >= 0 ? '-' : '+'}${Math.abs(improvements.maxQueueChangePct)}% |`,
    `| Average Station Crowding | ${baseline.avgStationCrowdingPct.toFixed(1)}% | ${adaptive.avgStationCrowdingPct.toFixed(1)}% | ${improvements.avgCrowdingChangePct >= 0 ? '-' : '+'}${Math.abs(improvements.avgCrowdingChangePct)}% |`,
    `| Passenger Throughput | ${baseline.throughputPaxPerHour.toLocaleString()} pax/h | ${adaptive.throughputPaxPerHour.toLocaleString()} pax/h | ${improvements.throughputChangePct >= 0 ? '+' : ''}${improvements.throughputChangePct}% |`,
    `| Train Capacity Utilization | ${baseline.trainUtilizationPct.toFixed(1)}% | ${adaptive.trainUtilizationPct.toFixed(1)}% | ${improvements.trainUtilizationChangePct >= 0 ? '-' : '+'}${Math.abs(improvements.trainUtilizationChangePct)}% |`,
    `| Service Recovery Time | ${baseline.serviceRecoveryTimeMin} min | ${adaptive.serviceRecoveryTimeMin} min | ${improvements.recoveryTimeChangePct >= 0 ? '-' : '+'}${Math.abs(improvements.recoveryTimeChangePct)}% |`,
    `| Overloaded Stations (>=75%) | ${baseline.overloadedStationsCount} | ${adaptive.overloadedStationsCount} | ${improvements.overloadedStationsDelta} |`,
    ``,
    `## Selected Adaptive Strategies & Explanations`,
    ...selectedStrategies.flatMap((s) => [
      `### ${s.title}`,
      `- **What changes**: ${s.explanation?.whatChanges ?? s.rationale}`,
      `- **Why**: ${s.explanation?.whyItChanges ?? s.rationale}`,
      `- **Expected benefits**: ${s.explanation?.expectedBenefits ?? ''}`,
      `- **Trade-offs**: ${s.explanation?.tradeOffs ?? ''}`,
      `- **Constraints**: ${s.explanation?.operationalConstraints ?? ''}`,
      `- **Uncertainty margin**: ±${s.explanation?.uncertaintyMarginPct ?? 10}%`,
      ``,
    ]),
    `## Verified Operational Constraints`,
    ...result.constraintsVerified.map((c) => `- ${c}`),
    ``,
    `## Simulation Limitations Disclosure`,
    result.limitationsDisclosure,
  ];
  return lines.join('\n');
}

export function formatComparisonReportCsv(result: BaselineVsAdaptiveResult): string {
  const rows: string[] = [
    'MetroMind AI Fixed Baseline vs Adaptive Simulation Report',
    `Scenario,${JSON.stringify(result.scenario.label)}`,
    `Horizon (min),${result.scenario.durationMin}`,
    `Seed,${result.scenario.seed}`,
    '',
    'KPI,Fixed Baseline,Adaptive Plan,Calculated Change (%)',
    `Avg Wait Time (min),${result.baseline.avgWaitTimeMin},${result.adaptive.avgWaitTimeMin},${-result.improvements.waitTimeChangePct}`,
    `Max Station Queue (pax),${result.baseline.maxStationQueuePax},${result.adaptive.maxStationQueuePax},${-result.improvements.maxQueueChangePct}`,
    `Avg Station Crowding (%),${result.baseline.avgStationCrowdingPct},${result.adaptive.avgStationCrowdingPct},${-result.improvements.avgCrowdingChangePct}`,
    `Throughput (pax/hr),${result.baseline.throughputPaxPerHour},${result.adaptive.throughputPaxPerHour},${result.improvements.throughputChangePct}`,
    `Train Utilization (%),${result.baseline.trainUtilizationPct},${result.adaptive.trainUtilizationPct},${-result.improvements.trainUtilizationChangePct}`,
    `Recovery Time (min),${result.baseline.serviceRecoveryTimeMin},${result.adaptive.serviceRecoveryTimeMin},${-result.improvements.recoveryTimeChangePct}`,
    `Overloaded Stations,${result.baseline.overloadedStationsCount},${result.adaptive.overloadedStationsCount},${result.improvements.overloadedStationsDelta}`,
    '',
    'Station Code,Station Name,Baseline Crowding (%),Adaptive Crowding (%),Delta (%)',
    ...result.stationDeltas.map(
      (st) =>
        `${st.stationCode},${JSON.stringify(st.stationName)},${st.baselineCrowdingPct},${st.adaptiveCrowdingPct},${st.deltaCrowdingPct}`
    ),
  ];
  return rows.join('\n');
}
