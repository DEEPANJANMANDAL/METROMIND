import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CONNECTIONS,
  INITIAL_LINES,
  INITIAL_STATIONS,
  createInitialTrains,
} from '../data/metroNetworkSeed';
import {
  buildInfrastructureAssetCatalog,
  computeAssetDisruptionForecasts,
  computeStationFailurePrediction,
  detectInfrastructureAnomalies,
  evaluateAllFailurePredictions,
  generateMaintenanceRecommendations,
  trainAndEvaluateFailureClassifier,
} from './predictiveEngine';
import { answerCopilotQuestionDeterministically } from './copilotEngine';
import { simulateDisruptionCascade } from './disruptionEngine';
import {
  buildBaselineVsOptimizedProjection,
  computeOptimizationStrategies,
} from './optimizationEngine';
import {
  SimulationState,
  advanceSimulationByInterval,
  applyStrategyEffectsToState,
  formatSimClock,
  stepSimulation,
} from './simulationEngine';

test('predictive model ranks degraded assets higher with shorter RUL', () => {
  const healthy = INITIAL_STATIONS.find((s) => s.id === 'ST-W1')!;
  const degraded = INITIAL_STATIONS.find((s) => s.id === 'ST-F1')!;

  const healthyPred = computeStationFailurePrediction(healthy);
  const degradedPred = computeStationFailurePrediction(degraded);

  assert.ok(
    degradedPred.failureProbabilityPct > healthyPred.failureProbabilityPct,
    `Expected degraded (${degradedPred.failureProbabilityPct}) > healthy (${healthyPred.failureProbabilityPct})`
  );
  assert.ok(degradedPred.estimatedRulHours < healthyPred.estimatedRulHours);
  assert.equal(degradedPred.contributingFactors.length, 3);

  const all = evaluateAllFailurePredictions(INITIAL_STATIONS, INITIAL_CONNECTIONS);
  assert.equal(all.length, INITIAL_STATIONS.length + INITIAL_CONNECTIONS.length);
  assert.ok(all[0].failureProbabilityPct >= all[all.length - 1].failureProbabilityPct);
});

test('disruption cascade propagates delays across network hops and scales with severity', () => {
  const sev1 = simulateDisruptionCascade(
    {
      targetType: 'connection',
      targetId: 'C-L1-3',
      failureMode: 'signal_fault',
      severity: 1,
      durationMin: 30,
    },
    INITIAL_STATIONS,
    INITIAL_CONNECTIONS,
    INITIAL_LINES
  );

  const sev3 = simulateDisruptionCascade(
    {
      targetType: 'connection',
      targetId: 'C-L1-3',
      failureMode: 'signal_fault',
      severity: 3,
      durationMin: 60,
    },
    INITIAL_STATIONS,
    INITIAL_CONNECTIONS,
    INITIAL_LINES
  );

  assert.ok(sev1.affectedStationsCount >= 4);
  assert.ok(sev3.maxStationDelayMin > sev1.maxStationDelayMin);
  assert.ok(sev3.totalPassengerHoursLost > sev1.totalPassengerHoursLost);
  assert.equal(sev1.timeline.length, 10);
  assert.equal(sev1.stationImpacts[0].hopDistance, 0);
});

