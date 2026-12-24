import {
  AnomalyCategory,
  AssetDisruptionForecast,
  AssetStatus,
  FailureMode,
  FailurePrediction,
  HistoricalConditionReading,
  InfrastructureAnomaly,
  InfrastructureAssetRecord,
  MaintenanceActionType,
  MaintenanceApprovalStatus,
  MaintenanceLogEntry,
  MaintenanceRecommendation,
  MetroLine,
  ModelValidationMetrics,
  RailwayConnection,
  SimulatedSensorReading,
  Station,
  SubsystemCategory,
  Train,
} from '../types/metro';
import { simulateDisruptionCascade } from './disruptionEngine';

function logistic(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function classifyRiskTier(probPct: number): AssetStatus {
  if (probPct >= 70) return 'critical';
  if (probPct >= 48) return 'high';
  if (probPct >= 26) return 'elevated';
  return 'nominal';
}

export function computeStationFailurePrediction(station: Station): FailurePrediction {
  const infra = station.infrastructure;
  const loadRatio = station.currentWaitingPassengers / Math.max(1, station.platformCapacity);

  const wearFactor = infra.trackWearPct / 100;
  const signalDeficit = (100 - infra.signalHealthPct) / 100;
  const powerDeficit = (100 - infra.powerStabilityPct) / 100;
  const vibrationFactor = Math.max(0, (infra.vibrationMmS - 1.5) / 5.0);
  const thermalFactor = Math.max(0, (infra.temperatureC - 26) / 14);
  const maintenanceFactor = Math.min(1.4, infra.daysSinceMaintenance / 75);
  const crowdStress = Math.max(0, loadRatio - 0.65) * 0.6;
  const interaction = wearFactor * vibrationFactor * 1.35;

  const linearLogit =
    -2.65 +
    1.85 * wearFactor +
    2.15 * signalDeficit +
    1.35 * powerDeficit +
    1.45 * vibrationFactor +
    0.85 * thermalFactor +
    1.15 * maintenanceFactor +
    crowdStress +
    interaction;

  const probPct = Math.round(Math.min(97, Math.max(3, logistic(linearLogit) * 100)) * 10) / 10;
  const riskTier = classifyRiskTier(probPct);

  const rawDrivers = [
    {
      factor: 'Signal & Interlocking Degradation',
      weight: 2.15 * signalDeficit,
      reading: `${infra.signalHealthPct.toFixed(0)}% health`,
      action: 'Recalibrate platform track-circuit relays and interlocking timers',
    },
    {
      factor: 'Track & Switch Rail Wear',
      weight: 1.85 * wearFactor + interaction * 0.5,
      reading: `${infra.trackWearPct.toFixed(0)}% wear`,
      action: 'Schedule ultrasonic rail grinding and turnout alignment inspection',
    },
    {
      factor: 'Structural & Bogie Vibration',
      weight: 1.45 * vibrationFactor + interaction * 0.5,
      reading: `${infra.vibrationMmS.toFixed(1)} mm/s`,
      action: 'Inspect rail fasteners, resilient pads, and ballast bed stiffness',
    },
    {
      factor: 'Maintenance Interval Overdue',
      weight: 1.15 * maintenanceFactor,
      reading: `${infra.daysSinceMaintenance} days elapsed`,
      action: 'Dispatch overnight preventive maintenance crew within 24h',
    },
    {
      factor: 'Traction Power & Thermal Stress',
      weight: 1.35 * powerDeficit + 0.85 * thermalFactor,
      reading: `${infra.powerStabilityPct.toFixed(0)}% stability · ${infra.temperatureC.toFixed(1)}°C`,
      action: 'Balance substation rectifier load and inspect tunnel ventilation',
    },
  ];

  const totalWeight = rawDrivers.reduce((acc, d) => acc + Math.max(0.05, d.weight), 0);
  const sorted = [...rawDrivers].sort((a, b) => b.weight - a.weight);

  const contributingFactors = sorted.slice(0, 3).map((d) => ({
    factor: d.factor,
    contributionPct: Math.round((Math.max(0.05, d.weight) / totalWeight) * 100),
    reading: d.reading,
  }));

  const estimatedRulHours = Math.max(4, Math.round(720 * Math.exp(-0.044 * probPct)));

  return {
    assetId: station.id,
    assetCode: station.code,
    assetName: station.name,
    assetType: 'station',
    lineId: station.lineIds[0],
    failureProbabilityPct: probPct,
    riskTier,
    estimatedRulHours,
    primaryDriver: sorted[0].factor,
    contributingFactors,
    recommendedAction: sorted[0].action,
  };
}

export function computeConnectionFailurePrediction(
  conn: RailwayConnection,
  stationNames: Record<string, string>
): FailurePrediction {
  const trackDeficit = (100 - conn.trackConditionPct) / 100;
  const signalDeficit = (100 - conn.signalBlockHealthPct) / 100;
  const powerDeficit = (100 - conn.powerStabilityPct) / 100;
  const vibrationFactor = Math.max(0, (conn.vibrationMmS - 1.5) / 5.0);
  const maintenanceFactor = Math.min(1.4, conn.daysSinceMaintenance / 75);
  const loadStress = Math.max(0, conn.loadFactorPct / 100 - 0.6) * 0.55;

  const interaction = trackDeficit * vibrationFactor * 1.4;
  const linearLogit =
    -2.55 +
    2.05 * trackDeficit +
    2.25 * signalDeficit +
    1.25 * powerDeficit +
    1.5 * vibrationFactor +
    1.1 * maintenanceFactor +
    loadStress +
    interaction;

  const probPct = Math.round(Math.min(98, Math.max(3, logistic(linearLogit) * 100)) * 10) / 10;
  const riskTier = classifyRiskTier(probPct);

  const rawDrivers = [
    {
      factor: 'Signal Block Circuit Attenuation',
      weight: 2.25 * signalDeficit,
      reading: `${conn.signalBlockHealthPct.toFixed(0)}% block integrity`,
      action: 'Verify axle-counter calibration and wayside ATP transponder link',
    },
    {
      factor: 'Corridor Rail & Geometry Wear',
      weight: 2.05 * trackDeficit + interaction * 0.5,
      reading: `${conn.trackConditionPct.toFixed(0)}% condition`,
      action: 'Enforce temporary speed restriction and schedule tamping run',
    },
    {
      factor: 'Dynamic Track Vibration',
      weight: 1.5 * vibrationFactor + interaction * 0.5,
      reading: `${conn.vibrationMmS.toFixed(1)} mm/s`,
      action: 'Inspect rail joints and corrugation along high-load tangent',
    },
    {
      factor: 'Third-Rail / Catenary Stability',
      weight: 1.25 * powerDeficit,
      reading: `${conn.powerStabilityPct.toFixed(0)}% voltage stability`,
      action: 'Run feeder breaker load check at adjacent traction substation',
    },
  ];

  const totalWeight = rawDrivers.reduce((acc, d) => acc + Math.max(0.05, d.weight), 0);
  const sorted = [...rawDrivers].sort((a, b) => b.weight - a.weight);

  const fromName = stationNames[conn.fromStationId] ?? conn.fromStationId;
  const toName = stationNames[conn.toStationId] ?? conn.toStationId;

  const estimatedRulHours = Math.max(4, Math.round(680 * Math.exp(-0.043 * probPct)));

  return {
    assetId: conn.id,
    assetCode: conn.code,
    assetName: `${fromName} ↔ ${toName}`,
    assetType: 'connection',
    lineId: conn.lineId,
    failureProbabilityPct: probPct,
    riskTier,
    estimatedRulHours,
    primaryDriver: sorted[0].factor,
    contributingFactors: sorted.slice(0, 3).map((d) => ({
      factor: d.factor,
      contributionPct: Math.round((Math.max(0.05, d.weight) / totalWeight) * 100),
      reading: d.reading,
    })),
    recommendedAction: sorted[0].action,
  };
}

export function evaluateAllFailurePredictions(
  stations: Station[],
  connections: RailwayConnection[]
): FailurePrediction[] {
  const stationNames: Record<string, string> = {};
  for (const s of stations) {
    stationNames[s.id] = s.name;
  }

  const stationPreds = stations.map(computeStationFailurePrediction);
  const connPreds = connections.map((c) => computeConnectionFailurePrediction(c, stationNames));

  return [...stationPreds, ...connPreds].sort(
    (a, b) => b.failureProbabilityPct - a.failureProbabilityPct
  );
}

// ============================================================================
// 1. TRAIN / TEST VALIDATION OF SYNTHETIC LOGISTIC FAILURE CLASSIFIER
// ============================================================================

export interface TrainedFailureClassifier {
  weights: number[];
  bias: number;
  metrics: ModelValidationMetrics;
}

interface SyntheticSample {
  features: number[]; // 7 normalized features
  label: 0 | 1;
}

let cachedClassifier: TrainedFailureClassifier | null = null;

export function trainAndEvaluateFailureClassifier(): TrainedFailureClassifier {
  if (cachedClassifier) return cachedClassifier;

  const rng = mulberry32(20260409);
  const datasetSize = 180;
  const trainCount = 120;
  const samples: SyntheticSample[] = [];

  for (let i = 0; i < datasetSize; i++) {
    const tempVariation = rng();
    const vibrationNorm = rng();
    const operatingHoursNorm = rng();
    const historicalFaultsNorm = Math.min(1, Math.floor(rng() * 6) / 5);
    const maintenanceOverdueNorm = rng() * 1.25;
    const deteriorationSlope = rng();
    const abnormalReadingRate = rng() * 0.85;

    const trueLogit =
      -4.85 +
      1.35 * tempVariation +
      1.95 * vibrationNorm +
      0.95 * operatingHoursNorm +
      1.45 * historicalFaultsNorm +
      1.55 * maintenanceOverdueNorm +
      1.75 * deteriorationSlope +
      1.35 * abnormalReadingRate +
      (rng() - 0.5) * 1.35; // realistic label overlap / irreducible sensor noise

    const p = logistic(trueLogit);
    const label: 0 | 1 = p >= 0.5 ? 1 : 0;
    samples.push({
      features: [
        tempVariation,
        vibrationNorm,
        operatingHoursNorm,
        historicalFaultsNorm,
        maintenanceOverdueNorm,
        deteriorationSlope,
        abnormalReadingRate,
      ],
      label,
    });
  }

  // Deterministic Fisher-Yates shuffle before disjoint split
  for (let i = samples.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [samples[i], samples[j]] = [samples[j], samples[i]];
  }

  const trainSet = samples.slice(0, trainCount);
  const testSet = samples.slice(trainCount);

  const weights = new Array(7).fill(0);
  let bias = 0;
  const lr = 0.45;
  const l2 = 0.003;
  const epochs = 420;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array(7).fill(0);
    let gradB = 0;

    for (const sample of trainSet) {
      let z = bias;
      for (let f = 0; f < 7; f++) {
        z += weights[f] * sample.features[f];
      }
      const pred = logistic(z);
      const err = pred - sample.label;
      gradB += err;
      for (let f = 0; f < 7; f++) {
        gradW[f] += err * sample.features[f];
      }
    }

    bias -= (lr * gradB) / trainSet.length;
    for (let f = 0; f < 7; f++) {
      weights[f] -= lr * (gradW[f] / trainSet.length + l2 * weights[f]);
    }
  }

  // Evaluate exclusively on held-out test split
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const sample of testSet) {
    let z = bias;
    for (let f = 0; f < 7; f++) {
      z += weights[f] * sample.features[f];
    }
    const predicted: 0 | 1 = logistic(z) >= 0.5 ? 1 : 0;
    if (predicted === 1 && sample.label === 1) tp++;
    else if (predicted === 1 && sample.label === 0) fp++;
    else if (predicted === 0 && sample.label === 0) tn++;
    else fn++;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  const fnr = fn + tp > 0 ? fn / (fn + tp) : 0;
  const accuracy = (tp + tn) / Math.max(1, testSet.length);

  cachedClassifier = {
    weights,
    bias,
    metrics: {
      modelType: 'L2-Regularized Logistic Classifier + Domain Heuristic Blend',
      datasetSize,
      trainSamplesCount: trainSet.length,
      testSamplesCount: testSet.length,
      positiveThresholdPct: 50,
      truePositives: tp,
      falsePositives: fp,
      trueNegatives: tn,
      falseNegatives: fn,
      precision: Math.round(precision * 1000) / 1000,
      recall: Math.round(recall * 1000) / 1000,
      f1Score: Math.round(f1Score * 1000) / 1000,
      falsePositiveRate: Math.round(fpr * 1000) / 1000,
      falseNegativeRate: Math.round(fnr * 1000) / 1000,
      accuracy: Math.round(accuracy * 1000) / 1000,
      limitationsDisclosure:
        'Benchmark trained on 120 synthetic inspection records and evaluated on 60 held-out synthetic records. Risk percentages are calibrated heuristic decision-support scores for simulated metro operations—not field-verified probabilities of physical asset failure.',
    },
  };

  return cachedClassifier;
}

