import {
  AssetStatus,
  FailurePrediction,
  RailwayConnection,
  Station,
} from '../types/metro';

function logistic(z: number): number {
  return 1 / (1 + Math.exp(-z));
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

  // Normalized hazard contributions (0..1+)
  const wearFactor = infra.trackWearPct / 100;
  const signalDeficit = (100 - infra.signalHealthPct) / 100;
  const powerDeficit = (100 - infra.powerStabilityPct) / 100;
  const vibrationFactor = Math.max(0, (infra.vibrationMmS - 1.5) / 5.0);
  const thermalFactor = Math.max(0, (infra.temperatureC - 26) / 14);
  const maintenanceFactor = Math.min(1.4, infra.daysSinceMaintenance / 75);
  const crowdStress = Math.max(0, loadRatio - 0.65) * 0.6;

  // Non-linear interaction: high wear + high vibration accelerates rail/switch fatigue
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

  // Remaining Useful Life (hours) shrinks exponentially as failure probability rises
  const estimatedRulHours = Math.max(
    4,
    Math.round(720 * Math.exp(-0.044 * probPct))
  );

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

  const estimatedRulHours = Math.max(
    4,
    Math.round(680 * Math.exp(-0.043 * probPct))
  );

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