test('simulation step advances clock, updates train positions, and responds to optimization strategies', () => {
  const initialTrains = createInitialTrains(INITIAL_LINES);
  const state: SimulationState = {
    simTimeMin: 8 * 60 + 15,
    tickCount: 0,
    demandMultiplier: 1.32,
    demandPeriod: 'morning_peak',
    transferIntensity: 1.15,
    seed: 202604,
    totalPassengersTransported: 0,
    lines: INITIAL_LINES,
    stations: INITIAL_STATIONS,
    connections: INITIAL_CONNECTIONS,
    trains: initialTrains,
    disruptions: [],
    appliedStrategyIds: [],
  };

  const step1 = stepSimulation(state, 0.5);
  assert.equal(step1.metrics.tickCount, 1);
  assert.equal(formatSimClock(step1.nextState.simTimeMin), '08:15:30');
  assert.ok(step1.metrics.avgWaitTimeMin > 0);
  assert.ok(step1.metrics.networkLoadPct > 0);
  assert.equal(step1.metrics.networkAvailabilityPct, 100);

  const strategies = computeOptimizationStrategies(
    step1.nextState.lines,
    step1.nextState.stations,
    step1.nextState.trains,
    step1.nextState.disruptions,
    step1.predictions,
    []
  );
  assert.ok(strategies.length >= 3);

  const headwayStrat = strategies.find((s) => s.category === 'headway_compression')!;
  const applied = applyStrategyEffectsToState(
    step1.nextState.lines,
    step1.nextState.stations,
    headwayStrat,
    true
  );

  const baseLine = step1.nextState.lines.find((l) => l.id === headwayStrat.targetLineId)!;
  const optLine = applied.lines.find((l) => l.id === headwayStrat.targetLineId)!;
  assert.ok(optLine.headwayMin < baseLine.headwayMin);

  const projection = buildBaselineVsOptimizedProjection(
    step1.metrics.avgWaitTimeMin,
    step1.metrics.networkLoadPct,
    strategies,
    [headwayStrat.id]
  );
  assert.ok(projection[3].optimizedWaitMin < projection[3].baselineWaitMin);
  assert.ok(projection[3].optimizedLoadPct < projection[3].baselineLoadPct);
});

test('simulation enforces strict passenger, capacity, transfer, and deterministic seed invariants across 40 steps', () => {
  const makeState = (seed: number): SimulationState => ({
    simTimeMin: 8 * 60 + 15,
    tickCount: 0,
    demandMultiplier: 1.35,
    demandPeriod: 'morning_peak',
    transferIntensity: 1.2,
    seed,
    totalPassengersTransported: 0,
    lines: INITIAL_LINES.map((l) => ({ ...l })),
    stations: INITIAL_STATIONS.map((s) => ({ ...s, infrastructure: { ...s.infrastructure } })),
    connections: INITIAL_CONNECTIONS.map((c) => ({ ...c, operationalState: 'active' })),
    trains: createInitialTrains(INITIAL_LINES),
    disruptions: [],
    appliedStrategyIds: [],
  });

  // 1. Determinism check + advanceSimulationByInterval equivalence
  const baseA = makeState(777123);
  let seqState = makeState(777123);
  let seqMetrics = stepSimulation(seqState, 0.5).metrics;
  seqState = stepSimulation(seqState, 0.5).nextState;
  for (let i = 1; i < 10; i++) {
    const r = stepSimulation(seqState, 0.5);
    seqState = r.nextState;
    seqMetrics = r.metrics;
  }

  const jumped = advanceSimulationByInterval(baseA, 5, 0.5);
  assert.deepEqual(jumped.metrics, seqMetrics);

  // 2. Multi-step invariants (40 steps = 20 minutes)
  let curr = makeState(424242);
  let prevTransported = 0;

  for (let step = 0; step < 40; step++) {
    const res = stepSimulation(curr, 0.5);
    curr = res.nextState;

    assert.ok(
      res.metrics.totalPassengersTransported >= prevTransported,
      'Total transported passengers must be monotonically non-decreasing'
    );
    prevTransported = res.metrics.totalPassengersTransported;

    for (const st of curr.stations) {
      assert.ok(st.currentWaitingPassengers >= 0, `Negative waiting passengers at ${st.id}`);
      if (!st.isInterchange || st.lineIds.length <= 1) {
        assert.equal(
          st.lastTransferRatePerMin ?? 0,
          0,
          `Non-interchange station ${st.id} must have zero transfers`
        );
      }
    }

    for (const tr of curr.trains) {
      assert.ok(tr.passengerLoad >= 0, `Negative onboard load on ${tr.id}`);
      assert.ok(tr.passengerLoad <= tr.capacity, `Capacity exceeded on ${tr.id}`);
      assert.ok(tr.currentSegmentIndex >= 0 && tr.currentSegmentIndex <= tr.routeStationIds.length - 2);
      assert.ok(tr.progressAlongSegment >= 0 && tr.progressAlongSegment <= 1);
    }
  }

  assert.ok(prevTransported > 0, 'Passengers must be transported over 20 minutes of operation');
});