// ============================================================================
// 2. FIVE-CATEGORY INFRASTRUCTURE MONITORING & ASSET CATALOG
// ============================================================================

export const SUBSYSTEM_CATEGORY_LABELS: Record<SubsystemCategory, string> = {
  track_section: 'Railway Track',
  signalling_system: 'Signalling Systems',
  train_component: 'Train Components',
  electrical_power: 'Electrical & Power',
  station_equipment: 'Station Equipment',
};

type TrajectoryProfile =
  | 'stable'
  | 'gradual_decline'
  | 'sudden_drop'
  | 'oscillatory_pattern'
  | 'missing_sensor'
  | 'delayed_telemetry';

function buildHistorySeries(
  currentCondition: number,
  baseTemp: number,
  baseVib: number,
  basePower: number,
  profile: TrajectoryProfile,
  seed: number
): HistoricalConditionReading[] {
  const rng = mulberry32(seed);
  const points: HistoricalConditionReading[] = [];

  for (let i = 0; i < 12; i++) {
    const label = i === 11 ? 'Now' : `T-${11 - i}h`;
    const t = i / 11;
    let cond = currentCondition;
    let temp: number | null = baseTemp;
    let vib: number | null = baseVib;
    let power: number | null = basePower;
    let latencySec = 4 + Math.round(rng() * 8);

    if (profile === 'gradual_decline') {
      const startCond = Math.min(96, currentCondition + 14);
      cond = startCond - (startCond - currentCondition) * t + (rng() - 0.5) * 1.1;
      temp = baseTemp - 3.6 * (1 - t) + (rng() - 0.5) * 0.4;
      vib = baseVib - 1.2 * (1 - t) + (rng() - 0.5) * 0.15;
    } else if (profile === 'sudden_drop') {
      if (i < 9) {
        cond = Math.min(95, currentCondition + 18 + (rng() - 0.5) * 1.8);
        temp = baseTemp - 5.2 + (rng() - 0.5) * 0.6;
        vib = Math.max(1.5, baseVib - 1.8 + (rng() - 0.5) * 0.2);
      } else {
        const dropFrac = (i - 8) / 3;
        cond = currentCondition + (1 - dropFrac) * 5.5;
        temp = baseTemp - (1 - dropFrac) * 1.2;
        vib = baseVib - (1 - dropFrac) * 0.4;
      }
    } else if (profile === 'oscillatory_pattern') {
      const wave = i % 2 === 0 ? 1 : -1;
      cond = currentCondition + wave * 5.5 + (rng() - 0.5) * 2;
      temp = baseTemp + wave * 3.8;
      vib = Math.max(1.2, baseVib + wave * 1.45);
      power = Math.min(99, Math.max(62, basePower - (wave > 0 ? 7 : -2)));
    } else if (profile === 'missing_sensor') {
      cond = currentCondition + (1 - t) * 4 + (rng() - 0.5) * 1.5;
      temp = i >= 10 ? null : baseTemp + (rng() - 0.5) * 0.9;
      vib = i === 11 ? null : baseVib + (rng() - 0.5) * 0.25;
    } else if (profile === 'delayed_telemetry') {
      cond = currentCondition + (1 - t) * 6 + (rng() - 0.5) * 1.4;
      latencySec = i >= 9 ? 145 + (i - 9) * 35 : 8 + Math.round(rng() * 12);
    } else {
      cond = currentCondition + (rng() - 0.5) * 2.2;
      temp = baseTemp + (rng() - 0.5) * 0.7;
      vib = Math.max(1.1, baseVib + (rng() - 0.5) * 0.2);
    }

    points.push({
      index: i,
      label,
      conditionScore: Math.round(Math.max(18, Math.min(99, cond)) * 10) / 10,
      temperatureC: temp === null ? null : Math.round(temp * 10) / 10,
      vibrationMmS: vib === null ? null : Math.round(vib * 100) / 100,
      powerStabilityPct: power === null ? null : Math.round(power * 10) / 10,
      latencySec,
    });
  }

  return points;
}

