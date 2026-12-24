import {
  AssetDisruptionForecast,
  CopilotCalculatedFacts,
  DisruptionEvent,
  InfrastructureAnomaly,
  InfrastructureAssetRecord,
  MaintenanceRecommendation,
  MetroLine,
  OptimizationStrategy,
  RailwayConnection,
  SimulationMetrics,
  Station,
  Train,
} from '../types/metro';
import { simulateDisruptionCascade } from './disruptionEngine';

export interface CopilotStateContext {
  metrics: SimulationMetrics;
  stations: Station[];
  connections: RailwayConnection[];
  lines: MetroLine[];
  trains: Train[];
  disruptions: DisruptionEvent[];
  assets: InfrastructureAssetRecord[];
  anomalies: InfrastructureAnomaly[];
  forecasts: AssetDisruptionForecast[];
  recommendations: MaintenanceRecommendation[];
  strategies: OptimizationStrategy[];
}

function findMentionedStations(question: string, stations: Station[]): Station[] {
  const q = question.toLowerCase();
  const matched: Station[] = [];

  // Match "station 5", "station #5", "st-5" -> 1-indexed station order
  const numMatch = q.match(/\bstation\s*#?\s*(\d{1,2})\b/);
  if (numMatch) {
    const idx = Number(numMatch[1]) - 1;
    if (idx >= 0 && idx < stations.length) {
      matched.push(stations[idx]);
    }
  }

  for (const s of stations) {
    if (
      q.includes(s.name.toLowerCase()) ||
      q.includes(s.code.toLowerCase()) ||
      q.includes(s.id.toLowerCase())
    ) {
      if (!matched.some((m) => m.id === s.id)) {
        matched.push(s);
      }
    }
  }

  return matched;
}

function findConnectionFromQuestion(
  question: string,
  stations: Station[],
  connections: RailwayConnection[]
): RailwayConnection | undefined {
  const q = question.toLowerCase();

  for (const c of connections) {
    if (q.includes(c.code.toLowerCase()) || q.includes(c.id.toLowerCase())) {
      return c;
    }
  }

  const mentioned = findMentionedStations(question, stations);
  if (mentioned.length >= 2) {
    const a = mentioned[0].id;
    const b = mentioned[1].id;
    const direct = connections.find(
      (c) =>
        (c.fromStationId === a && c.toStationId === b) ||
        (c.fromStationId === b && c.toStationId === a)
    );
    if (direct) return direct;
  }

  if (mentioned.length === 1) {
    const sId = mentioned[0].id;
    return connections.find((c) => c.fromStationId === sId || c.toStationId === sId);
  }

  // Default to the highest-load or highest-risk active corridor
  return [...connections].sort((a, b) => b.loadFactorPct - a.loadFactorPct)[0];
}

export function answerCopilotQuestionDeterministically(
  question: string,
  ctx: CopilotStateContext
): CopilotCalculatedFacts {
  const q = question.toLowerCase().trim();
  const stationMap = new Map(ctx.stations.map((s) => [s.id, s]));

  const rankedCongestion = [...ctx.stations]
    .map((s) => ({
      station: s,
      loadPct: Math.round((s.currentWaitingPassengers / Math.max(1, s.platformCapacity)) * 1000) / 10,
    }))
    .sort((a, b) => b.loadPct - a.loadPct);

  const rankedAssets = [...ctx.assets].sort(
    (a, b) => b.heuristicRiskScorePct - a.heuristicRiskScorePct
  );

  // 1. Corridor unavailability / closure impact
  if (
    q.includes('unavailable') ||
    q.includes('close') ||
    q.includes('closure') ||
    q.includes('outage') ||
    q.includes('what happens if') ||
    q.includes('connection')
  ) {
    const targetConn = findConnectionFromQuestion(q, ctx.stations, ctx.connections);
    if (targetConn) {
      const fromName = stationMap.get(targetConn.fromStationId)?.name ?? targetConn.fromStationId;
      const toName = stationMap.get(targetConn.toStationId)?.name ?? targetConn.toStationId;
      const cascade = simulateDisruptionCascade(
        {
          targetType: 'connection',
          targetId: targetConn.id,
          failureMode: 'track_circuit_failure',
          severity: 3,
          durationMin: 45,
        },
        ctx.stations,
        ctx.connections,
        ctx.lines
      );
      const lineTrains = ctx.trains.filter((t) => t.lineId === targetConn.lineId);

      return {
        intent: 'corridor_closure_impact',
        headline: `Simulated Closure Impact: ${targetConn.code} (${fromName} ↔ ${toName})`,
        facts: [
          {
            label: 'Affected Corridor',
            value: `${fromName} ↔ ${toName}`,
            detail: `Line ${targetConn.lineId} · Base travel ${targetConn.baseTravelTimeMin}m · Load ${targetConn.loadFactorPct}%`,
          },
          {
            label: 'Impacted Stations',
            value: `${cascade.affectedStationsCount} stations`,
            detail: cascade.stationImpacts.slice(0, 4).map((s) => s.stationName).join(', '),
          },
          {
            label: 'Peak Locus Delay',
            value: `+${cascade.maxStationDelayMin.toFixed(1)} min`,
            detail: `Peak network load reaches ${cascade.peakNetworkLoadPct.toFixed(1)}%`,
          },
          {
            label: 'Passenger-Hours Lost (45m)',
            value: `${cascade.totalPassengerHoursLost.toLocaleString()} pax-hrs`,
            detail: `${lineTrains.length} consists on ${targetConn.lineId} require turnaround or metering`,
          },
        ],
        evidenceSummary: `Calculated by running graph-hop cascade propagation for a 45-minute severity-3 closure on ${targetConn.code} (${fromName} ↔ ${toName}). Downstream spillover affects ${cascade.affectedStationsCount} stations with up to +${cascade.maxStationDelayMin.toFixed(1)} min added wait.`,
      };
    }
  }

  // 2. Specific station delay diagnostics (e.g., "Why is Station 5 experiencing delays?")
  const mentionedStations = findMentionedStations(q, ctx.stations);
  if (
    mentionedStations.length > 0 &&
    (q.includes('why') || q.includes('delay') || q.includes('station') || q.includes('slow'))
  ) {
    const st = mentionedStations[0];
    const stIndex = ctx.stations.findIndex((s) => s.id === st.id) + 1;
    const loadPct = Math.round((st.currentWaitingPassengers / Math.max(1, st.platformCapacity)) * 1000) / 10;
    const touchingConns = ctx.connections.filter(
      (c) => c.fromStationId === st.id || c.toStationId === st.id
    );
    const touchingIds = new Set([st.id, ...touchingConns.map((c) => c.id)]);
    const activeIncidents = ctx.disruptions.filter(
      (d) => d.active && touchingIds.has(d.targetId)
    );
    const inactiveConns = touchingConns.filter((c) => c.operationalState === 'inactive');
    const lineTrains = ctx.trains.filter((t) => st.lineIds.includes(t.lineId));
    const delayedTrains = lineTrains.filter((t) => t.delaySec > 30 || t.status === 'delayed' || t.status === 'held');
    const linkedAssets = ctx.assets.filter((a) => a.associatedStationId === st.id);
    const topStationAsset = linkedAssets[0];

    const reasons: string[] = [];
    if (activeIncidents.length > 0) {
      reasons.push(`Active disruption: ${activeIncidents.map((d) => d.title).join('; ')}`);
    }
    if (inactiveConns.length > 0) {
      reasons.push(`Closed corridor segment(s): ${inactiveConns.map((c) => c.code).join(', ')}`);
    }
    if (delayedTrains.length > 0) {
      reasons.push(`${delayedTrains.length} consists delayed/held on lines ${st.lineIds.join(', ')}`);
    }
    if (loadPct >= 75) {
      reasons.push(`Platform crowding at ${loadPct}% (${st.currentWaitingPassengers}/${st.platformCapacity} pax)`);
    }
    if (topStationAsset && topStationAsset.heuristicRiskScorePct >= 45) {
      reasons.push(`${topStationAsset.assetCode} heuristic risk ${topStationAsset.heuristicRiskScorePct}%`);
    }
    if (st.infrastructure.drainageRiskPct >= 45) {
      reasons.push(`Elevated tunnel drainage stress (${st.infrastructure.drainageRiskPct}%)`);
    }
    if (reasons.length === 0) {
      reasons.push(
        `Normal peak dwell/transfer queue cycling (${st.dwellTimeSec}s dwell, ${delayedTrains.length} delayed trains)`
      );
    }

    return {
      intent: 'station_delay_diagnostics',
      headline: `Diagnostics for Station ${stIndex}: ${st.name} (${st.code})`,
      facts: [
        {
          label: 'Platform Occupancy',
          value: `${loadPct}%`,
          detail: `${st.currentWaitingPassengers.toLocaleString()} / ${st.platformCapacity.toLocaleString()} passengers`,
        },
        {
          label: 'Serving Lines & Delayed Consists',
          value: `${delayedTrains.length} / ${lineTrains.length} trains delayed`,
          detail: `Lines: ${st.lineIds.join(', ')} · Dwell ${st.dwellTimeSec}s`,
        },
        {
          label: 'Cumulative Delayed Pax',
          value: `${Math.round(st.cumulativeDelayedPassengers).toLocaleString()} pax`,
          detail: `Signal ${st.infrastructure.signalHealthPct}% · Drainage risk ${st.infrastructure.drainageRiskPct}%`,
        },
        {
          label: 'Observed Delay Drivers',
          value: `${reasons.length} active factor(s)`,
          detail: reasons.join(' | '),
        },
      ],
      evidenceSummary: `Station ${stIndex} (${st.name}, ${st.code}) is currently at ${loadPct}% platform load with ${delayedTrains.length} delayed consists across lines ${st.lineIds.join(', ')}. Primary calculated drivers: ${reasons.join('; ')}.`,
    };
  }

  // 3. Highest congestion query
  if (q.includes('congest') || q.includes('crowd') || q.includes('busy') || q.includes('overcrowd') || q.includes('waiting')) {
    const top = rankedCongestion[0];
    const second = rankedCongestion[1];
    const third = rankedCongestion[2];
    const overcrowdedCount = rankedCongestion.filter((r) => r.loadPct >= 80).length;

    return {
      intent: 'highest_congestion',
      headline: `Highest Platform Congestion: ${top.station.name} (${top.loadPct}%)`,
      facts: [
        {
          label: '#1 Congested Station',
          value: `${top.station.name} (${top.station.code})`,
          detail: `${top.loadPct}% load · ${top.station.currentWaitingPassengers.toLocaleString()} / ${top.station.platformCapacity} waiting`,
        },
        {
          label: '#2 Congested Station',
          value: `${second.station.name} (${second.loadPct}%)`,
          detail: `${second.station.currentWaitingPassengers.toLocaleString()} waiting`,
        },
        {
          label: '#3 Congested Station',
          value: `${third.station.name} (${third.loadPct}%)`,
          detail: `${third.station.currentWaitingPassengers.toLocaleString()} waiting`,
        },
        {
          label: 'Network Congestion Count',
          value: `${overcrowdedCount} stations ≥ 80%`,
          detail: `Network avg load ${ctx.metrics.networkLoadPct}% · Avg wait ${ctx.metrics.avgWaitTimeMin} min`,
        },
      ],
      evidenceSummary: `${top.station.name} (${top.station.code}) leads network congestion at ${top.loadPct}% (${top.station.currentWaitingPassengers} waiting passengers out of ${top.station.platformCapacity} capacity), followed by ${second.station.name} (${second.loadPct}%) and ${third.station.name} (${third.loadPct}%).`,
    };
  }

  // 4. Highest infrastructure risk query
  if (q.includes('risk') || q.includes('fail') || q.includes('asset') || q.includes('anomal') || q.includes('sensor')) {
    const top = rankedAssets[0];
    const second = rankedAssets[1];
    const criticalAnomalies = ctx.anomalies.filter((a) => a.severity === 'critical');

    return {
      intent: 'highest_risk',
      headline: `Highest Heuristic Risk Asset: ${top.assetCode} (${top.heuristicRiskScorePct}%)`,
      facts: [
        {
          label: '#1 Risk Subsystem',
          value: `${top.assetCode} · ${top.heuristicRiskScorePct}% (±${top.uncertaintyMarginPct}%)`,
          detail: `${top.assetName} · Est. RUL ${top.estimatedRulHours}h`,
        },
        {
          label: 'Primary Factor',
          value: top.contributingFactors[0]?.factor ?? 'Condition wear',
          detail: top.contributingFactors[0]?.reading ?? '',
        },
        {
          label: '#2 Risk Subsystem',
          value: `${second.assetCode} · ${second.heuristicRiskScorePct}% (±${second.uncertaintyMarginPct}%)`,
          detail: second.assetName,
        },
        {
          label: 'Active Telemetry Anomalies',
          value: `${ctx.anomalies.length} total (${criticalAnomalies.length} critical)`,
          detail: criticalAnomalies.slice(0, 2).map((a) => `${a.assetCode}: ${a.anomalyLabel}`).join(' | '),
        },
      ],
      evidenceSummary: `${top.assetName} (${top.assetCode}) ranks highest with a heuristic failure-risk score of ${top.heuristicRiskScorePct}% ±${top.uncertaintyMarginPct}% (note: synthetic heuristic estimate, not a verified field probability). ${ctx.anomalies.length} sensor/trend anomalies are active.`,
    };
  }

  // 5. Downstream congestion query
  if (q.includes('downstream') || q.includes('cascade') || q.includes('spillover') || q.includes('spread')) {
    const topForecast = ctx.forecasts[0];
    if (topForecast) {
      return {
        intent: 'downstream_congestion',
        headline: `Downstream Spillover Risk from ${topForecast.assetCode}`,
        facts: [
          {
            label: 'Primary Risk Source',
            value: `${topForecast.assetCode} (${topForecast.riskScorePct}%)`,
            detail: topForecast.targetName,
          },
          {
            label: 'Downstream Stations Exposed',
            value: `${topForecast.downstreamStationCount} adjacent stations`,
            detail: topForecast.downstreamStationNames.join(', '),
          },
          {
            label: 'Affected Active Consists',
            value: `${topForecast.affectedTrainCodes.length} trains`,
            detail: topForecast.affectedTrainCodes.join(', '),
          },
          {
            label: 'Estimated Passenger Impact',
            value: `${topForecast.estimatedAffectedPassengers.toLocaleString()} pax`,
            detail: `Projected max delay +${topForecast.projectedMaxDelayMin.toFixed(1)} min`,
          },
        ],
        evidenceSummary: `If ${topForecast.assetName} escalates along ${topForecast.targetName}, graph cascade modeling projects ${topForecast.downstreamStationCount} downstream stations (${topForecast.downstreamStationNames.join(', ')}) will absorb up to +${topForecast.projectedMaxDelayMin.toFixed(1)} min delay affecting ~${topForecast.estimatedAffectedPassengers.toLocaleString()} passengers.`,
      };
    }
  }

  // 6. Best operational recommendation query
  if (q.includes('recommend') || q.includes('best') || q.includes('action') || q.includes('mitigat') || q.includes('do')) {
    const pendingOpt = ctx.strategies.find((s) => !s.applied) ?? ctx.strategies[0];
    const topMaint =
      ctx.recommendations.find((r) => r.approvalStatus === 'pending') ?? ctx.recommendations[0];

    return {
      intent: 'best_recommendation',
      headline: 'Top Operational & Maintenance Recommendations',
      facts: [
        {
          label: 'Top Service Strategy',
          value: pendingOpt ? pendingOpt.title : 'All priority strategies active',
          detail: pendingOpt
            ? `Wait -${pendingOpt.estimatedWaitReductionPct}% · Crowding -${pendingOpt.estimatedCrowdingReductionPct}% (${pendingOpt.feasibilityLabel})`
            : undefined,
        },
        {
          label: 'Top Maintenance Action',
          value: topMaint ? `${topMaint.actionType}: ${topMaint.assetCode}` : 'No urgent backlog',
          detail: topMaint
            ? `${topMaint.priority} · Status: ${topMaint.approvalStatus.toUpperCase()} (requires human approval)`
            : undefined,
        },
        {
          label: 'Expected Relief',
          value: pendingOpt ? `${pendingOpt.estimatedWaitReductionPct}% wait reduction` : 'Sustained baseline',
          detail: topMaint?.expectedOperationalBenefit,
        },
      ],
      evidenceSummary: `Recommended service action: "${pendingOpt?.title ?? 'Maintain headway discipline'}" (est. -${pendingOpt?.estimatedWaitReductionPct ?? 0}% wait). Recommended infrastructure action (pending operator approval): "${topMaint?.actionType ?? 'Routine monitoring'}" on ${topMaint?.assetCode ?? 'network'}.`,
    };
  }

  // 7. General Network Summary
  const topCong = rankedCongestion[0];
  const topRisk = rankedAssets[0];
  return {
    intent: 'network_summary',
    headline: `Live Network State at ${ctx.metrics.timeLabel}`,
    facts: [
      {
        label: 'Network Load & Avg Wait',
        value: `${ctx.metrics.networkLoadPct}% · ${ctx.metrics.avgWaitTimeMin} min`,
        detail: `On-time ${ctx.metrics.onTimePerformancePct}% · ${ctx.metrics.delayedTrains}/${ctx.metrics.activeTrains} trains delayed`,
      },
      {
        label: 'Highest Congestion',
        value: `${topCong.station.name} (${topCong.loadPct}%)`,
        detail: `${topCong.station.currentWaitingPassengers} waiting passengers`,
      },
      {
        label: 'Highest Heuristic Risk',
        value: `${topRisk.assetCode} (${topRisk.heuristicRiskScorePct}% ±${topRisk.uncertaintyMarginPct}%)`,
        detail: topRisk.assetName,
      },
      {
        label: 'Anomalies & Pending Approvals',
        value: `${ctx.anomalies.length} anomalies · ${ctx.recommendations.filter((r) => r.approvalStatus === 'pending').length} pending`,
        detail: `${ctx.metrics.activeDisruptionsCount} active disruption(s)`,
      },
    ],
    evidenceSummary: `At ${ctx.metrics.timeLabel}, network load is ${ctx.metrics.networkLoadPct}% with ${ctx.metrics.avgWaitTimeMin} min average wait and ${ctx.metrics.onTimePerformancePct}% on-time performance. Peak congestion is at ${topCong.station.name} (${topCong.loadPct}%), and highest heuristic subsystem risk is ${topRisk.assetCode} (${topRisk.heuristicRiskScorePct}%).`,
  };
}
