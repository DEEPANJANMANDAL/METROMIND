export type NavigationModule =
  | 'overview'
  | 'twin'
  | 'predictive'
  | 'passengers'
  | 'disruptions'
  | 'optimization'
  | 'analytics'
  | 'reports';

export type AssetStatus = 'nominal' | 'elevated' | 'high' | 'critical' | 'unavailable';

export type DemandPeriod = 'morning_peak' | 'afternoon' | 'evening_peak' | 'off_peak';

export type FailureMode =
  | 'signal_fault'
  | 'traction_power_drop'
  | 'track_circuit_failure'
  | 'platform_closure'
  | 'rolling_stock_stall'
  | 'crowd_surge';

export interface MetroLine {
  id: string;
  code: string;
  name: string;
  color: string;
  stationIds: string[];
  isLoop: boolean;
  headwayMin: number;
  baseHeadwayMin: number;
  baseSpeedKmh: number;
  fleetActive: number;
  fleetSpare: number;
  shortTurnEnabled: boolean;
  shortTurnRange?: [number, number];
  skipStopStationIds: string[];
}

export interface InfrastructureTelemetry {
  trackWearPct: number;
  signalHealthPct: number;
  powerStabilityPct: number;
  escalatorHealthPct: number;
  drainageRiskPct: number;
  temperatureC: number;
  vibrationMmS: number;
  daysSinceMaintenance: number;
}

export interface Station {
  id: string;
  code: string;
  name: string;
  zone: string;
  lineIds: string[];
  isInterchange: boolean;
  x: number;
  y: number;
  platformCapacity: number;
  concourseCapacity: number;
  currentWaitingPassengers: number;
  baseDemandRatePerMin: number;
  alightingRatio: number;
  transferRatio?: number;
  boardingRatePerMin: number;
  dwellTimeSec: number;
  meteringActive: boolean;
  shuttleReliefActive: boolean;
  infrastructure: InfrastructureTelemetry;
  status: AssetStatus;
  cumulativeDelayedPassengers: number;
  lastEntryRatePerMin?: number;
  lastExitRatePerMin?: number;
  lastTransferRatePerMin?: number;
}

export interface RailwayConnection {
  id: string;
  code: string;
  fromStationId: string;
  toStationId: string;
  lineId: string;
  distanceKm: number;
  baseTravelTimeMin: number;
  maxSpeedKmh: number;
  activeSpeedLimitKmh: number;
  trackConditionPct: number;
  signalBlockHealthPct: number;
  powerStabilityPct: number;
  vibrationMmS: number;
  daysSinceMaintenance: number;
  bidirectional: boolean;
  operationalState?: 'active' | 'inactive';
  loadFactorPct: number;
  status: AssetStatus;
}

export interface Train {
  id: string;
  code: string;
  lineId: string;
  routeStationIds: string[];
  currentSegmentIndex: number;
  progressAlongSegment: number;
  direction: 1 | -1;
  speedKmh: number;
  capacity: number;
  passengerLoad: number;
  delaySec: number;
  status: 'running' | 'dwelling' | 'held' | 'delayed';
  dwellRemainingSec: number;
}

export interface OriginDestinationFlow {
  id: string;
  fromStationId: string;
  toStationId: string;
  corridorName: string;
  baseHourlyVolume: number;
  primaryLineId: string;
  transferStationId?: string;
}

export interface DisruptionEvent {
  id: string;
  title: string;
  targetType: 'station' | 'connection';
  targetId: string;
  targetName: string;
  failureMode: FailureMode;
  severity: 1 | 2 | 3;
  startTick: number;
  durationMin: number;
  remainingMin: number;
  speedPenaltyPct: number;
  capacityPenaltyPct: number;
  active: boolean;
}

export interface FailurePrediction {
  assetId: string;
  assetCode: string;
  assetName: string;
  assetType: 'station' | 'connection';
  lineId: string;
  failureProbabilityPct: number;
  riskTier: AssetStatus;
  estimatedRulHours: number;
  primaryDriver: string;
  contributingFactors: {
    factor: string;
    contributionPct: number;
    reading: string;
  }[];
  recommendedAction: string;
}