test('unavailable corridor prevents train entry, lowers availability, and recovers when reopened', () => {
  const closedConnections = INITIAL_CONNECTIONS.map((c) =>
    c.id === 'C-L4-4' ? { ...c, operationalState: 'inactive' as const } : { ...c, operationalState: 'active' as const }
  );

  // Place all L4 trains on segments other than C-L4-4 (segment index 3) initially
  const trains = createInitialTrains(INITIAL_LINES).map((t) =>
    t.lineId === 'L4' && t.currentSegmentIndex === 3
      ? { ...t, currentSegmentIndex: 2, progressAlongSegment: 0.7, direction: 1 as const }
      : t
  );

  const state: SimulationState = {
    simTimeMin: 22 * 60 + 30,
    tickCount: 0,
    demandMultiplier: 0.65,
    demandPeriod: 'off_peak',
    transferIntensity: 0.75,
    seed: 9911,
    totalPassengersTransported: 0,
    lines: INITIAL_LINES,
    stations: INITIAL_STATIONS,
    connections: closedConnections,
    trains,
    disruptions: [],
    appliedStrategyIds: [],
  };

  const advanced = advanceSimulationByInterval(state, 10, 0.5);
  const closedConn = advanced.nextState.connections.find((c) => c.id === 'C-L4-4')!;
  assert.equal(closedConn.status, 'unavailable');
  assert.equal(closedConn.activeSpeedLimitKmh, 0);
  assert.ok(advanced.metrics.networkAvailabilityPct < 100);

  // Ensure no L4 train enters segment index 3 (ST-F1 <-> ST-P1) while closed
  for (const t of advanced.nextState.trains.filter((tr) => tr.lineId === 'L4')) {
    assert.notEqual(t.currentSegmentIndex, 3, `Train ${t.code} entered inactive corridor C-L4-4`);
  }

  // Reopen connection and verify availability recovers to 100%
  const reopenedState: SimulationState = {
    ...advanced.nextState,
    connections: advanced.nextState.connections.map((c) =>
      c.id === 'C-L4-4' ? { ...c, operationalState: 'active' } : c
    ),
  };
  const recovered = stepSimulation(reopenedState, 0.5);
  assert.equal(recovered.metrics.networkAvailabilityPct, 100);
});

test('5-category subsystem catalog, held-out validation metrics, and 5-type anomaly detection', () => {
  const classifier = trainAndEvaluateFailureClassifier();
  const vm = classifier.metrics;
  assert.equal(vm.trainSamplesCount + vm.testSamplesCount, vm.datasetSize);
  assert.equal(
    vm.truePositives + vm.falsePositives + vm.trueNegatives + vm.falseNegatives,
    vm.testSamplesCount
  );
  assert.ok(vm.precision > 0 && vm.precision <= 1);
  assert.ok(vm.recall > 0 && vm.recall <= 1);
  assert.ok(vm.f1Score > 0 && vm.f1Score <= 1);
  assert.ok(vm.falsePositiveRate >= 0 && vm.falsePositiveRate < 1);
  assert.ok(vm.falseNegativeRate >= 0 && vm.falseNegativeRate < 1);
  assert.ok(vm.limitationsDisclosure.toLowerCase().includes('synthetic'));

  const trains = createInitialTrains(INITIAL_LINES);
  const assets = buildInfrastructureAssetCatalog(
    INITIAL_STATIONS,
    INITIAL_CONNECTIONS,
    trains,
    [],
    8 * 60 + 20
  );

  const categories = new Set(assets.map((a) => a.category));
  assert.deepEqual(
    Array.from(categories).sort(),
    [
      'electrical_power',
      'signalling_system',
      'station_equipment',
      'track_section',
      'train_component',
    ]
  );

  for (const a of assets) {
    assert.ok(a.historicalReadings.length === 12);
    assert.ok(a.maintenanceHistory.length >= 2);
    assert.ok(a.operatingDurationHours > 0);
    assert.ok(a.uncertaintyMarginPct >= 5);
  }

  // Missing sensor widens uncertainty compared to healthy live sensor asset
  const missingSensorAsset = assets.find((a) =>
    a.sensors.some((s) => s.status === 'missing')
  )!;
  const healthyAsset = assets[assets.length - 1];
  assert.ok(missingSensorAsset.uncertaintyMarginPct > healthyAsset.uncertaintyMarginPct);

  const anomalies = detectInfrastructureAnomalies(assets);
  const anomalyTypes = new Set(anomalies.map((an) => an.anomalyType));
  assert.deepEqual(
    Array.from(anomalyTypes).sort(),
    [
      'delayed_update',
      'gradual_deterioration',
      'missing_reading',
      'sudden_change',
      'unusual_pattern',
    ]
  );
  for (const anom of anomalies) {
    assert.ok(anom.explanation.length > 15);
    assert.ok(anom.abnormalValue.length > 0);
  }
});

