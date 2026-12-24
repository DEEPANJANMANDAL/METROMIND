export type NavigationModule =
  | 'overview'
  | 'twin'
  | 'predictive'
  | 'passengers'
  | 'disruptions'
  | 'optimization'
  | 'assistant'
  | 'analytics'
  | 'reports'
  | 'demo';

export type TimeframeFilter = 'live' | '1h' | '24h' | '7d';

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
  allocatedFleetDelta?: number;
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
  routeDiversionActive?: boolean;
  infrastructure: InfrastructureTelemetry;
  status: AssetStatus;
  cumulativeDelayedPassengers: number;
  lastEntryRatePerMin?: number;
  lastExitRatePerMin?: number;
  lastTransferRatePerMin?: number;
  lastBoardingRatePerMin?: number;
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
  status: 'running' | 'dwelling' | 'held' | 'delayed' | 'out_of_service';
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

export interface CascadingEdgeImpact {
  connectionId: string;
  fromStationId: string;
  toStationId: string;
  lineId: string;
  hopLevel: number;
  severityScore: number;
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
  incidentCount?: number;
  affectedEdges?: CascadingEdgeImpact[];
  trainAvailabilityPenaltyPct?: number;
  transferSpilloverPct?: number;
  throughputDropPct?: number;
  estimatedRecoveryMin?: number;
  incidentSummaries?: string[];
}

export type CrowdingTier = 'Normal' | 'Elevated' | 'High Congestion' | 'Critical Overcrowding';

export interface StationPassengerFlowMetric {
  stationId: string;
  stationCode: string;
  stationName: string;
  lineIds: string[];
  isInterchange: boolean;
  waitingPassengers: number;
  platformCapacity: number;
  concourseCapacity: number;
  utilizationPct: number;
  densityPaxPer100Sqm: number;
  arrivalRatePerMin: number;
  boardingRatePerMin: number;
  alightingRatePerMin: number;
  transferRatePerMin: number;
  estimatedWaitMin: number;
  throughputPaxPerHour: number;
  avgServingTrainOccupancyPct: number;
  crowdingTier: CrowdingTier;
  status: AssetStatus;
}

export interface OptimizationExplanation {
  whatChanges: string;
  whyItChanges: string;
  affectedStationNames: string[];
  expectedBenefits: string;
  tradeOffs: string;
  operationalConstraints: string;
  uncertaintyMarginPct: number;
}

export type OptimizationCategory =
  | 'headway_compression'
  | 'short_turn'
  | 'skip_stop'
  | 'shuttle_metering'
  | 'fleet_reallocation'
  | 'route_diversion';

export interface OptimizationStrategy {
  id: string;
  title: string;
  category: OptimizationCategory;
  targetLineId: string;
  sourceLineId?: string;
  targetStationIds: string[];
  estimatedWaitReductionPct: number;
  estimatedCrowdingReductionPct: number;
  estimatedThroughputGainPct: number;
  implementationCostScore: number;
  feasibilityLabel: 'Immediate' | '5-Min Dispatch' | '10-Min Staging';
  rationale: string;
  applied: boolean;
  feasible?: boolean;
  objectiveScore?: number;
  requiresHumanApproval?: true;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  explanation?: OptimizationExplanation;
}

export type WhatIfArchetype =
  | 'demand_surge'
  | 'section_failure'
  | 'train_unavailability'
  | 'station_congestion'
  | 'extended_delay'
  | 'multi_disruption';

export interface WhatIfDisruptionSpec {
  targetType: 'station' | 'connection';
  targetId: string;
  failureMode: FailureMode;
  severity: 1 | 2 | 3;
  durationMin: number;
}

export interface WhatIfScenarioConfig {
  id: string;
  label: string;
  description: string;
  archetype: WhatIfArchetype;
  demandMultiplier: number;
  surgeStationIds: string[];
  unavailableTrainCount: number;
  disruptions: WhatIfDisruptionSpec[];
  inactiveConnectionIds: string[];
  durationMin: number;
  seed: number;
}

export interface ComparisonTimelinePoint {
  minuteOffset: number;
  label: string;
  baselineWaitMin: number;
  adaptiveWaitMin: number;
  baselineCrowdingPct: number;
  adaptiveCrowdingPct: number;
  baselineThroughputPaxHr: number;
  adaptiveThroughputPaxHr: number;
  baselineOverloadedCount: number;
  adaptiveOverloadedCount: number;
}

export interface StationComparisonDelta {
  stationId: string;
  stationCode: string;
  stationName: string;
  baselineCrowdingPct: number;
  adaptiveCrowdingPct: number;
  deltaCrowdingPct: number;
  baselineWaitingPax: number;
  adaptiveWaitingPax: number;
}

export interface PlanSimulationSummary {
  mode: 'baseline' | 'adaptive';
  avgWaitTimeMin: number;
  maxStationQueuePax: number;
  avgStationCrowdingPct: number;
  throughputPaxPerHour: number;
  totalTransportedPax: number;
  trainUtilizationPct: number;
  serviceRecoveryTimeMin: number;
  overloadedStationsCount: number;
}

