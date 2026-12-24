import {
  DisruptionEvent,
  InfrastructureAssetRecord,
  MetroLine,
  OriginDestinationFlow,
  SimulationHistoryPoint,
  SimulationMetrics,
  Station,
  TimeframeFilter,
  Train,
} from '../types/metro';
import { getTimeOfDayDemandFactor } from './simulationEngine';

export interface TimeframeSeriesPoint {
  label: string;
  networkLoadPct: number;
  avgWaitTimeMin: number;
  onTimePerformancePct: number;
  passengerVolume: number;
  avgDelaySec: number;
  serviceReliabilityPct: number;
}

export interface IncidentAnalyticsSummary {
  bySeverity: { label: string; count: number; color: string }[];
  byCategory: { label: string; count: number; avgResolutionMin: number }[];
  totalIncidents: number;
  avgResolutionMin: number;
  activeTrainCount: number;
  inactiveTrainCount: number;
}

export interface HourlyDemandPoint {
  hourLabel: string;
  hour: number;
  projectedDemandPax: number;
  scheduledCapacityPax: number;
  utilizationPct: number;
}

export interface LinePerformanceBreakdown {
  lineId: string;
  lineCode: string;
  lineName: string;
  color: string;
  headwayMin: number;
  avgDelaySec: number;
  onTimePct: number;
  avgTrainLoadPct: number;
  waitingPax: number;
}

export function buildHourlyDemandProfile(
  stations: Station[],
  lines: MetroLine[],
  demandMultiplier: number
): HourlyDemandPoint[] {
  const totalBaseDemandPerHour =
    stations.reduce((sum, st) => sum + st.baseDemandRatePerMin, 0) * 60;

  const hourlyLineCapacity = lines.reduce((sum, l) => {
    const trainsPerHourPerDir = 60 / Math.max(2.5, l.headwayMin);
    const capPerTrain = l.id === 'L1' || l.id === 'L2' ? 960 : 780;
    return sum + trainsPerHourPerDir * capPerTrain * (l.isLoop ? 1.25 : 1.7);
  }, 0);

  const points: HourlyDemandPoint[] = [];
  for (let h = 5; h <= 23; h++) {
    const factor = getTimeOfDayDemandFactor(h * 60);
    const demand = Math.round(totalBaseDemandPerHour * factor * demandMultiplier);
    const cap = Math.round(hourlyLineCapacity * (h >= 7 && h <= 21 ? 1.0 : 0.72));
    points.push({
      hourLabel: `${String(h).padStart(2, '0')}:00`,
      hour: h,
      projectedDemandPax: demand,
      scheduledCapacityPax: cap,
      utilizationPct: Math.round((demand / Math.max(1, cap)) * 100),
    });
  }
  return points;
}

export function computeLinePerformanceBreakdown(
  lines: MetroLine[],
  stations: Station[],
  trains: Train[]
): LinePerformanceBreakdown[] {
  const stationMap = new Map(stations.map((s) => [s.id, s]));

  return lines.map((line) => {
    const lineTrains = trains.filter(
      (t) => t.lineId === line.id && t.status !== 'out_of_service'
    );
    const avgDelaySec = Math.round(
      lineTrains.reduce((s, t) => s + t.delaySec, 0) / Math.max(1, lineTrains.length)
    );
    const onTimeCount = lineTrains.filter(
      (t) => t.delaySec <= 90 && t.status !== 'held'
    ).length;
    const onTimePct = Math.round((onTimeCount / Math.max(1, lineTrains.length)) * 1000) / 10;
    const avgTrainLoadPct = Math.round(
      (lineTrains.reduce((s, t) => s + t.passengerLoad / Math.max(1, t.capacity), 0) /
        Math.max(1, lineTrains.length)) *
        100
    );
    const uniqueStationIds = Array.from(new Set(line.stationIds));
    const waitingPax = uniqueStationIds.reduce(
      (s, id) => s + (stationMap.get(id)?.currentWaitingPassengers ?? 0),
      0
    );

    return {
      lineId: line.id,
      lineCode: line.code,
      lineName: line.name,
      color: line.color,
      headwayMin: line.headwayMin,
      avgDelaySec,
      onTimePct,
      avgTrainLoadPct,
      waitingPax,
    };
  });
}