test('disruption forecasting, human maintenance approval workflow, and grounded MetroMind Copilot', () => {
  const initialTrains = createInitialTrains(INITIAL_LINES);
  const state: SimulationState = {
    simTimeMin: 8 * 60 + 20,
    tickCount: 4,
    demandMultiplier: 1.35,
    demandPeriod: 'morning_peak',
    transferIntensity: 1.15,
    seed: 202604,
    totalPassengersTransported: 1200,
    lines: INITIAL_LINES,
    stations: INITIAL_STATIONS,
    connections: INITIAL_CONNECTIONS,
    trains: initialTrains,
    disruptions: [],
    appliedStrategyIds: [],
  };

  const simRes = stepSimulation(state, 0.5);
  const assets = buildInfrastructureAssetCatalog(
    simRes.nextState.stations,
    simRes.nextState.connections,
    simRes.nextState.trains,
    simRes.nextState.disruptions,
    simRes.nextState.simTimeMin
  );
  const anomalies = detectInfrastructureAnomalies(assets);
  const forecasts = computeAssetDisruptionForecasts(
    assets,
    simRes.nextState.stations,
    simRes.nextState.connections,
    simRes.nextState.trains,
    simRes.nextState.lines
  );
  assert.ok(forecasts.length >= 2);
  assert.ok(forecasts[0].affectedTrainCodes.length >= 1);
  assert.ok(forecasts[0].estimatedAffectedPassengers > 0);

  const recsPending = generateMaintenanceRecommendations(assets, anomalies, forecasts, {});
  assert.ok(recsPending.length >= 3);
  assert.ok(recsPending.every((r) => r.approvalStatus === 'pending' && r.requiresHumanApproval));

  const targetRec = recsPending[0];
  const recsApproved = generateMaintenanceRecommendations(assets, anomalies, forecasts, {
    [targetRec.id]: 'approved',
  });
  assert.equal(recsApproved.find((r) => r.id === targetRec.id)?.approvalStatus, 'approved');

  const strategies = computeOptimizationStrategies(
    simRes.nextState.lines,
    simRes.nextState.stations,
    simRes.nextState.trains,
    simRes.nextState.disruptions,
    simRes.predictions,
    []
  );

  const ctx = {
    metrics: simRes.metrics,
    stations: simRes.nextState.stations,
    connections: simRes.nextState.connections,
    lines: simRes.nextState.lines,
    trains: simRes.nextState.trains,
    disruptions: simRes.nextState.disruptions,
    assets,
    anomalies,
    forecasts,
    recommendations: recsPending,
    strategies,
  };

  const congestionAns = answerCopilotQuestionDeterministically(
    'Which station currently has the highest congestion?',
    ctx
  );
  assert.equal(congestionAns.intent, 'highest_congestion');
  assert.ok(congestionAns.facts.length >= 3);

  const st5Ans = answerCopilotQuestionDeterministically(
    'Why is Station 5 experiencing delays?',
    ctx
  );
  assert.equal(st5Ans.intent, 'station_delay_diagnostics');
  assert.ok(st5Ans.headline.includes('Harborfront'));

  const closureAns = answerCopilotQuestionDeterministically(
    'What happens if connection M1-03 becomes unavailable?',
    ctx
  );
  assert.equal(closureAns.intent, 'corridor_closure_impact');
  assert.ok(closureAns.headline.includes('M1-03'));
});