function buildMaintenanceLogs(assetCode: string, daysAgo: number, hasOverdue: boolean): MaintenanceLogEntry[] {
  return [
    {
      id: `MNT-${assetCode}-1`,
      dateLabel: `${daysAgo}d ago`,
      workType: hasOverdue ? 'Preventive Inspection' : 'Component Calibration',
      summary: hasOverdue
        ? 'Baseline diagnostic completed; tolerance wear logged for next window.'
        : 'Routine sensor calibration and fastener torque verification passed.',
      outcome: hasOverdue ? 'Monitoring Required' : 'Cleared',
      technicianTeam: 'Sector B Field Crew',
    },
    {
      id: `MNT-${assetCode}-2`,
      dateLabel: `${daysAgo + 42}d ago`,
      workType: 'Corrective Repair',
      summary: 'Replaced worn relay/contact assembly and re-verified telemetry baseline.',
      outcome: hasOverdue ? 'Partial Mitigation' : 'Cleared',
      technicianTeam: 'Night Possession Unit 2',
    },
    {
      id: `MNT-${assetCode}-3`,
      dateLabel: `${daysAgo + 96}d ago`,
      workType: 'Overhaul',
      summary: 'Scheduled mid-cycle subsystem inspection and insulation resistance check.',
      outcome: 'Cleared',
      technicianTeam: 'Depot Systems Engineering',
    },
  ];
}

function scoreWithClassifier(
  classifier: TrainedFailureClassifier,
  features: number[],
  heuristicBaselinePct: number,
  activeDisruptionBoost: number
): number {
  let z = classifier.bias;
  for (let i = 0; i < features.length; i++) {
    z += classifier.weights[i] * features[i];
  }
  const mlProbPct = logistic(z) * 100;
  const blended = 0.52 * mlProbPct + 0.48 * heuristicBaselinePct + activeDisruptionBoost;
  return Math.round(Math.min(96, Math.max(4, blended)) * 10) / 10;
}