export interface CascadingStationImpact {
  stationId: string;
  stationCode: string;
  stationName: string;
  lineIds: string[];
  hopDistance: number;
  addedDelayMin: number;
  projectedLoadPct: number;
  queueOverflowPax: number;
  cascadeMechanism: string;
}

export interface CascadingTimelinePoint {
  minuteOffset: number;
  label: string;
  networkDelayMin: number;
  affectedPax: number;
  avgLoadPct: number;
}

export interface DisruptionCascadeResult {
  disruptionId: string;
  targetName: string;
  failureMode: FailureMode;
  severity: 1 | 2 | 3;
  durationMin: number;
  affectedStationsCount: number;
  peakNetworkLoadPct: number;
  totalPassengerHoursLost: number;
  maxStationDelayMin: number;
  stationImpacts: CascadingStationImpact[];
  timeline: CascadingTimelinePoint[];
}

export interface OptimizationStrategy {
  id: string;
  title: string;
  category: 'headway_compression' | 'short_turn' | 'skip_stop' | 'shuttle_metering';
  targetLineId: string;
  targetStationIds: string[];
  estimatedWaitReductionPct: number;
  estimatedCrowdingReductionPct: number;
  estimatedThroughputGainPct: number;
  implementationCostScore: number;
  feasibilityLabel: 'Immediate' | '5-Min Dispatch' | '10-Min Staging';
  rationale: string;
  applied: boolean;
}

export interface SimulationHistoryPoint {
  tick: number;
  timeLabel: string;
  avgWaitTimeMin: number;
  networkLoadPct: number;
  onTimePerformancePct: number;
  totalWaitingPax: number;
  totalOnboardPax: number;
  throughputPerHour: number;
}

export interface AlertNotification {
  id: string;
  timestampLabel: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'predictive' | 'congestion' | 'disruption' | 'optimization';
  title: string;
  detail: string;
  targetId?: string;
  read: boolean;
}

export interface SimulationMetrics {
  simTimeMin: number;
  timeLabel: string;
  tickCount: number;
  activeTrains: number;
  delayedTrains: number;
  avgWaitTimeMin: number;
  baselineWaitTimeMin: number;
  networkLoadPct: number;
  stationOccupancyPct: number;
  trainUtilizationPct: number;
  networkAvailabilityPct: number;
  onTimePerformancePct: number;
  overcrowdedStationsCount: number;
  highRiskAssetsCount: number;
  totalPassengersWaiting: number;
  totalPassengersOnboard: number;
  totalPassengersTransported: number;
  transferPassengersPerHour: number;
  throughputPerHour: number;
  activeDisruptionsCount: number;
}

export interface SimulationScenario {
  id: string;
  name: string;
  description: string;
  presetKey: string;
  isBuiltIn: boolean;
  demandMultiplier: number;
  demandPeriod?: DemandPeriod;
  transferIntensity?: number;
  seed?: number;
  startHour: number;
  headwayOverrideMin?: number;
  inactiveConnectionIds?: string[];
  seededDisruption?: Omit<DisruptionEvent, 'id' | 'startTick' | 'remainingMin' | 'active'>;
  createdAt: string;
  updatedAt: string;
  lastMetrics?: {
    avgWaitTimeMin: number;
    networkLoadPct: number;
    onTimePerformancePct: number;
    highRiskAssetsCount: number;
  };
  appliedStrategyIds?: string[];
}

export interface OptimizationReport {
  id: string;
  scenarioId: string;
  scenarioName: string;
  title: string;
  createdAt: string;
  baselineWaitMin: number;
  optimizedWaitMin: number;
  baselineLoadPct: number;
  optimizedLoadPct: number;
  crowdingReductionPct: number;
  appliedStrategies: string[];
  aiBriefing?: string;
}

export interface OperatorSettings {
  operatorName: string;
  roleTitle: string;
  controlCenter: string;
  speedUnit: 'km/h' | 'mph';
  timeFormat: '24h' | '12h';
  crowdingThresholdPct: number;
  riskAlertThresholdPct: number;
  autoRecommendStrategies: boolean;
}

export interface AiOperationalBriefing {
  executiveSummary: string;
  rootCauseAssessment: string;
  priorityActions: {
    priority: 'P1' | 'P2' | 'P3';
    action: string;
    expectedImpact: string;
  }[];
  passengerAdvisory: string;
  generatedAt: string;
}
