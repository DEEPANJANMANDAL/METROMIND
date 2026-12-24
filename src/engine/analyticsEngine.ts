import {
  MetroLine,
  OriginDestinationFlow,
  SimulationMetrics,
  Station,
  Train,
} from '../types/metro';
import { getTimeOfDayDemandFactor } from './simulationEngine';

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