export function buildInfrastructureAssetCatalog(
  stations: Station[],
  connections: RailwayConnection[],
  trains: Train[],
  disruptions: { active: boolean; targetId: string; targetType: 'station' | 'connection'; severity: number }[],
  simTimeMin: number
): InfrastructureAssetRecord[] {
  const classifier = trainAndEvaluateFailureClassifier();
  const stationMap = new Map(stations.map((s) => [s.id, s]));
  const connMap = new Map(connections.map((c) => [c.id, c]));
  const runtimeHoursBump = Math.round((simTimeMin / 60) * 10) / 10;

  const activeDisruptionBoostFor = (id: string): number => {
    const hit = disruptions.find((d) => d.active && d.targetId === id);
    return hit ? hit.severity * 12 : 0;
  };

  interface AssetBlueprint {
    assetId: string;
    assetCode: string;
    assetName: string;
    category: SubsystemCategory;
    lineId: string;
    stationId: string;
    connectionId?: string;
    trainId?: string;
    conditionPct: number;
    operatingHours: number;
    historicalFaults: number;
    daysSinceMaintenance: number;
    recommendedIntervalDays: number;
    tempC: number;
    vibrationMmS: number;
    powerPct: number;
    profile: TrajectoryProfile;
    sensors: SimulatedSensorReading[];
    heuristicBasePct: number;
    disruptionBoost: number;
  }

  const cL13 = connMap.get('C-L1-3');
  const cL43 = connMap.get('C-L4-3');
  const cL22 = connMap.get('C-L2-2');
  const cL12 = connMap.get('C-L1-2');
  const stF1 = stationMap.get('ST-F1');
  const stMx = stationMap.get('ST-MX');
  const stD1 = stationMap.get('ST-D1');
  const stH1 = stationMap.get('ST-H1');
  const stU1 = stationMap.get('ST-U1');

  const trL1 = trains.find((t) => t.lineId === 'L1') ?? trains[0];
  const trL2 = trains.find((t) => t.lineId === 'L2') ?? trains[1];
  const trL4 = trains.find((t) => t.lineId === 'L4') ?? trains[2];

  const blueprints: AssetBlueprint[] = [
    // 1. Railway track sections
    {
      assetId: 'ASSET-TRK-L1-3',
      assetCode: 'TRK-M1-03',
      assetName: 'Central Spine Tangent Rail M1-03 (MCT ↔ FIN)',
      category: 'track_section',
      lineId: 'L1',
      stationId: 'ST-F1',
      connectionId: 'C-L1-3',
      conditionPct: cL13?.trackConditionPct ?? 62,
      operatingHours: 14280 + runtimeHoursBump,
      historicalFaults: 4,
      daysSinceMaintenance: cL13?.daysSinceMaintenance ?? 72,
      recommendedIntervalDays: 45,
      tempC: (stF1?.infrastructure.temperatureC ?? 34.8) + 2.4,
      vibrationMmS: cL13?.vibrationMmS ?? 4.8,
      powerPct: cL13?.powerStabilityPct ?? 78,
      profile: 'sudden_drop',
      heuristicBasePct: 72,
      disruptionBoost: activeDisruptionBoostFor('C-L1-3') + activeDisruptionBoostFor('ST-F1'),
      sensors: [
        {
          sensorId: 'SEN-TRK-1A',
          metricName: 'Dynamic Axle Vibration',
          unit: 'mm/s',
          value: cL13?.vibrationMmS ?? 4.8,
          normalRange: '1.2 – 3.5 mm/s',
          status: 'live',
          latencySec: 4,
          lastUpdatedLabel: '4s ago',
          isAbnormal: (cL13?.vibrationMmS ?? 4.8) > 3.8,
        },
        {
          sensorId: 'SEN-TRK-1B',
          metricName: 'Rail Foot Thermal Strain',
          unit: '°C',
          value: Math.round(((stF1?.infrastructure.temperatureC ?? 34.8) + 2.4) * 10) / 10,
          normalRange: '22.0 – 33.0 °C',
          status: 'live',
          latencySec: 6,
          lastUpdatedLabel: '6s ago',
          isAbnormal: true,
        },
        {
          sensorId: 'SEN-TRK-1C',
          metricName: 'Gauge Geometry Integrity',
          unit: '%',
          value: cL13?.trackConditionPct ?? 62,
          normalRange: '80 – 100 %',
          status: 'live',
          latencySec: 9,
          lastUpdatedLabel: '9s ago',
          isAbnormal: (cL13?.trackConditionPct ?? 62) < 75,
        },
      ],
    },
    {
      assetId: 'ASSET-TRK-L4-3',
      assetCode: 'TRK-M4-03',
      assetName: 'Stadium Junction Turnout M4-03 (STD ↔ FIN)',
      category: 'track_section',
      lineId: 'L4',
      stationId: 'ST-D1',
      connectionId: 'C-L4-3',
      conditionPct: cL43?.trackConditionPct ?? 73,
      operatingHours: 11840 + runtimeHoursBump,
      historicalFaults: 2,
      daysSinceMaintenance: cL43?.daysSinceMaintenance ?? 52,
      recommendedIntervalDays: 45,
      tempC: stD1?.infrastructure.temperatureC ?? 31.8,
      vibrationMmS: cL43?.vibrationMmS ?? 3.9,
      powerPct: cL43?.powerStabilityPct ?? 83,
      profile: 'gradual_decline',
      heuristicBasePct: 54,
      disruptionBoost: activeDisruptionBoostFor('C-L4-3'),
      sensors: [
        {
          sensorId: 'SEN-TRK-2A',
          metricName: 'Switch Point Vibration',
          unit: 'mm/s',
          value: cL43?.vibrationMmS ?? 3.9,
          normalRange: '1.2 – 3.5 mm/s',
          status: 'live',
          latencySec: 7,
          lastUpdatedLabel: '7s ago',
          isAbnormal: (cL43?.vibrationMmS ?? 3.9) > 3.5,
        },
        {
          sensorId: 'SEN-TRK-2B',
          metricName: 'Frog Wear Index',
          unit: '%',
          value: cL43?.trackConditionPct ?? 73,
          normalRange: '80 – 100 %',
          status: 'live',
          latencySec: 11,
          lastUpdatedLabel: '11s ago',
          isAbnormal: (cL43?.trackConditionPct ?? 73) < 78,
        },
      ],
    },
    {
      assetId: 'ASSET-TRK-L2-2',
      assetCode: 'TRK-M2-02',
      assetName: 'Crossrail Tunnel Slab M2-02 (UNI ↔ MCT)',
      category: 'track_section',
      lineId: 'L2',
      stationId: 'ST-U1',
      connectionId: 'C-L2-2',
      conditionPct: cL22?.trackConditionPct ?? 80,
      operatingHours: 9640 + runtimeHoursBump,
      historicalFaults: 1,
      daysSinceMaintenance: cL22?.daysSinceMaintenance ?? 38,
      recommendedIntervalDays: 60,
      tempC: stU1?.infrastructure.temperatureC ?? 30.2,
      vibrationMmS: cL22?.vibrationMmS ?? 3.1,
      powerPct: cL22?.powerStabilityPct ?? 89,
      profile: 'stable',
      heuristicBasePct: 31,
      disruptionBoost: activeDisruptionBoostFor('C-L2-2'),
      sensors: [
        {
          sensorId: 'SEN-TRK-3A',
          metricName: 'Slab Vibration RMS',
          unit: 'mm/s',
          value: cL22?.vibrationMmS ?? 3.1,
          normalRange: '1.2 – 3.5 mm/s',
          status: 'live',
          latencySec: 5,
          lastUpdatedLabel: '5s ago',
          isAbnormal: false,
        },
        {
          sensorId: 'SEN-TRK-3B',
          metricName: 'Rail Condition',
          unit: '%',
          value: cL22?.trackConditionPct ?? 80,
          normalRange: '78 – 100 %',
          status: 'live',
          latencySec: 5,
          lastUpdatedLabel: '5s ago',
          isAbnormal: false,
        },
      ],
    },

    // 2. Signalling systems
    {
      assetId: 'ASSET-SIG-F1',
      assetCode: 'SIG-FIN-01',
      assetName: 'Financial Plaza Axle-Counter & Interlocking',
      category: 'signalling_system',
      lineId: 'L1',
      stationId: 'ST-F1',
      connectionId: 'C-L1-3',
      conditionPct: stF1?.infrastructure.signalHealthPct ?? 66,
      operatingHours: 16420 + runtimeHoursBump,
      historicalFaults: 5,
      daysSinceMaintenance: stF1?.infrastructure.daysSinceMaintenance ?? 74,
      recommendedIntervalDays: 30,
      tempC: (stF1?.infrastructure.temperatureC ?? 34.8) + 1.5,
      vibrationMmS: stF1?.infrastructure.vibrationMmS ?? 4.9,
      powerPct: stF1?.infrastructure.powerStabilityPct ?? 79,
      profile: 'delayed_telemetry',
      heuristicBasePct: 76,
      disruptionBoost: activeDisruptionBoostFor('ST-F1') + activeDisruptionBoostFor('C-L1-3'),
      sensors: [
        {
          sensorId: 'SEN-SIG-1A',
          metricName: 'Wayside Relay Carrier Margin',
          unit: '%',
          value: stF1?.infrastructure.signalHealthPct ?? 66,
          normalRange: '85 – 100 %',
          status: 'delayed',
          latencySec: 185,
          lastUpdatedLabel: '3m 05s delayed',
          isAbnormal: true,
        },
        {
          sensorId: 'SEN-SIG-1B',
          metricName: 'Track Circuit Occupancy SNR',
          unit: 'dB',
          value: 11.4,
          normalRange: '18.0 – 32.0 dB',
          status: 'live',
          latencySec: 8,
          lastUpdatedLabel: '8s ago',
          isAbnormal: true,
        },
      ],
    },
    {
      assetId: 'ASSET-SIG-MX',
      assetCode: 'SIG-MCT-02',
      assetName: 'Metro Central CBTC Zone Controller',
      category: 'signalling_system',
      lineId: 'L1',
      stationId: 'ST-MX',
      conditionPct: stMx?.infrastructure.signalHealthPct ?? 73,
      operatingHours: 13110 + runtimeHoursBump,
      historicalFaults: 3,
      daysSinceMaintenance: stMx?.infrastructure.daysSinceMaintenance ?? 63,
      recommendedIntervalDays: 45,
      tempC: stMx?.infrastructure.temperatureC ?? 33.4,
      vibrationMmS: stMx?.infrastructure.vibrationMmS ?? 4.4,
      powerPct: stMx?.infrastructure.powerStabilityPct ?? 82,
      profile: 'sudden_drop',
      heuristicBasePct: 61,
      disruptionBoost: activeDisruptionBoostFor('ST-MX'),
      sensors: [
        {
          sensorId: 'SEN-SIG-2A',
          metricName: 'ATP Transponder Link Health',
          unit: '%',
          value: stMx?.infrastructure.signalHealthPct ?? 73,
          normalRange: '85 – 100 %',
          status: 'live',
          latencySec: 6,
          lastUpdatedLabel: '6s ago',
          isAbnormal: true,
        },
        {
          sensorId: 'SEN-SIG-2B',
          metricName: 'Interlocking Switch Latency',
          unit: 'ms',
          value: 142,
          normalRange: '20 – 85 ms',
          status: 'live',
          latencySec: 6,
          lastUpdatedLabel: '6s ago',
          isAbnormal: true,
        },
      ],
    },
    {
      assetId: 'ASSET-SIG-L12',
      assetCode: 'SIG-M1-02',
      assetName: 'Civic–Central Track Block Relay M1-02',
      category: 'signalling_system',
      lineId: 'L1',
      stationId: 'ST-C1',
      connectionId: 'C-L1-2',
      conditionPct: cL12?.signalBlockHealthPct ?? 82,
      operatingHours: 8920 + runtimeHoursBump,
      historicalFaults: 1,
      daysSinceMaintenance: cL12?.daysSinceMaintenance ?? 44,
      recommendedIntervalDays: 60,
      tempC: 29.8,
      vibrationMmS: cL12?.vibrationMmS ?? 3.1,
      powerPct: cL12?.powerStabilityPct ?? 89,
      profile: 'stable',
      heuristicBasePct: 28,
      disruptionBoost: activeDisruptionBoostFor('C-L1-2'),
      sensors: [
        {
          sensorId: 'SEN-SIG-3A',
          metricName: 'Block Occupancy Integrity',
          unit: '%',
          value: cL12?.signalBlockHealthPct ?? 82,
          normalRange: '80 – 100 %',
          status: 'live',
          latencySec: 5,
          lastUpdatedLabel: '5s ago',
          isAbnormal: false,
        },
      ],
    },

    // 3. Train components
    {
      assetId: `ASSET-TRN-${trL1?.id ?? 'T1'}`,
      assetCode: `TRN-${trL1?.code ?? 'M1-01'}`,
      assetName: `Consist ${trL1?.code ?? 'M1-01'} Bogie & Traction Inverter`,
      category: 'train_component',
      lineId: trL1?.lineId ?? 'L1',
      stationId: 'ST-F1',
      trainId: trL1?.id,
      conditionPct: Math.max(52, 81 - Math.round((trL1?.delaySec ?? 0) / 12)),
      operatingHours: 7850 + runtimeHoursBump,
      historicalFaults: 3,
      daysSinceMaintenance: 58,
      recommendedIntervalDays: 35,
      tempC: 41.2,
      vibrationMmS: 4.5,
      powerPct: 83,
      profile: 'oscillatory_pattern',
      heuristicBasePct: 58 + Math.min(18, Math.round((trL1?.delaySec ?? 0) / 15)),
      disruptionBoost: trL1?.status === 'delayed' || trL1?.status === 'held' ? 10 : 0,
      sensors: [
        {
          sensorId: 'SEN-TRN-1A',
          metricName: 'Traction Motor Bearing Temp',
          unit: '°C',
          value: 41.2,
          normalRange: '24.0 – 36.5 °C',
          status: 'live',
          latencySec: 5,
          lastUpdatedLabel: '5s ago',
          isAbnormal: true,
        },
        {
          sensorId: 'SEN-TRN-1B',
          metricName: 'Bogie Axle Vibration',
          unit: 'mm/s',
          value: 4.5,
          normalRange: '1.0 – 3.2 mm/s',
          status: 'live',
          latencySec: 5,
          lastUpdatedLabel: '5s ago',
          isAbnormal: true,
        },
      ],
    },
    {
      assetId: `ASSET-TRN-${trL4?.id ?? 'T4'}`,
      assetCode: `TRN-${trL4?.code ?? 'M4-01'}`,
      assetName: `Consist ${trL4?.code ?? 'M4-01'} Pneumatic Door & Brake Pack`,
      category: 'train_component',
      lineId: trL4?.lineId ?? 'L4',
      stationId: 'ST-D1',
      trainId: trL4?.id,
      conditionPct: 74,
      operatingHours: 6410 + runtimeHoursBump,
      historicalFaults: 2,
      daysSinceMaintenance: 47,
      recommendedIntervalDays: 40,
      tempC: 33.1,
      vibrationMmS: 3.4,
      powerPct: 86,
      profile: 'delayed_telemetry',
      heuristicBasePct: 45,
      disruptionBoost: trL4?.status === 'delayed' ? 8 : 0,
      sensors: [
        {
          sensorId: 'SEN-TRN-2A',
          metricName: 'Brake Caliper Pressure',
          unit: 'bar',
          value: 5.4,
          normalRange: '5.0 – 6.2 bar',
          status: 'delayed',
          latencySec: 132,
          lastUpdatedLabel: '2m 12s delayed',
          isAbnormal: false,
        },
        {
          sensorId: 'SEN-TRN-2B',
          metricName: 'Door Interlock Cycle Drift',
          unit: 'ms',
          value: 290,
          normalRange: '80 – 210 ms',
          status: 'live',
          latencySec: 8,
          lastUpdatedLabel: '8s ago',
          isAbnormal: true,
        },
      ],
    },
    {
      assetId: `ASSET-TRN-${trL2?.id ?? 'T2'}`,
      assetCode: `TRN-${trL2?.code ?? 'M2-01'}`,
      assetName: `Consist ${trL2?.code ?? 'M2-01'} Auxiliary HVAC & Coupler`,
      category: 'train_component',
      lineId: trL2?.lineId ?? 'L2',
      stationId: 'ST-U1',
      trainId: trL2?.id,
      conditionPct: 89,
      operatingHours: 4920 + runtimeHoursBump,
      historicalFaults: 0,
      daysSinceMaintenance: 21,
      recommendedIntervalDays: 45,
      tempC: 27.5,
      vibrationMmS: 2.1,
      powerPct: 94,
      profile: 'stable',
      heuristicBasePct: 19,
      disruptionBoost: 0,
      sensors: [
        {
          sensorId: 'SEN-TRN-3A',
          metricName: 'Coupler Draft Load',
          unit: 'kN',
          value: 38.4,
          normalRange: '20.0 – 55.0 kN',
          status: 'live',
          latencySec: 4,
          lastUpdatedLabel: '4s ago',
          isAbnormal: false,
        },
      ],
    },

    // 4. Electrical & power systems
    {
      assetId: 'ASSET-PWR-F1',
      assetCode: 'PWR-FIN-750',
      assetName: 'Financial Plaza 750V DC Rectifier Substation B',
      category: 'electrical_power',
      lineId: 'L1',
      stationId: 'ST-F1',
      conditionPct: stF1?.infrastructure.powerStabilityPct ?? 79,
      operatingHours: 21540 + runtimeHoursBump,
      historicalFaults: 3,
      daysSinceMaintenance: stF1?.infrastructure.daysSinceMaintenance ?? 74,
      recommendedIntervalDays: 60,
      tempC: (stF1?.infrastructure.temperatureC ?? 34.8) + 6.1,
      vibrationMmS: 2.9,
      powerPct: stF1?.infrastructure.powerStabilityPct ?? 79,
      profile: 'oscillatory_pattern',
      heuristicBasePct: 64,
      disruptionBoost: activeDisruptionBoostFor('ST-F1'),
      sensors: [
        {
          sensorId: 'SEN-PWR-1A',
          metricName: 'Third-Rail Bus Voltage',
          unit: 'VDC',
          value: 694,
          normalRange: '720 – 780 VDC',
          status: 'live',
          latencySec: 5,
          lastUpdatedLabel: '5s ago',
          isAbnormal: true,
        },
        {
          sensorId: 'SEN-PWR-1B',
          metricName: 'Transformer Winding Temp',
          unit: '°C',
          value: Math.round(((stF1?.infrastructure.temperatureC ?? 34.8) + 6.1) * 10) / 10,
          normalRange: '26.0 – 38.0 °C',
          status: 'live',
          latencySec: 5,
          lastUpdatedLabel: '5s ago',
          isAbnormal: true,
        },
      ],
    },
    {
      assetId: 'ASSET-PWR-D1',
      assetCode: 'PWR-STD-02',
      assetName: 'Stadium Feeder Breaker & Harmonic Filter',
      category: 'electrical_power',
      lineId: 'L4',
      stationId: 'ST-D1',
      conditionPct: stD1?.infrastructure.powerStabilityPct ?? 81,
      operatingHours: 17910 + runtimeHoursBump,
      historicalFaults: 2,
      daysSinceMaintenance: stD1?.infrastructure.daysSinceMaintenance ?? 55,
      recommendedIntervalDays: 60,
      tempC: 35.6,
      vibrationMmS: 2.7,
      powerPct: stD1?.infrastructure.powerStabilityPct ?? 81,
      profile: 'gradual_decline',
      heuristicBasePct: 49,
      disruptionBoost: activeDisruptionBoostFor('ST-D1'),
      sensors: [
        {
          sensorId: 'SEN-PWR-2A',
          metricName: 'Feeder Stability Index',
          unit: '%',
          value: stD1?.infrastructure.powerStabilityPct ?? 81,
          normalRange: '86 – 100 %',
          status: 'live',
          latencySec: 7,
          lastUpdatedLabel: '7s ago',
          isAbnormal: (stD1?.infrastructure.powerStabilityPct ?? 81) < 84,
        },
      ],
    },
    {
      assetId: 'ASSET-PWR-MX',
      assetCode: 'PWR-MCT-01',
      assetName: 'Metro Central Dual-Feed Traction Switchgear',
      category: 'electrical_power',
      lineId: 'L2',
      stationId: 'ST-MX',
      conditionPct: stMx?.infrastructure.powerStabilityPct ?? 82,
      operatingHours: 15280 + runtimeHoursBump,
      historicalFaults: 1,
      daysSinceMaintenance: 34,
      recommendedIntervalDays: 60,
      tempC: 32.8,
      vibrationMmS: 2.3,
      powerPct: stMx?.infrastructure.powerStabilityPct ?? 82,
      profile: 'stable',
      heuristicBasePct: 33,
      disruptionBoost: activeDisruptionBoostFor('ST-MX'),
      sensors: [
        {
          sensorId: 'SEN-PWR-3A',
          metricName: 'Bus Stability',
          unit: '%',
          value: stMx?.infrastructure.powerStabilityPct ?? 82,
          normalRange: '84 – 100 %',
          status: 'live',
          latencySec: 4,
          lastUpdatedLabel: '4s ago',
          isAbnormal: false,
        },
      ],
    },

    // 5. Station equipment
    {
      assetId: 'ASSET-EQP-MX',
      assetCode: 'EQP-MCT-PSD',
      assetName: 'Metro Central Platform Screen Doors & Escalators',
      category: 'station_equipment',
      lineId: 'L1',
      stationId: 'ST-MX',
      conditionPct: stMx?.infrastructure.escalatorHealthPct ?? 74,
      operatingHours: 18440 + runtimeHoursBump,
      historicalFaults: 3,
      daysSinceMaintenance: stMx?.infrastructure.daysSinceMaintenance ?? 63,
      recommendedIntervalDays: 30,
      tempC: stMx?.infrastructure.temperatureC ?? 33.4,
      vibrationMmS: 3.7,
      powerPct: stMx?.infrastructure.powerStabilityPct ?? 82,
      profile: 'gradual_decline',
      heuristicBasePct: 57,
      disruptionBoost: activeDisruptionBoostFor('ST-MX'),
      sensors: [
        {
          sensorId: 'SEN-EQP-1A',
          metricName: 'PSD Actuator Cycle Health',
          unit: '%',
          value: stMx?.infrastructure.escalatorHealthPct ?? 74,
          normalRange: '82 – 100 %',
          status: 'live',
          latencySec: 6,
          lastUpdatedLabel: '6s ago',
          isAbnormal: true,
        },
        {
          sensorId: 'SEN-EQP-1B',
          metricName: 'Escalator Drive Vibration',
          unit: 'mm/s',
          value: 3.7,
          normalRange: '1.0 – 3.0 mm/s',
          status: 'live',
          latencySec: 6,
          lastUpdatedLabel: '6s ago',
          isAbnormal: true,
        },
      ],
    },
    {
      assetId: 'ASSET-EQP-H1',
      assetCode: 'EQP-HBF-SMP',
      assetName: 'Harborfront Tunnel Sump Pumps & Flood Gate',
      category: 'station_equipment',
      lineId: 'L3',
      stationId: 'ST-H1',
      conditionPct: Math.max(40, 100 - (stH1?.infrastructure.drainageRiskPct ?? 52)),
      operatingHours: 12150 + runtimeHoursBump,
      historicalFaults: 2,
      daysSinceMaintenance: stH1?.infrastructure.daysSinceMaintenance ?? 37,
      recommendedIntervalDays: 30,
      tempC: stH1?.infrastructure.temperatureC ?? 28.5,
      vibrationMmS: stH1?.infrastructure.vibrationMmS ?? 2.8,
      powerPct: stH1?.infrastructure.powerStabilityPct ?? 88,
      profile: 'missing_sensor',
      heuristicBasePct: 51,
      disruptionBoost: activeDisruptionBoostFor('ST-H1'),
      sensors: [
        {
          sensorId: 'SEN-EQP-2A',
          metricName: 'Sump Discharge Flow Sensor',
          unit: 'L/min',
          value: null,
          normalRange: '120 – 450 L/min',
          status: 'missing',
          latencySec: 420,
          lastUpdatedLabel: 'Missing packet (7m)',
          isAbnormal: true,
        },
        {
          sensorId: 'SEN-EQP-2B',
          metricName: 'Tunnel Drainage Reserve Margin',
          unit: '%',
          value: Math.max(0, 100 - (stH1?.infrastructure.drainageRiskPct ?? 52)),
          normalRange: '65 – 100 %',
          status: 'live',
          latencySec: 12,
          lastUpdatedLabel: '12s ago',
          isAbnormal: (stH1?.infrastructure.drainageRiskPct ?? 52) >= 50,
        },
      ],
    },
    {
      assetId: 'ASSET-EQP-U1',
      assetCode: 'EQP-UNI-ESC',
      assetName: 'University Concourse Escalator Bank & Ventilation',
      category: 'station_equipment',
      lineId: 'L2',
      stationId: 'ST-U1',
      conditionPct: stU1?.infrastructure.escalatorHealthPct ?? 83,
      operatingHours: 10390 + runtimeHoursBump,
      historicalFaults: 1,
      daysSinceMaintenance: stU1?.infrastructure.daysSinceMaintenance ?? 48,
      recommendedIntervalDays: 45,
      tempC: stU1?.infrastructure.temperatureC ?? 30.2,
      vibrationMmS: stU1?.infrastructure.vibrationMmS ?? 3.4,
      powerPct: stU1?.infrastructure.powerStabilityPct ?? 87,
      profile: 'stable',
      heuristicBasePct: 35,
      disruptionBoost: activeDisruptionBoostFor('ST-U1'),
      sensors: [
        {
          sensorId: 'SEN-EQP-3A',
          metricName: 'Escalator Drive Health',
          unit: '%',
          value: stU1?.infrastructure.escalatorHealthPct ?? 83,
          normalRange: '80 – 100 %',
          status: 'live',
          latencySec: 7,
          lastUpdatedLabel: '7s ago',
          isAbnormal: false,
        },
      ],
    },
  ];

  const records: InfrastructureAssetRecord[] = blueprints.map((bp, idx) => {
    const history = buildHistorySeries(
      bp.conditionPct,
      bp.tempC,
      bp.vibrationMmS,
      bp.powerPct,
      bp.profile,
      9100 + idx * 137
    );

    const abnormalCount = bp.sensors.filter((s) => s.isAbnormal).length;
    const hasMissing = bp.sensors.some((s) => s.status === 'missing');
    const hasDelayed = bp.sensors.some((s) => s.status === 'delayed');

    const slope = (history[history.length - 1].conditionScore - history[0].conditionScore) / 11;
    const features = [
      Math.min(1, Math.max(0, (bp.tempC - 24) / 18)),
      Math.min(1, Math.max(0, (bp.vibrationMmS - 1.4) / 4.5)),
      Math.min(1, bp.operatingHours / 22000),
      Math.min(1, bp.historicalFaults / 5),
      Math.min(1.25, bp.daysSinceMaintenance / Math.max(15, bp.recommendedIntervalDays)),
      Math.min(1, Math.max(0, (-slope + 0.1) / 1.8)),
      Math.min(1, abnormalCount / Math.max(1, bp.sensors.length)),
    ];

    const riskScore = scoreWithClassifier(classifier, features, bp.heuristicBasePct, bp.disruptionBoost);
    const riskCategory = classifyRiskTier(riskScore);

    let uncertaintyMarginPct = 6.2 + (bp.historicalFaults === 0 ? 1.0 : 0);
    if (hasDelayed) uncertaintyMarginPct += 5.4;
    if (hasMissing) uncertaintyMarginPct += 9.8;
    uncertaintyMarginPct = Math.round(Math.min(26, uncertaintyMarginPct) * 10) / 10;

    const confidenceLabel: InfrastructureAssetRecord['confidenceLabel'] =
      uncertaintyMarginPct >= 14
        ? 'Low'
        : uncertaintyMarginPct >= 10
          ? 'Moderate'
          : 'Calibrated Heuristic';

    const inspectionPriority: InfrastructureAssetRecord['inspectionPriority'] =
      riskScore >= 70
        ? 'P1 Urgent'
        : riskScore >= 48
          ? 'P2 High'
          : riskScore >= 28
            ? 'P3 Scheduled'
            : 'P4 Routine';

    const factorRaw = [
      {
        factor: 'Condition Deterioration & Wear',
        weight: Math.max(0.15, (100 - bp.conditionPct) / 35),
        reading: `${bp.conditionPct.toFixed(0)}% condition (${slope >= 0 ? '+' : ''}${slope.toFixed(1)}/h)`,
      },
      {
        factor: 'Vibration & Thermal Stress',
        weight: Math.max(0.1, (bp.vibrationMmS - 1.5) / 3.5 + (bp.tempC - 26) / 18),
        reading: `${bp.vibrationMmS.toFixed(1)} mm/s · ${bp.tempC.toFixed(1)}°C`,
      },
      {
        factor: 'Maintenance Interval & Fault History',
        weight: Math.max(0.1, bp.daysSinceMaintenance / bp.recommendedIntervalDays + bp.historicalFaults * 0.2),
        reading: `${bp.daysSinceMaintenance}d elapsed · ${bp.historicalFaults} prior faults`,
      },
    ];
    const totalF = factorRaw.reduce((a, b) => a + b.weight, 0);

    return {
      assetId: bp.assetId,
      assetCode: bp.assetCode,
      assetName: bp.assetName,
      category: bp.category,
      categoryLabel: SUBSYSTEM_CATEGORY_LABELS[bp.category],
      associatedLineId: bp.lineId,
      associatedStationId: bp.stationId,
      associatedConnectionId: bp.connectionId,
      associatedTrainId: bp.trainId,
      currentConditionPct: Math.round(bp.conditionPct * 10) / 10,
      operatingDurationHours: Math.round(bp.operatingHours * 10) / 10,
      historicalFaultsCount: bp.historicalFaults,
      daysSinceMaintenance: bp.daysSinceMaintenance,
      recommendedIntervalDays: bp.recommendedIntervalDays,
      conditionTrendPerDay: Math.round(slope * 24 * 10) / 10,
      heuristicRiskScorePct: riskScore,
      riskCategory,
      uncertaintyMarginPct,
      confidenceLabel,
      estimatedRulHours: Math.max(4, Math.round(700 * Math.exp(-0.043 * riskScore))),
      inspectionPriority,
      contributingFactors: factorRaw
        .sort((a, b) => b.weight - a.weight)
        .map((f) => ({
          factor: f.factor,
          contributionPct: Math.round((f.weight / totalF) * 100),
          reading: f.reading,
        })),
      sensors: bp.sensors,
      historicalReadings: history,
      maintenanceHistory: buildMaintenanceLogs(
        bp.assetCode,
        bp.daysSinceMaintenance,
        bp.daysSinceMaintenance > bp.recommendedIntervalDays
      ),
      epistemicNote:
        hasMissing || hasDelayed
          ? `Heuristic score (±${uncertaintyMarginPct}% widened due to ${hasMissing ? 'missing sensor packets' : 'delayed telemetry updates'}). Do not treat as a verified field failure probability.`
          : `Heuristic risk estimate (±${uncertaintyMarginPct}% synthetic calibration band). Subject to engineering verification before asset outage.`,
    };
  });

  return records.sort((a, b) => b.heuristicRiskScorePct - a.heuristicRiskScorePct);
}