export function computeScaledOdFlows(
  odFlows: OriginDestinationFlow[],
  demandMultiplier: number,
  simTimeMin: number
): (OriginDestinationFlow & { liveHourlyVolume: number; congestionIndexPct: number })[] {
  const todFactor = getTimeOfDayDemandFactor(simTimeMin);
  return odFlows.map((flow) => {
    const liveHourlyVolume = Math.round(flow.baseHourlyVolume * demandMultiplier * todFactor);
    const congestionIndexPct = Math.min(130, Math.round((liveHourlyVolume / 5200) * 100));
    return {
      ...flow,
      liveHourlyVolume,
      congestionIndexPct,
    };
  });
}

export function formatMetricsCsv(
  scenarioName: string,
  metrics: SimulationMetrics,
  stations: Station[],
  lineBreakdown: LinePerformanceBreakdown[]
): string {
  const rows: string[] = [];
  rows.push('MetroMind AI Operational Telemetry Export');
  rows.push(`Scenario,${JSON.stringify(scenarioName)}`);
  rows.push(`Sim Clock,${metrics.timeLabel}`);
  rows.push(`Avg Wait Time (min),${metrics.avgWaitTimeMin}`);
  rows.push(`Network Load (%),${metrics.networkLoadPct}`);
  rows.push(`On-Time Performance (%),${metrics.onTimePerformancePct}`);
  rows.push(`Throughput (pax/hr),${metrics.throughputPerHour}`);
  rows.push('');
  rows.push('Line Code,Line Name,Headway (min),Avg Delay (s),On-Time (%),Train Load (%),Waiting Pax');
  for (const l of lineBreakdown) {
    rows.push(
      `${l.lineCode},${JSON.stringify(l.lineName)},${l.headwayMin},${l.avgDelaySec},${l.onTimePct},${l.avgTrainLoadPct},${l.waitingPax}`
    );
  }
  rows.push('');
  rows.push('Station Code,Station Name,Waiting Pax,Platform Capacity,Load (%),Signal Health (%),Track Wear (%),Status');
  for (const s of stations) {
    const loadPct = Math.round((s.currentWaitingPassengers / Math.max(1, s.platformCapacity)) * 100);
    rows.push(
      `${s.code},${JSON.stringify(s.name)},${s.currentWaitingPassengers},${s.platformCapacity},${loadPct},${s.infrastructure.signalHealthPct},${s.infrastructure.trackWearPct},${s.status}`
    );
  }
  return rows.join('\n');
}

