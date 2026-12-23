import {
  DisruptionEvent,
  FailurePrediction,
  MetroLine,
  OptimizationStrategy,
  Station,
  Train,
} from '../types/metro';

export function computeOptimizationStrategies(
  lines: MetroLine[],
  stations: Station[],
  trains: Train[],
  disruptions: DisruptionEvent[],
  predictions: FailurePrediction[],
  appliedIds: string[]
): OptimizationStrategy[] {
  const strategies: OptimizationStrategy[] = [];
  const stationMap = new Map(stations.map((s) => [s.id, s]));

  // 1. Headway compression on most congested/delayed lines with spare fleet
  const lineScores = lines.map((line) => {
    const lineStations = line.stationIds
      .map((id) => stationMap.get(id))
      .filter((s): s is Station => Boolean(s));
    const avgLoad =
      lineStations.reduce(
        (acc, st) => acc + st.currentWaitingPassengers / Math.max(1, st.platformCapacity),
        0
      ) / Math.max(1, lineStations.length);
    const lineTrains = trains.filter((t) => t.lineId === line.id);
    const avgDelay =
      lineTrains.reduce((acc, t) => acc + t.delaySec, 0) / Math.max(1, lineTrains.length);
    return { line, avgLoad, avgDelay, lineStations };
  });

  lineScores.sort((a, b) => b.avgLoad + b.avgDelay / 180 - (a.avgLoad + a.avgDelay / 180));

  for (const item of lineScores.slice(0, 2)) {
    if (item.line.fleetSpare > 0) {
      const id = `OPT-HDW-${item.line.id}`;
      const waitReduction = Math.round(
        Math.min(34, 15 + item.avgLoad * 18 + (item.line.fleetSpare > 1 ? 5 : 0))
      );
      const crowdReduction = Math.round(Math.min(29, 12 + item.avgLoad * 16));
      strategies.push({
        id,
        title: `Inject Spare Consist on ${item.line.code} (${item.line.name})`,
        category: 'headway_compression',
        targetLineId: item.line.id,
        targetStationIds: item.line.stationIds,
        estimatedWaitReductionPct: waitReduction,
        estimatedCrowdingReductionPct: crowdReduction,
        estimatedThroughputGainPct: Math.round(waitReduction * 0.72),
        implementationCostScore: 2,
        feasibilityLabel: '5-Min Dispatch',
        rationale: `Deploys ${item.line.fleetSpare > 1 ? '1 reserve consist' : 'reserve consist'} to tighten ${item.line.code} headway from ${item.line.headwayMin.toFixed(1)}m toward ${Math.max(2.6, item.line.baseHeadwayMin - 1.1).toFixed(1)}m, clearing ${(item.avgLoad * 100).toFixed(0)}% platform saturation.`,
        applied: appliedIds.includes(id),
      });
    }
  }

  // 2. Short-turn loop routing on non-loop lines with high core-to-terminus demand skew
  for (const item of lineScores) {
    if (!item.line.isLoop && item.line.stationIds.length >= 5) {
      const id = `OPT-STN-${item.line.id}`;
      const coreStations = item.line.stationIds.slice(1, item.line.stationIds.length - 1);
      const waitReduction = Math.round(Math.min(28, 12 + item.avgLoad * 14));
      const crowdReduction = Math.round(Math.min(32, 14 + item.avgLoad * 18));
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
        rationale: `Turns alternating ${item.line.code} trains between ${stationMap.get(coreStations[0])?.code ?? ''} and ${stationMap.get(coreStations[coreStations.length - 1])?.code ?? ''}, boosting central interchange frequency without extra rolling stock.`,
        applied: appliedIds.includes(id),
      });
      break;
    }
  }

  // 3. Express Skip-Stop dwell balancing on lines with high train delay or active corridor disruption
  const topDelayedLine = [...lineScores].sort((a, b) => b.avgDelay - a.avgDelay)[0];
  if (topDelayedLine) {
    const lowDemandStops = topDelayedLine.lineStations
      .filter((s) => !s.isInterchange && s.currentWaitingPassengers < s.platformCapacity * 0.45)
      .slice(0, 2)
      .map((s) => s.id);
    const id = `OPT-SKP-${topDelayedLine.line.id}`;
    strategies.push({
      id,
      title: `Alternating Express Skip-Stop on ${topDelayedLine.line.code}`,
      category: 'skip_stop',
      targetLineId: topDelayedLine.line.id,
      targetStationIds: lowDemandStops.length > 0 ? lowDemandStops : [topDelayedLine.line.stationIds[0]],
      estimatedWaitReductionPct: 16,
      estimatedCrowdingReductionPct: 14,
      estimatedThroughputGainPct: 19,
      implementationCostScore: 1,
      feasibilityLabel: 'Immediate',
      rationale: `Skips low-volume intermediate stops on every 2nd run to recover ${Math.round(topDelayedLine.avgDelay)}s schedule drift and stabilize headway spacing.`,
      applied: appliedIds.includes(id),
    });
  }

  // 4. Feeder Shuttle & Platform Crowd Metering for overcrowded / disrupted / high-risk stations
  const saturatedStations = stations
    .filter(
      (s) =>
        s.currentWaitingPassengers / Math.max(1, s.platformCapacity) >= 0.55 ||
        disruptions.some((d) => d.active && d.targetId === s.id) ||
        predictions.some((p) => p.assetId === s.id && (p.riskTier === 'high' || p.riskTier === 'critical'))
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
      rationale: `Activates concourse turnstile metering at ${names} and dispatches parallel express bus bridges to offload 24% of surface-transfer demand.`,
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

  // Diminishing returns combination formula: 1 - prod(1 - r_i)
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