// ============================================================================
// 3. ANOMALY DETECTION ENGINE (ALL 5 REQUIRED TYPES)
// ============================================================================

export const ANOMALY_TYPE_LABELS: Record<AnomalyCategory, string> = {
  sudden_change: 'Sudden Change',
  gradual_deterioration: 'Gradual Deterioration',
  unusual_pattern: 'Unusual Operating Pattern',
  missing_reading: 'Missing Sensor Reading',
  delayed_update: 'Delayed Sensor Update',
};

export function detectInfrastructureAnomalies(
  assets: InfrastructureAssetRecord[]
): InfrastructureAnomaly[] {
  const anomalies: InfrastructureAnomaly[] = [];

  for (const asset of assets) {
    const h = asset.historicalReadings;
    if (h.length < 4) continue;

    // 1. Missing sensor readings
    const missingSensor = asset.sensors.find((s) => s.status === 'missing' || s.value === null);
    const missingHistPoint = h.find((pt) => pt.temperatureC === null || pt.vibrationMmS === null);
    if (missingSensor || missingHistPoint) {
      anomalies.push({
        id: `ANOM-MIS-${asset.assetCode}`,
        assetId: asset.assetId,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        category: asset.category,
        anomalyType: 'missing_reading',
        anomalyLabel: ANOMALY_TYPE_LABELS.missing_reading,
        severity: 'critical',
        detectedAtLabel: missingSensor?.lastUpdatedLabel ?? missingHistPoint?.label ?? 'Now',
        readingIndex: missingHistPoint?.index ?? h.length - 1,
        abnormalValue: `${missingSensor?.metricName ?? 'Telemetry'}: NULL`,
        baselineExpected: missingSensor?.normalRange ?? 'Continuous 10s sampling',
        explanation: `Sensor stream dropped packets (${missingSensor?.metricName ?? 'auxiliary channel'}). Prediction uncertainty widened by ±${asset.uncertaintyMarginPct}%.`,
        recommendedCheck: 'Verify field RTU power and local fiber bus termination.',
      });
    }

    // 2. Delayed sensor updates (exclude sensors already flagged as missing)
    const delayedSensor = asset.sensors.find(
      (s) => s.status !== 'missing' && (s.status === 'delayed' || s.latencySec >= 90)
    );
    const delayedHist = h.find(
      (pt) => pt.temperatureC !== null && pt.vibrationMmS !== null && pt.latencySec >= 90
    );
    if (delayedSensor || delayedHist) {
      const latency = delayedSensor?.latencySec ?? delayedHist?.latencySec ?? 120;
      anomalies.push({
        id: `ANOM-DEL-${asset.assetCode}`,
        assetId: asset.assetId,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        category: asset.category,
        anomalyType: 'delayed_update',
        anomalyLabel: ANOMALY_TYPE_LABELS.delayed_update,
        severity: latency >= 160 ? 'critical' : 'warning',
        detectedAtLabel: delayedSensor?.lastUpdatedLabel ?? delayedHist?.label ?? 'Now',
        readingIndex: delayedHist?.index ?? h.length - 1,
        abnormalValue: `${latency}s telemetry lag`,
        baselineExpected: '< 15s polling interval',
        explanation: `SCADA telemetry from ${asset.assetCode} arrived ${latency}s behind simulation clock, creating stale state blind-spots during peak dispatch.`,
        recommendedCheck: 'Switch wayside concentrator to redundant polling channel.',
      });
    }

    // 3. Sudden changes (step drop >= 7.5 pts or vibration surge >= 1.2 mm/s)
    let worstDrop = 0;
    let dropIdx = -1;
    let worstVibJump = 0;
    for (let i = 1; i < h.length; i++) {
      const condDrop = h[i - 1].conditionScore - h[i].conditionScore;
      const vPrev = h[i - 1].vibrationMmS;
      const vCurr = h[i].vibrationMmS;
      const vibJump = vPrev !== null && vCurr !== null ? vCurr - vPrev : 0;
      if (condDrop > worstDrop || vibJump > worstVibJump) {
        if (condDrop >= 7.5 || vibJump >= 1.2) {
          worstDrop = Math.max(worstDrop, condDrop);
          worstVibJump = Math.max(worstVibJump, vibJump);
          dropIdx = i;
        }
      }
    }
    if (dropIdx >= 0) {
      anomalies.push({
        id: `ANOM-SUD-${asset.assetCode}`,
        assetId: asset.assetId,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        category: asset.category,
        anomalyType: 'sudden_change',
        anomalyLabel: ANOMALY_TYPE_LABELS.sudden_change,
        severity: worstDrop >= 11 || worstVibJump >= 1.5 ? 'critical' : 'warning',
        detectedAtLabel: h[dropIdx].label,
        readingIndex: dropIdx,
        abnormalValue: `-${worstDrop.toFixed(1)} pts health · +${worstVibJump.toFixed(2)} mm/s vib`,
        baselineExpected: '≤ 2.5 pts hourly step variance',
        explanation: `Abrupt degradation spike between ${h[dropIdx - 1].label} and ${h[dropIdx].label}, consistent with sudden mechanical impact or relay fault.`,
        recommendedCheck: 'Inspect physical assembly for cracked fasteners or intermittent short.',
      });
    }

    // 4. Gradual deterioration (consistent downward slope without abrupt single-step cliff)
    const netDrop = h[0].conditionScore - h[h.length - 1].conditionScore;
    let monotonicDeclines = 0;
    for (let i = 1; i < h.length; i++) {
      if (h[i].conditionScore < h[i - 1].conditionScore) monotonicDeclines++;
    }
    if (dropIdx < 0 && netDrop >= 7.5 && monotonicDeclines >= 7) {
      anomalies.push({
        id: `ANOM-GRD-${asset.assetCode}`,
        assetId: asset.assetId,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        category: asset.category,
        anomalyType: 'gradual_deterioration',
        anomalyLabel: ANOMALY_TYPE_LABELS.gradual_deterioration,
        severity: asset.currentConditionPct < 75 ? 'critical' : 'warning',
        detectedAtLabel: '12h trend window',
        readingIndex: h.length - 1,
        abnormalValue: `${h[0].conditionScore.toFixed(1)}% → ${h[h.length - 1].conditionScore.toFixed(1)}% (-${netDrop.toFixed(1)} pts)`,
        baselineExpected: '< 3.0 pts drift per 12h cycle',
        explanation: `Sustained downward drift across ${monotonicDeclines} of 11 intervals (${asset.daysSinceMaintenance} days since last maintenance).`,
        recommendedCheck: 'Move preventive overhaul ahead of standard maintenance cycle.',
      });
    }

    // 5. Unusual operating pattern (oscillatory load / cyclic thermal & vibration reversals)
    let reversals = 0;
    let maxSwing = 0;
    for (let i = 2; i < h.length; i++) {
      const d1 = h[i - 1].conditionScore - h[i - 2].conditionScore;
      const d2 = h[i].conditionScore - h[i - 1].conditionScore;
      if ((d1 > 3 && d2 < -3) || (d1 < -3 && d2 > 3)) {
        reversals++;
      }
      maxSwing = Math.max(maxSwing, Math.abs(d2));
    }
    if (reversals >= 4 && maxSwing >= 7) {
      anomalies.push({
        id: `ANOM-PAT-${asset.assetCode}`,
        assetId: asset.assetId,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        category: asset.category,
        anomalyType: 'unusual_pattern',
        anomalyLabel: ANOMALY_TYPE_LABELS.unusual_pattern,
        severity: asset.heuristicRiskScorePct >= 60 ? 'critical' : 'warning',
        detectedAtLabel: 'Recent 6h oscillations',
        readingIndex: h.length - 2,
        abnormalValue: `${reversals} polarity reversals (max Δ${maxSwing.toFixed(1)} pts)`,
        baselineExpected: 'Smooth diurnal load response',
        explanation: `Repeated cyclic swings in load, temperature, and vibration suggest intermittent harmonic resonance or hunting oscillation under heavy headway.`,
        recommendedCheck: 'Inspect rectifier harmonic suppression and bogie damper damping.',
      });
    }
  }

  return anomalies.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
    return a.assetCode.localeCompare(b.assetCode);
  });
}

