import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CONNECTIONS,
  INITIAL_LINES,
  INITIAL_STATIONS,
  createInitialTrains,
} from '../data/metroNetworkSeed';
import {
  computeStationFailurePrediction,
  evaluateAllFailurePredictions,
} from './predictiveEngine';
import { simulateDisruptionCascade } from './disruptionEngine';
import {
  buildBaselineVsOptimizedProjection,
  computeOptimizationStrategies,
} from './optimizationEngine';
import {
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
  const state = {
    simTimeMin: 8 * 60 + 15,
    tickCount: 0,
    demandMultiplier: 1.32,
    lines: INITIAL_LINES,
    stations: INITIAL_STATIONS,
    connections: INITIAL_CONNECTIONS,
    trains: initialTrains,
    disruptions: [],
    appliedStrategyIds: [] as string[],
  };

  const step1 = stepSimulation(state, 0.5);
  assert.equal(step1.metrics.tickCount, 1);
  assert.equal(formatSimClock(step1.nextState.simTimeMin), '08:15:30');
  assert.ok(step1.metrics.avgWaitTimeMin > 0);
  assert.ok(step1.metrics.networkLoadPct > 0);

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
