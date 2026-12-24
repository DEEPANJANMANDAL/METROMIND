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
import { planShortestMetroRoute } from './journeyPlannerEngine';
import {
  buildIncidentAnalyticsSummary,
  buildTimeframeSeries,
  computeLinePerformanceBreakdown,
} from './analyticsEngine';
import { simulateDisruptionCascade, simulateMultiDisruptionCascade } from './disruptionEngine';
import {
  WHAT_IF_PRESETS,
  buildBaselineVsOptimizedProjection,
  computeOptimizationStrategies,
  formatComparisonReportCsv,
  formatComparisonReportMarkdown,
  runBaselineVsAdaptiveComparison,
} from './optimizationEngine';
import {
  SimulationState,
  advanceSimulationByInterval,
  applyStrategyEffectsToState,
  classifyStationCrowdingTier,
  computeStationPassengerFlowMetrics,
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

test('station passenger flow metrics classify all 4 crowding tiers and compute density, wait, and throughput', () => {
  assert.equal(classifyStationCrowdingTier(30), 'Normal');
  assert.equal(classifyStationCrowdingTier(62), 'Elevated');
  assert.equal(classifyStationCrowdingTier(80), 'High Congestion');
  assert.equal(classifyStationCrowdingTier(95), 'Critical Overcrowding');

  const trains = createInitialTrains(INITIAL_LINES);
  const flowMetrics = computeStationPassengerFlowMetrics(INITIAL_STATIONS, INITIAL_LINES, trains);
  assert.equal(flowMetrics.length, INITIAL_STATIONS.length);
  for (const fm of flowMetrics) {
    assert.ok(fm.densityPaxPer100Sqm >= 0);
    assert.ok(fm.estimatedWaitMin > 0);
    assert.ok(fm.throughputPaxPerHour >= 0);
    assert.ok(['Normal', 'Elevated', 'High Congestion', 'Critical Overcrowding'].includes(fm.crowdingTier));
  }
});

test('multi-disruption simultaneous cascade compounds impact and outputs propagation edges & recovery estimate', () => {
  const trains = createInitialTrains(INITIAL_LINES);
  const single = simulateMultiDisruptionCascade(
    [
      {
        targetType: 'connection',
        targetId: 'C-L1-3',
        failureMode: 'traction_power_drop',
        severity: 3,
        durationMin: 35,
      },
    ],
    INITIAL_STATIONS,
    INITIAL_CONNECTIONS,
    INITIAL_LINES,
    trains
  );

  const compound = simulateMultiDisruptionCascade(
    [
      {
        targetType: 'connection',
        targetId: 'C-L1-3',
        failureMode: 'traction_power_drop',
        severity: 3,
        durationMin: 35,
      },
      {
        targetType: 'station',
        targetId: 'ST-MX',
        failureMode: 'crowd_surge',
        severity: 2,
        durationMin: 30,
      },
      {
        targetType: 'connection',
        targetId: 'C-L2-2',
        failureMode: 'signal_fault',
        severity: 2,
        durationMin: 25,
      },
    ],
    INITIAL_STATIONS,
    INITIAL_CONNECTIONS,
    INITIAL_LINES,
    trains
  );

  assert.equal(compound.incidentCount, 3);
  assert.ok((compound.affectedEdges?.length ?? 0) >= 3);
  assert.ok(compound.totalPassengerHoursLost > single.totalPassengerHoursLost);
  assert.ok((compound.estimatedRecoveryMin ?? 0) > (single.estimatedRecoveryMin ?? 0));
  assert.ok((compound.trainAvailabilityPenaltyPct ?? 0) > 0);
  assert.ok((compound.transferSpilloverPct ?? 0) > 0);
});

test('constrained multi-objective optimizer and reproducible Baseline vs Adaptive simulation outperform fixed plan under stress', () => {
  const initialTrains = createInitialTrains(INITIAL_LINES);
  const baseState: SimulationState = {
    simTimeMin: 8 * 60 + 15,
    tickCount: 0,
    demandMultiplier: 1.35,
    demandPeriod: 'morning_peak',
    transferIntensity: 1.15,
    seed: 202604,
    totalPassengersTransported: 0,
    lines: INITIAL_LINES.map((l) => ({ ...l })),
    stations: INITIAL_STATIONS.map((s) => ({ ...s, infrastructure: { ...s.infrastructure } })),
    connections: INITIAL_CONNECTIONS.map((c) => ({ ...c, operationalState: 'active' })),
    trains: initialTrains,
    disruptions: [],
    appliedStrategyIds: [],
  };

  // Verify strategy explanations and fleetSpare constraint enforcement
  const zeroSpareLines = baseState.lines.map((l) => ({ ...l, fleetSpare: 0 }));
  const zeroSpareStrats = computeOptimizationStrategies(
    zeroSpareLines,
    baseState.stations,
    baseState.trains,
    [],
    [],
    []
  );
  const hdwStrats = zeroSpareStrats.filter((s) => s.category === 'headway_compression');
  assert.ok(hdwStrats.every((s) => s.feasible === false));
  assert.ok(zeroSpareStrats.every((s) => Boolean(s.explanation?.whatChanges && s.explanation?.tradeOffs)));

  // Verify all 6 What-If archetypes run cleanly and deterministic seed yields identical comparison outputs
  assert.equal(WHAT_IF_PRESETS.length, 6);
  const multiPreset = WHAT_IF_PRESETS.find((p) => p.archetype === 'multi_disruption')!;
  const runA = runBaselineVsAdaptiveComparison(baseState, multiPreset);
  const runB = runBaselineVsAdaptiveComparison(baseState, multiPreset);

  assert.deepEqual(runA.baseline, runB.baseline);
  assert.deepEqual(runA.adaptive, runB.adaptive);
  assert.deepEqual(runA.improvements, runB.improvements);
  assert.ok(runA.feasibleCandidateCount >= 2);
  assert.ok(runA.selectedStrategies.length >= 2);

  // Adaptive plan must demonstrably improve avg wait time & avg crowding compared to Fixed Baseline
  assert.ok(
    runA.adaptive.avgWaitTimeMin < runA.baseline.avgWaitTimeMin,
    `Expected adaptive wait (${runA.adaptive.avgWaitTimeMin}) < baseline (${runA.baseline.avgWaitTimeMin})`
  );
  assert.ok(
    runA.adaptive.avgStationCrowdingPct < runA.baseline.avgStationCrowdingPct,
    `Expected adaptive crowding (${runA.adaptive.avgStationCrowdingPct}) < baseline (${runA.baseline.avgStationCrowdingPct})`
  );
  assert.ok(runA.improvements.waitTimeChangePct > 0);
  assert.ok(runA.improvements.avgCrowdingChangePct > 0);

  // Verify downloadable report builders contain full disclosures
  const mdReport = formatComparisonReportMarkdown(runA);
  const csvReport = formatComparisonReportCsv(runA);
  assert.ok(mdReport.includes('Fixed Baseline') && mdReport.includes('Simulation Limitations Disclosure'));
  assert.ok(csvReport.includes('Avg Wait Time (min)') && csvReport.includes('Station Code'));
});

test('zero demand and extreme high demand edge cases preserve numeric and capacity invariants', () => {
  const zeroState: SimulationState = {
    simTimeMin: 2 * 60,
    tickCount: 0,
    demandMultiplier: 0,
    demandPeriod: 'off_peak',
    transferIntensity: 0.5,
    seed: 101,
    totalPassengersTransported: 0,
    lines: INITIAL_LINES.map((l) => ({ ...l })),
    stations: INITIAL_STATIONS.map((s) => ({
      ...s,
      currentWaitingPassengers: 0,
      infrastructure: { ...s.infrastructure },
    })),
    connections: INITIAL_CONNECTIONS.map((c) => ({ ...c, operationalState: 'active' })),
    trains: createInitialTrains(INITIAL_LINES).map((t) => ({ ...t, passengerLoad: 0 })),
    disruptions: [],
    appliedStrategyIds: [],
  };

  const afterZero = advanceSimulationByInterval(zeroState, 10, 0.5);
  assert.equal(afterZero.metrics.totalPassengersWaiting, 0);
  assert.equal(afterZero.metrics.totalPassengersOnboard, 0);
  assert.ok(Number.isFinite(afterZero.metrics.avgWaitTimeMin));
  assert.ok(Number.isFinite(afterZero.metrics.networkLoadPct));
  assert.ok(Number.isFinite(afterZero.metrics.onTimePerformancePct));

  const extremeState: SimulationState = {
    ...zeroState,
    demandMultiplier: 2.5,
    demandPeriod: 'morning_peak',
    transferIntensity: 1.6,
    stations: INITIAL_STATIONS.map((s) => ({
      ...s,
      currentWaitingPassengers: Math.round(s.concourseCapacity * 0.95),
      infrastructure: { ...s.infrastructure },
    })),
    trains: createInitialTrains(INITIAL_LINES),
  };

  const afterExtreme = advanceSimulationByInterval(extremeState, 20, 0.5);
  for (const st of afterExtreme.nextState.stations) {
    assert.ok(st.currentWaitingPassengers >= 0);
    assert.ok(
      st.currentWaitingPassengers <= Math.round(st.concourseCapacity * 1.15),
      `Station ${st.id} exceeded concourse cap`
    );
    assert.ok(Number.isFinite(st.currentWaitingPassengers));
  }
  for (const tr of afterExtreme.nextState.trains) {
    assert.ok(tr.passengerLoad >= 0 && tr.passengerLoad <= tr.capacity);
    assert.ok(Number.isFinite(tr.speedKmh) && Number.isFinite(tr.delaySec));
  }
  assert.ok(Number.isFinite(afterExtreme.metrics.avgWaitTimeMin));
  assert.ok(Number.isFinite(afterExtreme.metrics.throughputPerHour));
});

test('out-of-service trains do not ghost-hold live trains and line breakdown matches global OTP', () => {
  const baseTrains = createInitialTrains(INITIAL_LINES);
  const lead = baseTrains.find((t) => t.lineId === 'L1' && t.direction === 1)!;
  const follower = baseTrains.find((t) => t.lineId === 'L1' && t.id !== lead.id && t.direction === 1)!;

  const customTrains = baseTrains.map((t) => {
    if (t.id === lead.id) {
      return {
        ...t,
        status: 'out_of_service' as const,
        currentSegmentIndex: 1,
        progressAlongSegment: 0.45,
        speedKmh: 0,
        passengerLoad: 0,
        delaySec: 900,
      };
    }
    if (t.id === follower.id) {
      return {
        ...t,
        status: 'running' as const,
        currentSegmentIndex: 1,
        progressAlongSegment: 0.25, // 0.20 behind the out-of-service lead
        delaySec: 0,
        dwellRemainingSec: 0,
      };
    }
    return t;
  });

  const state: SimulationState = {
    simTimeMin: 9 * 60,
    tickCount: 0,
    demandMultiplier: 1.0,
    demandPeriod: 'morning_peak',
    transferIntensity: 1.0,
    seed: 555,
    totalPassengersTransported: 0,
    lines: INITIAL_LINES.map((l) => ({ ...l })),
    stations: INITIAL_STATIONS.map((s) => ({ ...s, infrastructure: { ...s.infrastructure } })),
    connections: INITIAL_CONNECTIONS.map((c) => ({ ...c, operationalState: 'active' })),
    trains: customTrains,
    disruptions: [],
    appliedStrategyIds: [],
  };

  const stepped = stepSimulation(state, 0.5);
  const nextFollower = stepped.nextState.trains.find((t) => t.id === follower.id)!;
  assert.notEqual(nextFollower.status, 'held', 'Out-of-service train must not ghost-hold live train');
  assert.ok(nextFollower.speedKmh > 25, `Follower speed should be nominal, got ${nextFollower.speedKmh}`);

  // Verify line breakdown OTP matches global OTP weighted across operational trains
  const breakdown = computeLinePerformanceBreakdown(
    stepped.nextState.lines,
    stepped.nextState.stations,
    stepped.nextState.trains
  );
  const opTrains = stepped.nextState.trains.filter((t) => t.status !== 'out_of_service');
  const weightedOnTime =
    breakdown.reduce((sum, line) => {
      const count = opTrains.filter((t) => t.lineId === line.lineId).length;
      return sum + (line.onTimePct / 100) * count;
    }, 0) / opTrains.length;
  const weightedPct = Math.round(weightedOnTime * 1000) / 10;
  assert.ok(
    Math.abs(weightedPct - stepped.metrics.onTimePerformancePct) <= 0.2,
    `Line breakdown weighted OTP (${weightedPct}%) must align with global OTP (${stepped.metrics.onTimePerformancePct}%)`
  );
});

test('invalid disruption target is handled safely and symmetric comparison yields zero delta when no strategies applied', () => {
  const cascade = simulateDisruptionCascade(
    {
      targetType: 'station',
      targetId: 'ST-DOES-NOT-EXIST',
      failureMode: 'signal_fault',
      severity: 2,
      durationMin: 30,
    },
    INITIAL_STATIONS,
    INITIAL_CONNECTIONS,
    INITIAL_LINES
  );
  assert.ok(Number.isFinite(cascade.maxStationDelayMin));
  assert.equal(cascade.stationImpacts.length, 0);
  assert.equal(cascade.affectedStationsCount, 0);

  const baseState: SimulationState = {
    simTimeMin: 8 * 60 + 15,
    tickCount: 0,
    demandMultiplier: 1.35,
    demandPeriod: 'morning_peak',
    transferIntensity: 1.15,
    seed: 202604,
    totalPassengersTransported: 0,
    lines: INITIAL_LINES.map((l) => ({ ...l })),
    stations: INITIAL_STATIONS.map((s) => ({ ...s, infrastructure: { ...s.infrastructure } })),
    connections: INITIAL_CONNECTIONS.map((c) => ({ ...c, operationalState: 'active' })),
    trains: createInitialTrains(INITIAL_LINES),
    disruptions: [],
    appliedStrategyIds: [],
  };

  // Passing an explicit empty strategy list must produce identical Baseline and Adaptive summaries
  const neutralCmp = runBaselineVsAdaptiveComparison(baseState, WHAT_IF_PRESETS[5], []);
  assert.deepEqual(
    {
      avgWaitTimeMin: neutralCmp.adaptive.avgWaitTimeMin,
      maxStationQueuePax: neutralCmp.adaptive.maxStationQueuePax,
      avgStationCrowdingPct: neutralCmp.adaptive.avgStationCrowdingPct,
      throughputPaxPerHour: neutralCmp.adaptive.throughputPaxPerHour,
      serviceRecoveryTimeMin: neutralCmp.adaptive.serviceRecoveryTimeMin,
    },
    {
      avgWaitTimeMin: neutralCmp.baseline.avgWaitTimeMin,
      maxStationQueuePax: neutralCmp.baseline.maxStationQueuePax,
      avgStationCrowdingPct: neutralCmp.baseline.avgStationCrowdingPct,
      throughputPaxPerHour: neutralCmp.baseline.throughputPaxPerHour,
      serviceRecoveryTimeMin: neutralCmp.baseline.serviceRecoveryTimeMin,
    }
  );
  assert.equal(neutralCmp.improvements.waitTimeChangePct, 0);
  assert.equal(neutralCmp.improvements.avgCrowdingChangePct, 0);
  assert.equal(neutralCmp.improvements.recoveryTimeChangePct, 0);

  // Zero-demand What-If scenario cleanly sets queues to zero without NaN
  const zeroWhatIf = runBaselineVsAdaptiveComparison(baseState, {
    ...WHAT_IF_PRESETS[0],
    demandMultiplier: 0,
    surgeStationIds: [],
    disruptions: [],
  });
  assert.equal(zeroWhatIf.baseline.maxStationQueuePax, 0);
  assert.equal(zeroWhatIf.adaptive.maxStationQueuePax, 0);
  assert.ok(Number.isFinite(zeroWhatIf.baseline.avgWaitTimeMin));
  assert.ok(Number.isFinite(zeroWhatIf.adaptive.avgWaitTimeMin));
});

test('timeframe series and incident analytics summaries produce deterministic finite outputs across filters', () => {
  const trains = createInitialTrains(INITIAL_LINES);
  const assets = buildInfrastructureAssetCatalog(
    INITIAL_STATIONS,
    INITIAL_CONNECTIONS,
    trains,
    [],
    8 * 60 + 20
  );
  const liveHistory = [
    {
      timeLabel: '08:15',
      tick: 1,
      avgWaitTimeMin: 3.1,
      baselineWaitTimeMin: 3.5,
      networkLoadPct: 58,
      onTimePerformancePct: 96.4,
      throughputPerHour: 18400,
      totalWaitingPax: 3100,
      totalOnboardPax: 5200,
    },
    {
      timeLabel: '08:16',
      tick: 2,
      avgWaitTimeMin: 3.2,
      baselineWaitTimeMin: 3.6,
      networkLoadPct: 60,
      onTimePerformancePct: 95.8,
      throughputPerHour: 18900,
      totalWaitingPax: 3250,
      totalOnboardPax: 5400,
    },
  ];

  const expectedCounts = { live: 2, '1h': 12, '24h': 24, '7d': 7 } as const;
  for (const tf of ['live', '1h', '24h', '7d'] as const) {
    const series = buildTimeframeSeries(
      liveHistory,
      tf,
      INITIAL_STATIONS,
      INITIAL_LINES,
      1.2,
      [],
      trains
    );
    assert.equal(series.length, expectedCounts[tf]);
    for (const pt of series) {
      assert.ok(Number.isFinite(pt.networkLoadPct) && pt.networkLoadPct >= 0);
      assert.ok(Number.isFinite(pt.avgWaitTimeMin) && pt.avgWaitTimeMin >= 0);
      assert.ok(Number.isFinite(pt.passengerVolume) && pt.passengerVolume >= 0);
      assert.ok(Number.isFinite(pt.onTimePerformancePct) && pt.onTimePerformancePct <= 100);
    }

    const inc = buildIncidentAnalyticsSummary([], assets, trains, tf);
    const severitySum = inc.bySeverity.reduce((sum, s) => sum + s.count, 0);
    assert.equal(inc.totalIncidents, severitySum);
    assert.ok(inc.avgResolutionMin > 0);
    assert.equal(inc.activeTrainCount + inc.inactiveTrainCount, trains.length);
  }
});

test('journey planner calculates direct routes, multi-line interchanges, closed-corridor detours, and invalid inputs', () => {
  // Same station error
  const same = planShortestMetroRoute('ST-W1', 'ST-W1', INITIAL_STATIONS, INITIAL_CONNECTIONS, INITIAL_LINES);
  assert.equal(same.valid, false);
  assert.ok(same.error?.includes('two different stations'));

  // Direct single-line route (ST-W1 and ST-E1 are both on L2)
  const direct = planShortestMetroRoute('ST-W1', 'ST-E1', INITIAL_STATIONS, INITIAL_CONNECTIONS, INITIAL_LINES);
  assert.equal(direct.valid, true);
  assert.ok(direct.stopCount >= 2);
  assert.ok(direct.totalDistanceKm > 0);
  assert.ok(direct.estimatedTravelMin > 0);
  assert.equal(direct.interchanges.length, 0);

  // Multi-line route requiring interchange
  const crossLine = planShortestMetroRoute('ST-W1', 'ST-N1', INITIAL_STATIONS, INITIAL_CONNECTIONS, INITIAL_LINES);
  assert.equal(crossLine.valid, true);
  assert.ok(crossLine.interchanges.length >= 1);
  assert.equal(crossLine.pathStationIds[0], 'ST-W1');
  assert.equal(crossLine.pathStationIds[crossLine.pathStationIds.length - 1], 'ST-N1');

  // Avoid closed corridor if an alternate exists
  const closedC1 = INITIAL_CONNECTIONS.map((c) =>
    c.id === 'C-L1-3' ? { ...c, operationalState: 'inactive' as const } : c
  );
  const detour = planShortestMetroRoute('ST-W1', 'ST-E1', INITIAL_STATIONS, closedC1, INITIAL_LINES);
  if (detour.valid) {
    assert.ok(!detour.pathConnectionIds.includes('C-L1-3'), 'Route must not traverse inactive corridor C-L1-3');
    assert.equal(detour.avoidedClosedSegments, 1);
  } else {
    assert.ok(detour.error?.includes('No open rail route'));
  }

  // Isolate a terminal station by closing all touching connections
  const isolated = INITIAL_CONNECTIONS.map((c) =>
    c.fromStationId === 'ST-W1' || c.toStationId === 'ST-W1'
      ? { ...c, operationalState: 'inactive' as const }
      : c
  );
  const unreachable = planShortestMetroRoute('ST-W1', 'ST-E1', INITIAL_STATIONS, isolated, INITIAL_LINES);
  assert.equal(unreachable.valid, false);
  assert.ok(unreachable.error?.includes('No open rail route'));
});

test('copilot engine answers active disruptions, delayed routes, peak hours, and adaptive metering intents deterministically', () => {
  const trains = createInitialTrains(INITIAL_LINES);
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
    trains,
    disruptions: [],
    appliedStrategyIds: [],
  };
  const simRes = stepSimulation(state, 0.5);
  const assets = buildInfrastructureAssetCatalog(
    simRes.nextState.stations,
    simRes.nextState.connections,
    simRes.nextState.trains,
    [],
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
  const recommendations = generateMaintenanceRecommendations(assets, anomalies, forecasts, {});
  const strategies = computeOptimizationStrategies(
    simRes.nextState.lines,
    simRes.nextState.stations,
    simRes.nextState.trains,
    [],
    simRes.predictions,
    []
  );

  const ctx = {
    metrics: simRes.metrics,
    stations: simRes.nextState.stations,
    connections: simRes.nextState.connections,
    lines: simRes.nextState.lines,
    trains: simRes.nextState.trains,
    disruptions: [],
    assets,
    anomalies,
    forecasts,
    recommendations,
    strategies,
  };

  const disruptionAns = answerCopilotQuestionDeterministically('Are there any active service disruptions?', ctx);
  assert.equal(disruptionAns.intent, 'active_disruptions');
  assert.ok(disruptionAns.headline.includes('No Active'));

  const delayedRouteAns = answerCopilotQuestionDeterministically('Which routes are experiencing delays?', ctx);
  assert.equal(delayedRouteAns.intent, 'delayed_routes');
  assert.equal(delayedRouteAns.facts.length, 4);

  const peakAns = answerCopilotQuestionDeterministically('What are the predicted peak hours?', ctx);
  assert.equal(peakAns.intent, 'predicted_peak_hours');
  assert.ok(peakAns.facts.some((f) => f.label.includes('Morning Peak')));

  const meterAns = answerCopilotQuestionDeterministically('Which station should receive adaptive metering first?', ctx);
  assert.equal(meterAns.intent, 'adaptive_metering_priority');
  assert.ok(meterAns.headline.includes('Metering Priority #1'));

  const activeDisruptionAns = answerCopilotQuestionDeterministically('Are there any active service disruptions?', {
    ...ctx,
    disruptions: [
      {
        id: 'D-TEST',
        title: 'Signal fault on M1-03',
        targetType: 'connection',
        targetId: 'C-L1-3',
        targetName: 'M1-03',
        failureMode: 'signal_fault',
        severity: 2,
        startTick: 1,
        durationMin: 30,
        remainingMin: 30,
        speedPenaltyPct: 45,
        capacityPenaltyPct: 35,
        active: true,
      },
    ],
  });
  assert.equal(activeDisruptionAns.intent, 'active_disruptions');
  assert.ok(activeDisruptionAns.headline.includes('1 Active Disruption'));
});