// ============================================================================
// 4. DISRUPTION FORECASTING CONNECTED TO LIVE SIMULATION
// ============================================================================

function mapCategoryToFailureMode(category: SubsystemCategory): FailureMode {
  switch (category) {
    case 'track_section':
      return 'track_circuit_failure';
    case 'signalling_system':
      return 'signal_fault';
    case 'train_component':
      return 'rolling_stock_stall';
    case 'electrical_power':
      return 'traction_power_drop';
    case 'station_equipment':
      return 'platform_closure';
  }
}

export function computeAssetDisruptionForecasts(
  assets: InfrastructureAssetRecord[],
  stations: Station[],
  connections: RailwayConnection[],
  trains: Train[],
  lines: MetroLine[]
): AssetDisruptionForecast[] {
  const stationMap = new Map(stations.map((s) => [s.id, s]));
  const connMap = new Map(connections.map((c) => [c.id, c]));

  const flagged = assets
    .filter((a) => a.heuristicRiskScorePct >= 42)
    .slice(0, 6);

  return flagged.map((asset) => {
    const targetType: 'station' | 'connection' = asset.associatedConnectionId ? 'connection' : 'station';
    const targetId = asset.associatedConnectionId ?? asset.associatedStationId;
    const station = stationMap.get(asset.associatedStationId);
    const conn = asset.associatedConnectionId ? connMap.get(asset.associatedConnectionId) : undefined;
    const targetName = conn
      ? `${stationMap.get(conn.fromStationId)?.name ?? conn.fromStationId} ↔ ${stationMap.get(conn.toStationId)?.name ?? conn.toStationId}`
      : station?.name ?? asset.associatedStationId;

    const failureMode = mapCategoryToFailureMode(asset.category);
    const severity: 1 | 2 | 3 =
      asset.heuristicRiskScorePct >= 70 ? 3 : asset.heuristicRiskScorePct >= 52 ? 2 : 1;

    const cascade = simulateDisruptionCascade(
      {
        targetType,
        targetId,
        failureMode,
        severity,
        durationMin: severity === 3 ? 50 : severity === 2 ? 35 : 20,
      },
      stations,
      connections,
      lines
    );

    const affectedTrains = trains.filter((tr) => {
      if (asset.associatedTrainId && tr.id === asset.associatedTrainId) return true;
      if (tr.lineId === asset.associatedLineId) return true;
      return tr.routeStationIds.includes(asset.associatedStationId);
    });

    const onboardPax = affectedTrains.reduce((sum, t) => sum + t.passengerLoad, 0);
    const impactedWaitingPax = cascade.stationImpacts.reduce(
      (sum, imp) => sum + (stationMap.get(imp.stationId)?.currentWaitingPassengers ?? 0),
      0
    );

    const operationalConsequence =
      asset.category === 'signalling_system'
        ? `Signal block speed restriction and interlocking hold along ${targetName}, delaying headways by +${cascade.maxStationDelayMin.toFixed(1)} min.`
        : asset.category === 'track_section'
          ? `Mandatory caution speed order on ${targetName}; single-track turnback risk if rail wear intensifies.`
          : asset.category === 'electrical_power'
            ? `Traction voltage sag restricts acceleration along ${targetName}, reducing peak line throughput.`
            : asset.category === 'train_component'
              ? `Potential consist dwell extension or mid-corridor stall blocking following ${asset.associatedLineId} trains.`
              : `Concourse/platform bottleneck at ${station?.name ?? targetName} causing boarding gate metering.`;

    return {
      assetId: asset.assetId,
      assetCode: asset.assetCode,
      assetName: asset.assetName,
      category: asset.category,
      riskScorePct: asset.heuristicRiskScorePct,
      riskCategory: asset.riskCategory,
      targetType,
      targetId,
      targetName,
      suggestedFailureMode: failureMode,
      suggestedSeverity: severity,
      operationalConsequence,
      affectedTrainCodes: affectedTrains.slice(0, 6).map((t) => t.code),
      estimatedAffectedPassengers: Math.round(onboardPax * 0.45 + impactedWaitingPax),
      downstreamStationCount: Math.max(0, cascade.affectedStationsCount - 1),
      projectedMaxDelayMin: cascade.maxStationDelayMin,
      downstreamStationNames: cascade.stationImpacts.slice(1, 5).map((s) => s.stationName),
    };
  });
}

