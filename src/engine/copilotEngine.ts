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
import {
  buildHourlyDemandProfile,
  computeLinePerformanceBreakdown,
} from './analyticsEngine';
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

  // 0a. Active service disruptions / incidents overview
  if (
    (q.includes('disruption') || q.includes('incident') || q.includes('active outage')) &&
    !q.includes('what happens if') &&
    !q.includes('unavailable')
  ) {
    const activeIncidents = ctx.disruptions.filter((d) => d.active);
    const closedCorridors = ctx.connections.filter((c) => c.operationalState === 'inactive');
    const heldTrains = ctx.trains.filter((t) => t.status === 'held');

    if (activeIncidents.length === 0 && closedCorridors.length === 0) {
      return {
        intent: 'active_disruptions',
        headline: 'No Active Service Disruptions',
        facts: [
          {
            label: 'Active Incidents',
            value: '0 active',
            detail: 'All scheduled corridors are open',
          },
          {
            label: 'Network Availability',
            value: `${ctx.metrics.networkAvailabilityPct.toFixed(1)}%`,
            detail: `${ctx.connections.length} total track segments open`,
          },
          {
            label: 'Held Consists',
            value: `${heldTrains.length} trains`,
            detail: `${ctx.metrics.delayedTrains}/${ctx.metrics.activeTrains} trains running behind schedule`,
          },
          {
            label: 'Top Watch Item',
            value: rankedAssets[0] ? `${rankedAssets[0].assetCode} (${rankedAssets[0].heuristicRiskScorePct}%)` : 'Nominal',
            detail: rankedAssets[0]?.assetName ?? 'No elevated asset risk',
          },
        ],
        evidenceSummary: `There are currently 0 active service disruptions and 0 closed corridors across the Meridian network (availability ${ctx.metrics.networkAvailabilityPct.toFixed(1)}%). Monitor ${rankedAssets[0]?.assetCode ?? 'priority assets'} for preventive maintenance.`,
      };
    }

    const worst = [...activeIncidents].sort((a, b) => b.severity - a.severity)[0];
    return {
      intent: 'active_disruptions',
      headline: `${activeIncidents.length} Active Disruption(s) · ${closedCorridors.length} Closed Segment(s)`,
      facts: [
        {
          label: 'Active Incidents',
          value: `${activeIncidents.length} active`,
          detail: activeIncidents.slice(0, 3).map((d) => `${d.title} (L${d.severity})`).join(' | '),
        },
        {
          label: 'Highest Severity',
          value: worst ? `Level ${worst.severity} · ${worst.failureMode.replace(/_/g, ' ')}` : 'Corridor closure',
          detail: worst ? `${worst.title} (${worst.durationMin}m)` : closedCorridors.map((c) => c.code).join(', '),
        },
        {
          label: 'Closed Corridors',
          value: `${closedCorridors.length} inactive`,
          detail: closedCorridors.length > 0 ? closedCorridors.map((c) => c.code).join(', ') : 'None closed',
        },
        {
          label: 'Service Impact',
          value: `${ctx.metrics.delayedTrains} delayed · ${heldTrains.length} held`,
          detail: `Network availability ${ctx.metrics.networkAvailabilityPct.toFixed(1)}% · Avg wait ${ctx.metrics.avgWaitTimeMin.toFixed(2)}m`,
        },
      ],
      evidenceSummary: `Detected ${activeIncidents.length} active service disruption(s) and ${closedCorridors.length} closed corridor(s), causing ${ctx.metrics.delayedTrains} delayed consists and ${ctx.metrics.avgWaitTimeMin.toFixed(2)} min average passenger wait.`,
    };
  }

  // 0b. Delayed routes / lines breakdown
  if (
    (q.includes('route') || q.includes('line') || q.includes('corridor')) &&
    (q.includes('delay') || q.includes('slow') || q.includes('late') || q.includes('behind')) &&
    findMentionedStations(q, ctx.stations).length === 0
  ) {
    const lineStats = computeLinePerformanceBreakdown(ctx.lines, ctx.stations, ctx.trains)
      .sort((a, b) => b.avgDelaySec - a.avgDelaySec);
    const worstLine = lineStats[0];
    const delayedLines = lineStats.filter((l) => l.avgDelaySec > 30 || l.onTimePct < 95);

    return {
      intent: 'delayed_routes',
      headline:
        worstLine && worstLine.avgDelaySec > 30
          ? `Highest Route Delay: ${worstLine.lineCode} ${worstLine.lineName} (+${worstLine.avgDelaySec}s avg)`
          : 'All Routes Operating Near Schedule',
      facts: lineStats.slice(0, 4).map((l) => ({
        label: `${l.lineCode} · ${l.lineName}`,
        value: `+${l.avgDelaySec}s · ${l.onTimePct}% OTP`,
        detail: `Train load ${l.avgTrainLoadPct}% · Headway ${l.headwayMin}m · ${l.waitingPax.toLocaleString()} waiting`,
      })),
      evidenceSummary:
        delayedLines.length > 0
          ? `${delayedLines.length} line(s) show measurable delay or sub-95% OTP, led by ${worstLine.lineCode} (${worstLine.lineName}) at +${worstLine.avgDelaySec}s average delay and ${worstLine.onTimePct}% on-time performance.`
          : `All ${lineStats.length} active metro lines are maintaining >=95% on-time performance (highest avg drift is +${worstLine?.avgDelaySec ?? 0}s on ${worstLine?.lineCode ?? 'network'}).`,
    };
  }

  // 0c. Predicted peak hours
  if (q.includes('peak') || q.includes('rush hour') || q.includes('busiest hour') || q.includes('predicted hour')) {
    const estMultiplier = Math.max(0.8, Math.min(1.6, ctx.metrics.networkLoadPct / 58));
    const profile = buildHourlyDemandProfile(ctx.stations, ctx.lines, estMultiplier);
    const rankedHours = [...profile].sort((a, b) => b.projectedDemandPax - a.projectedDemandPax);
    const peak1 = rankedHours[0];
    const peak2 = rankedHours[1];
    const morningPeak = profile
      .filter((p) => p.hour >= 6 && p.hour <= 11)
      .sort((a, b) => b.projectedDemandPax - a.projectedDemandPax)[0];
    const eveningPeak = profile
      .filter((p) => p.hour >= 16 && p.hour <= 21)
      .sort((a, b) => b.projectedDemandPax - a.projectedDemandPax)[0];

    return {
      intent: 'predicted_peak_hours',
      headline: `Predicted Peak Window: ${peak1.hourLabel} (${peak1.utilizationPct}% est. utilization)`,
      facts: [
        {
          label: 'Highest Hourly Demand',
          value: `${peak1.hourLabel} · ${peak1.projectedDemandPax.toLocaleString()} pax/h`,
          detail: `Capacity ${peak1.scheduledCapacityPax.toLocaleString()} pax/h (${peak1.utilizationPct}% utilized)`,
        },
        {
          label: 'Morning Peak',
          value: `${morningPeak.hourLabel} · ${morningPeak.projectedDemandPax.toLocaleString()} pax/h`,
          detail: `${morningPeak.utilizationPct}% scheduled capacity`,
        },
        {
          label: 'Evening Peak',
          value: `${eveningPeak.hourLabel} · ${eveningPeak.projectedDemandPax.toLocaleString()} pax/h`,
          detail: `${eveningPeak.utilizationPct}% scheduled capacity`,
        },
        {
          label: 'Runner-Up Hour',
          value: `${peak2.hourLabel} · ${peak2.projectedDemandPax.toLocaleString()} pax/h`,
          detail: `Based on current demand scaling factor (${estMultiplier.toFixed(2)}x)`,
        },
      ],
      evidenceSummary: `Hourly demand modeling predicts peak network load at ${peak1.hourLabel} (${peak1.projectedDemandPax.toLocaleString()} pax/hr, ${peak1.utilizationPct}% capacity), with distinct morning (${morningPeak.hourLabel}) and evening (${eveningPeak.hourLabel}) rush surges.`,
    };
  }

  // 0d. Adaptive metering priority
  if (q.includes('meter') || q.includes('adaptive metering') || q.includes('entry control') || q.includes('gate hold')) {
    const top1 = rankedCongestion[0];
    const top2 = rankedCongestion[1];
    const top3 = rankedCongestion[2];
    const meteringStrat = ctx.strategies.find((s) => s.category === 'shuttle_metering' && s.feasible);

    return {
      intent: 'adaptive_metering_priority',
      headline: `Metering Priority #1: ${top1.station.name} (${top1.loadPct}% load)`,
      facts: [
        {
          label: 'Priority 1 (Immediate)',
          value: `${top1.station.name} (${top1.station.code})`,
          detail: `${top1.loadPct}% load · ${top1.station.currentWaitingPassengers.toLocaleString()} / ${top1.station.platformCapacity} pax`,
        },
        {
          label: 'Priority 2',
          value: `${top2.station.name} (${top2.station.code})`,
          detail: `${top2.loadPct}% load · ${top2.station.currentWaitingPassengers.toLocaleString()} pax waiting`,
        },
        {
          label: 'Priority 3',
          value: `${top3.station.name} (${top3.station.code})`,
          detail: `${top3.loadPct}% load · ${top3.station.currentWaitingPassengers.toLocaleString()} pax waiting`,
        },
        {
          label: 'Recommended Metering Action',
          value: meteringStrat ? meteringStrat.title : 'Concourse entry throttling (15–20%)',
          detail: meteringStrat
            ? `Wait -${meteringStrat.estimatedWaitReductionPct}% · Crowding -${meteringStrat.estimatedCrowdingReductionPct}%`
            : 'Apply temporary fare-gate pulsing at top interchange hubs',
        },
      ],
      evidenceSummary: `${top1.station.name} (${top1.station.code}) should receive adaptive metering first at ${top1.loadPct}% platform load, followed by ${top2.station.name} (${top2.loadPct}%) and ${top3.station.name} (${top3.loadPct}%).`,
    };
  }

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