export interface BaselineVsAdaptiveResult {
  scenario: WhatIfScenarioConfig;
  baseline: PlanSimulationSummary;
  adaptive: PlanSimulationSummary;
  improvements: {
    waitTimeChangePct: number;
    maxQueueChangePct: number;
    avgCrowdingChangePct: number;
    throughputChangePct: number;
    trainUtilizationChangePct: number;
    recoveryTimeChangePct: number;
    overloadedStationsDelta: number;
  };
  selectedStrategies: OptimizationStrategy[];
  candidateCountEvaluated: number;
  feasibleCandidateCount: number;
  timeline: ComparisonTimelinePoint[];
  stationDeltas: StationComparisonDelta[];
  multiObjectiveRationale: string;
  constraintsVerified: string[];
  limitationsDisclosure: string;
  generatedAt: string;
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

export type SubsystemCategory =
  | 'track_section'
  | 'signalling_system'
  | 'train_component'
  | 'electrical_power'
  | 'station_equipment';

export type SensorDeliveryStatus = 'live' | 'delayed' | 'missing';

export interface SimulatedSensorReading {
  sensorId: string;
  metricName: string;
  unit: string;
  value: number | null;
  normalRange: string;
  status: SensorDeliveryStatus;
  latencySec: number;
  lastUpdatedLabel: string;
  isAbnormal: boolean;
}

export interface HistoricalConditionReading {
  index: number;
  label: string;
  conditionScore: number;
  temperatureC: number | null;
  vibrationMmS: number | null;
  powerStabilityPct: number | null;
  latencySec: number;
}

export interface MaintenanceLogEntry {
  id: string;
  dateLabel: string;
  workType: 'Preventive Inspection' | 'Corrective Repair' | 'Component Calibration' | 'Overhaul';
  summary: string;
  outcome: 'Cleared' | 'Monitoring Required' | 'Partial Mitigation';
  technicianTeam: string;
}

export interface InfrastructureAssetRecord {
  assetId: string;
  assetCode: string;
  assetName: string;
  category: SubsystemCategory;
  categoryLabel: string;
  associatedLineId: string;
  associatedStationId: string;
  associatedConnectionId?: string;
  associatedTrainId?: string;
  currentConditionPct: number;
  operatingDurationHours: number;
  historicalFaultsCount: number;
  daysSinceMaintenance: number;
  recommendedIntervalDays: number;
  conditionTrendPerDay: number;
  heuristicRiskScorePct: number;
  riskCategory: AssetStatus;
  uncertaintyMarginPct: number;
  confidenceLabel: 'Low' | 'Moderate' | 'Calibrated Heuristic';
  estimatedRulHours: number;
  inspectionPriority: 'P1 Urgent' | 'P2 High' | 'P3 Scheduled' | 'P4 Routine';
  contributingFactors: {
    factor: string;
    contributionPct: number;
    reading: string;
  }[];
  sensors: SimulatedSensorReading[];
  historicalReadings: HistoricalConditionReading[];
  maintenanceHistory: MaintenanceLogEntry[];
  epistemicNote: string;
}

export type AnomalyCategory =
  | 'sudden_change'
  | 'gradual_deterioration'
  | 'unusual_pattern'
  | 'missing_reading'
  | 'delayed_update';

export interface InfrastructureAnomaly {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  category: SubsystemCategory;
  anomalyType: AnomalyCategory;
  anomalyLabel: string;
  severity: 'warning' | 'critical';
  detectedAtLabel: string;
  readingIndex: number;
  abnormalValue: string;
  baselineExpected: string;
  explanation: string;
  recommendedCheck: string;
}

export interface AssetDisruptionForecast {
  assetId: string;
  assetCode: string;
  assetName: string;
  category: SubsystemCategory;
  riskScorePct: number;
  riskCategory: AssetStatus;
  targetType: 'station' | 'connection';
  targetId: string;
  targetName: string;
  suggestedFailureMode: FailureMode;
  suggestedSeverity: 1 | 2 | 3;
  operationalConsequence: string;
  affectedTrainCodes: string[];
  estimatedAffectedPassengers: number;
  downstreamStationCount: number;
  projectedMaxDelayMin: number;
  downstreamStationNames: string[];
}

export type MaintenanceActionType =
  | 'Schedule an inspection'
  | 'Increase monitoring'
  | 'Prioritise maintenance'
  | 'Review abnormal sensor readings'
  | 'Prepare an alternative service plan';

export type MaintenanceApprovalStatus = 'pending' | 'approved' | 'deferred' | 'dispatched';

export interface MaintenanceRecommendation {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  category: SubsystemCategory;
  actionType: MaintenanceActionType;
  priority: 'P1 Urgent' | 'P2 High' | 'P3 Scheduled';
  riskScorePct: number;
  uncertaintyMarginPct: number;
  explanation: string;
  expectedOperationalBenefit: string;
  approvalStatus: MaintenanceApprovalStatus;
  requiresHumanApproval: true;
}

export interface ModelValidationMetrics {
  modelType: string;
  datasetSize: number;
  trainSamplesCount: number;
  testSamplesCount: number;
  positiveThresholdPct: number;
  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1Score: number;
  falsePositiveRate: number;
  falseNegativeRate: number;
  accuracy: number;
  limitationsDisclosure: string;
}

export interface CopilotCalculatedFacts {
  intent:
    | 'active_disruptions'
    | 'delayed_routes'
    | 'predicted_peak_hours'
    | 'adaptive_metering_priority'
    | 'highest_congestion'
    | 'highest_risk'
    | 'station_delay_diagnostics'
    | 'corridor_closure_impact'
    | 'downstream_congestion'
    | 'best_recommendation'
    | 'network_summary';
  headline: string;
  facts: {
    label: string;
    value: string;
    detail?: string;
  }[];
  evidenceSummary: string;
}

export interface CopilotExchange {
  id: string;
  question: string;
  askedAtLabel: string;
  calculated: CopilotCalculatedFacts;
  aiExplanation: string | null;
  aiActionPlan: string[];
  aiStatus: 'loading' | 'ready' | 'unavailable' | 'error';
  aiNotice?: string;
}