// ============================================================================
// 5. PREDICTIVE MAINTENANCE RECOMMENDATIONS (HUMAN-IN-THE-LOOP APPROVAL)
// ============================================================================

export function generateMaintenanceRecommendations(
  assets: InfrastructureAssetRecord[],
  anomalies: InfrastructureAnomaly[],
  forecasts: AssetDisruptionForecast[],
  approvalMap: Record<string, MaintenanceApprovalStatus>
): MaintenanceRecommendation[] {
  const forecastMap = new Map(forecasts.map((f) => [f.assetId, f]));
  const recommendations: MaintenanceRecommendation[] = [];

  for (const asset of assets) {
    const assetAnomalies = anomalies.filter((a) => a.assetId === asset.assetId);
    const forecast = forecastMap.get(asset.assetId);
    const hasSensorIssue = assetAnomalies.some(
      (a) => a.anomalyType === 'missing_reading' || a.anomalyType === 'delayed_update'
    );

    if (asset.heuristicRiskScorePct < 34 && assetAnomalies.length === 0) continue;

    let actionType: MaintenanceActionType = 'Schedule an inspection';
    if (asset.heuristicRiskScorePct >= 70) {
      actionType = 'Prioritise maintenance';
    } else if (hasSensorIssue) {
      actionType = 'Review abnormal sensor readings';
    } else if (forecast && forecast.downstreamStationCount >= 3 && asset.heuristicRiskScorePct >= 55) {
      actionType = 'Prepare an alternative service plan';
    } else if (asset.heuristicRiskScorePct >= 46) {
      actionType = 'Schedule an inspection';
    } else {
      actionType = 'Increase monitoring';
    }

    const priority: MaintenanceRecommendation['priority'] =
      asset.heuristicRiskScorePct >= 66
        ? 'P1 Urgent'
        : asset.heuristicRiskScorePct >= 46
          ? 'P2 High'
          : 'P3 Scheduled';

    const recId = `REC-${asset.assetCode}`;
    const topDriver = asset.contributingFactors[0]?.factor ?? 'Subsystem degradation';
    const anomalySummary =
      assetAnomalies.length > 0
        ? ` Triggered by ${assetAnomalies.map((a) => a.anomalyLabel.toLowerCase()).join(' & ')}.`
        : '';

    recommendations.push({
      id: recId,
      assetId: asset.assetId,
      assetCode: asset.assetCode,
      assetName: asset.assetName,
      category: asset.category,
      actionType,
      priority,
      riskScorePct: asset.heuristicRiskScorePct,
      uncertaintyMarginPct: asset.uncertaintyMarginPct,
      explanation: `${topDriver} (${asset.contributingFactors[0]?.reading ?? ''}).${anomalySummary} Requires human operator sign-off prior to dispatch.`,
      expectedOperationalBenefit: forecast
        ? `Protects ${forecast.affectedTrainCodes.length} active trains & ~${forecast.estimatedAffectedPassengers.toLocaleString()} passengers from +${forecast.projectedMaxDelayMin.toFixed(1)}m cascade delay.`
        : `Prevents unscheduled failure escalation on ${asset.associatedLineId} corridor.`,
      approvalStatus: approvalMap[recId] ?? 'pending',
      requiresHumanApproval: true,
    });
  }

  return recommendations.slice(0, 8);
}