export function buildTimeframeSeries(
  history: SimulationHistoryPoint[],
  timeframe: TimeframeFilter,
  stations: Station[],
  lines: MetroLine[],
  demandMultiplier: number,
  disruptions: DisruptionEvent[],
  trains: Train[]
): TimeframeSeriesPoint[] {
  const activeDisCount = disruptions.filter((d) => d.active).length;
  const activeTrains = trains.filter((t) => t.status !== 'out_of_service');
  const currentAvgDelaySec = Math.round(
    activeTrains.reduce((s, t) => s + t.delaySec, 0) / Math.max(1, activeTrains.length)
  );
  const totalWaiting = stations.reduce((s, st) => s + st.currentWaitingPassengers, 0);
  const basePaxPerStep = Math.max(400, Math.round(totalWaiting * 2.1 + lines.length * 650));

  if (timeframe === 'live') {
    if (history.length === 0) return [];
    return history.map((pt, idx) => {
      const wave = 1 + Math.sin(idx * 0.65) * 0.04;
      return {
        label: pt.timeLabel,
        networkLoadPct: pt.networkLoadPct,
        avgWaitTimeMin: pt.avgWaitTimeMin,
        onTimePerformancePct: pt.onTimePerformancePct,
        passengerVolume: Math.round(basePaxPerStep * (pt.networkLoadPct / 60) * wave),
        avgDelaySec: Math.max(0, Math.round(currentAvgDelaySec * (0.85 + 0.15 * wave))),
        serviceReliabilityPct: Math.max(
          50,
          Math.min(100, Math.round((pt.onTimePerformancePct * 0.85 + 15) * 10) / 10)
        ),
      };
    });
  }

  const totalBaseDemandPerMin = stations.reduce((s, st) => s + st.baseDemandRatePerMin, 0);
  const linePenalty = Math.min(18, activeDisCount * 5.2);
  const totalCap = Math.max(
    1,
    lines.reduce((s, l) => s + (60 / Math.max(2.5, l.headwayMin)) * (l.isLoop ? 1100 : 1450), 0)
  );

  const count = timeframe === '1h' ? 12 : timeframe === '24h' ? 24 : 7;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const points: TimeframeSeriesPoint[] = [];

  for (let i = 0; i < count; i++) {
    let label = '';
    let todFactor = 1.0;
    let harmonic = 0;

    if (timeframe === '1h') {
      const minsAgo = (count - 1 - i) * 5;
      label = minsAgo === 0 ? 'Now' : `-${minsAgo}m`;
      todFactor = getTimeOfDayDemandFactor(8 * 60 + 20 + (i - count + 1) * 5);
      harmonic = Math.sin(i * 0.85) * 0.08 + Math.cos(i * 0.4) * 0.04;
    } else if (timeframe === '24h') {
      label = `${String(i).padStart(2, '0')}:00`;
      todFactor = getTimeOfDayDemandFactor(i * 60);
      harmonic = Math.sin(i * 0.7) * 0.05;
    } else {
      label = days[i];
      const dayWeights = [1.04, 1.08, 1.06, 1.1, 1.16, 0.84, 0.76];
      todFactor = dayWeights[i];
      harmonic = Math.cos(i * 0.9) * 0.03;
    }

    const scale = Math.max(0.15, todFactor * Math.max(0.25, demandMultiplier) * (1 + harmonic));
    const hourlyDemand = Math.round(totalBaseDemandPerMin * 60 * scale);
    const passengerVolume =
      timeframe === '1h'
        ? Math.round(hourlyDemand / 12)
        : timeframe === '24h'
          ? hourlyDemand
          : Math.round(hourlyDemand * 16.5);

    const rawLoad = Math.round((hourlyDemand / totalCap) * 100 * (timeframe === '7d' ? 0.92 : 1));
    const networkLoadPct = Math.max(8, Math.min(108, rawLoad + (i === count - 1 ? activeDisCount * 6 : 0)));
    const avgWaitTimeMin = Math.round(
      Math.max(1.4, Math.min(11.8, 1.8 + (networkLoadPct / 100) * 5.2 + (activeDisCount > 0 ? (i >= count - 3 ? activeDisCount * 0.9 : 0.3) : 0))) *
        100
    ) / 100;
    const onTimePerformancePct =
      Math.round(
        Math.max(
          54,
          Math.min(99.6, 98.4 - Math.max(0, networkLoadPct - 55) * 0.32 - (i >= count - 3 ? linePenalty : linePenalty * 0.25))
        ) * 10
      ) / 10;
    const avgDelaySec = Math.max(
      0,
      Math.round((100 - onTimePerformancePct) * 6.5 + (i === count - 1 ? currentAvgDelaySec * 0.3 : 0))
    );
    const serviceReliabilityPct =
      Math.round(Math.max(60, Math.min(99.9, onTimePerformancePct + 1.8)) * 10) / 10;

    points.push({
      label,
      networkLoadPct,
      avgWaitTimeMin,
      onTimePerformancePct,
      passengerVolume,
      avgDelaySec,
      serviceReliabilityPct,
    });
  }

  return points;
}

export function buildIncidentAnalyticsSummary(
  disruptions: DisruptionEvent[],
  infrastructureAssets: InfrastructureAssetRecord[],
  trains: Train[],
  timeframe: TimeframeFilter
): IncidentAnalyticsSummary {
  const multiplier = timeframe === 'live' ? 1 : timeframe === '1h' ? 1.5 : timeframe === '24h' ? 4 : 18;
  const activeDis = disruptions.filter((d) => d.active);
  const flaggedCritical = infrastructureAssets.filter((a) => a.riskCategory === 'critical').length;
  const flaggedHigh = infrastructureAssets.filter((a) => a.riskCategory === 'high').length;
  const flaggedElevated = infrastructureAssets.filter((a) => a.riskCategory === 'elevated').length;

  const sev3Count =
    activeDis.filter((d) => d.severity === 3).length +
    Math.max(0, Math.round((flaggedCritical * 0.4) * (multiplier > 1 ? multiplier * 0.45 : 0)));
  const sev2Count =
    activeDis.filter((d) => d.severity === 2).length +
    Math.round((Math.max(1, flaggedHigh * 0.5)) * (multiplier > 1 ? multiplier * 0.5 : 0.4));
  const sev1Count =
    activeDis.filter((d) => d.severity === 1).length +
    Math.round((Math.max(1, flaggedElevated * 0.4)) * (multiplier > 1 ? multiplier * 0.65 : 0.6));

  const bySeverity = [
    { label: 'Level 3 (Severe)', count: sev3Count, color: '#EF4444' },
    { label: 'Level 2 (Major)', count: sev2Count, color: '#F97316' },
    { label: 'Level 1 (Minor)', count: sev1Count, color: '#FACC15' },
  ];

  const byCategory = [
    {
      label: 'Signalling',
      count: Math.max(
        activeDis.filter((d) => d.failureMode === 'signal_fault' || d.failureMode === 'track_circuit_failure').length,
        Math.round(multiplier * 0.9)
      ),
      avgResolutionMin: 24 + activeDis.length * 2,
    },
    {
      label: 'Power Supply',
      count: Math.max(
        activeDis.filter((d) => d.failureMode === 'traction_power_drop').length,
        Math.round(multiplier * 0.45)
      ),
      avgResolutionMin: 31,
    },
    {
      label: 'Crowd Surge',
      count: Math.max(
        activeDis.filter((d) => d.failureMode === 'crowd_surge').length,
        Math.round(multiplier * 1.1)
      ),
      avgResolutionMin: 16,
    },
    {
      label: 'Rolling Stock',
      count: Math.max(
        activeDis.filter((d) => d.failureMode === 'rolling_stock_stall').length,
        Math.round(multiplier * 0.55)
      ),
      avgResolutionMin: 28,
    },
    {
      label: 'Platform Gates',
      count: Math.max(
        activeDis.filter((d) => d.failureMode === 'platform_closure').length,
        Math.round(multiplier * 0.65)
      ),
      avgResolutionMin: 19,
    },
  ];

  const totalIncidents = bySeverity.reduce((s, item) => s + item.count, 0);
  const weightedResSum = byCategory.reduce((s, c) => s + c.count * c.avgResolutionMin, 0);
  const totalCatCount = byCategory.reduce((s, c) => s + c.count, 0);
  const avgResolutionMin = Math.round(weightedResSum / Math.max(1, totalCatCount));
  const activeTrainCount = trains.filter((t) => t.status !== 'out_of_service').length;
  const inactiveTrainCount = trains.length - activeTrainCount;

  return {
    bySeverity,
    byCategory,
    totalIncidents,
    avgResolutionMin,
    activeTrainCount,
    inactiveTrainCount,
  };
}
