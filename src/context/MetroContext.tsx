import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BUILTIN_SCENARIOS,
  INITIAL_CONNECTIONS,
  INITIAL_LINES,
  INITIAL_OD_FLOWS,
  INITIAL_OPERATOR_SETTINGS,
  INITIAL_STATIONS,
  createInitialTrains,
} from '../data/metroNetworkSeed';
import {
  DisruptionInput,
  getFailureModePenalties,
  simulateDisruptionCascade,
  simulateMultiDisruptionCascade,
} from '../engine/disruptionEngine';
import { answerCopilotQuestionDeterministically } from '../engine/copilotEngine';
import {
  WHAT_IF_PRESETS,
  computeOptimizationStrategies,
  runBaselineVsAdaptiveComparison,
} from '../engine/optimizationEngine';
import {
  buildInfrastructureAssetCatalog,
  computeAssetDisruptionForecasts,
  detectInfrastructureAnomalies,
  evaluateAllFailurePredictions,
  generateMaintenanceRecommendations,
  trainAndEvaluateFailureClassifier,
} from '../engine/predictiveEngine';
import {
  DEMAND_PERIOD_CONFIG,
  SimulationState,
  advanceSimulationByInterval,
  applyStrategyEffectsToState,
  computeStationPassengerFlowMetrics,
  stepSimulation,
} from '../engine/simulationEngine';
import {
  signInOperatorWithGoogle,
  signOutOperator,
  subscribeToAuth,
  testFirestoreConnection,
} from '../services/firebaseClient';
import {
  deleteScenarioFromCloud,
  loadCloudScenarios,
  loadLocalReports,
  loadLocalScenarios,
  loadLocalSettings,
  loadOperatorSettingsFromCloud,
  saveLocalReports,
  saveLocalScenarios,
  saveLocalSettings,
  saveOperatorSettingsToCloud,
  saveOptimizationReportToCloud,
  saveScenarioToCloud,
} from '../services/persistenceService';
import {
  AiOperationalBriefing,
  AlertNotification,
  AssetDisruptionForecast,
  BaselineVsAdaptiveResult,
  CopilotExchange,
  DemandPeriod,
  DisruptionCascadeResult,
  DisruptionEvent,
  FailurePrediction,
  InfrastructureAnomaly,
  InfrastructureAssetRecord,
  MaintenanceApprovalStatus,
  MaintenanceRecommendation,
  MetroLine,
  ModelValidationMetrics,
  NavigationModule,
  OperatorSettings,
  OptimizationReport,
  OptimizationStrategy,
  OriginDestinationFlow,
  RailwayConnection,
  SimulationHistoryPoint,
  SimulationMetrics,
  SimulationScenario,
  Station,
  StationPassengerFlowMetric,
  Train,
  WhatIfScenarioConfig,
} from '../types/metro';

export interface ActivityLogEntry {
  id: string;
  timeLabel: string;
  category: 'simulation' | 'scenario' | 'disruption' | 'optimization' | 'maintenance';
  message: string;
}

interface MetroContextValue {
  activeModule: NavigationModule;
  setActiveModule: (m: NavigationModule) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;

  // Simulation runtime
  isRunning: boolean;
  hasStarted: boolean;
  setIsRunning: (v: boolean) => void;
  simSpeed: 1 | 2 | 5;
  setSimSpeed: (s: 1 | 2 | 5) => void;
  stepOnce: () => void;
  advanceByInterval: (minutes: number) => void;
  resetSimulation: () => void;
  setDemandMultiplier: (val: number) => void;
  demandPeriod: DemandPeriod;
  setDemandPeriod: (period: DemandPeriod) => void;
  transferIntensity: number;
  setTransferIntensity: (val: number) => void;
  scenarioSeed: number;
  setScenarioSeed: (seed: number) => void;

  // Network state
  lines: MetroLine[];
  stations: Station[];
  connections: RailwayConnection[];
  trains: Train[];
  odFlows: OriginDestinationFlow[];
  disruptions: DisruptionEvent[];
  demandMultiplier: number;
  metrics: SimulationMetrics;
  history: SimulationHistoryPoint[];
  predictions: FailurePrediction[];
  strategies: OptimizationStrategy[];
  appliedStrategyIds: string[];
  toggleOptimizationStrategy: (strategyId: string) => void;
  applyTopRecommendations: () => void;
  applyAdaptivePortfolioToLiveSim: (strategyIds: string[]) => void;

  // Passenger flow intelligence & crowding
  stationFlowMetrics: StationPassengerFlowMetric[];

  // Disruption simulation & cascade
  injectDisruption: (input: DisruptionInput) => void;
  resolveDisruption: (id: string) => void;
  toggleConnectionAvailability: (connId: string) => void;
  cascadeResult: DisruptionCascadeResult | null;
  runCascadeAnalysis: (input: DisruptionInput) => DisruptionCascadeResult;
  runMultiCascadeAnalysis: (inputs: DisruptionInput[]) => DisruptionCascadeResult;

  // Reproducible What-If & Fixed vs Adaptive Lab
  whatIfConfig: WhatIfScenarioConfig;
  setWhatIfConfig: (cfg: WhatIfScenarioConfig) => void;
  whatIfResult: BaselineVsAdaptiveResult | null;
  runWhatIfComparison: (cfg?: WhatIfScenarioConfig, customStrategyIds?: string[]) => BaselineVsAdaptiveResult;
  launchWhatIfFromDisruption: (inputs: DisruptionInput[]) => void;

  // Selection for Digital Twin inspector
  selectedAsset: { type: 'station' | 'connection' | 'train'; id: string } | null;
  setSelectedAsset: (asset: { type: 'station' | 'connection' | 'train'; id: string } | null) => void;

  // Scenarios & Reports
  scenarios: SimulationScenario[];
  activeScenarioId: string;
  activeScenario: SimulationScenario;
  selectScenario: (scenarioId: string) => void;
  saveCurrentScenario: (name: string, description: string) => Promise<SimulationScenario>;
  deleteCustomScenario: (scenarioId: string) => Promise<void>;
  reports: OptimizationReport[];
  saveOptimizationReport: (title: string) => Promise<OptimizationReport>;

  // Alerts & Notifications
  alerts: AlertNotification[];
  unreadAlertsCount: number;
  markAllAlertsRead: () => void;
  notificationOpen: boolean;
  setNotificationOpen: (v: boolean) => void;

  // Operator settings & Auth
  settings: OperatorSettings;
  updateSettings: (next: OperatorSettings) => Promise<void>;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (v: boolean) => void;
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  persistenceNotice: string | null;

  // AI Operational Advisor
  aiBriefing: AiOperationalBriefing | null;
  aiLoading: boolean;
  aiError: string | null;
  requestAiBriefing: () => Promise<void>;

  // Predictive Intelligence, Anomalies, Maintenance, Validation & Copilot
  infrastructureAssets: InfrastructureAssetRecord[];
  infrastructureAnomalies: InfrastructureAnomaly[];
  disruptionForecasts: AssetDisruptionForecast[];
  maintenanceRecommendations: MaintenanceRecommendation[];
  modelValidation: ModelValidationMetrics;
  updateMaintenanceApproval: (recId: string, status: MaintenanceApprovalStatus) => void;
  disruptionDraft: DisruptionInput | null;
  openInDisruptionSimulator: (input: DisruptionInput) => void;
  clearDisruptionDraft: () => void;
  copilotExchanges: CopilotExchange[];
  askCopilot: (question: string) => Promise<void>;
  clearCopilotHistory: () => void;
  activityLog: ActivityLogEntry[];
  logActivity: (category: ActivityLogEntry['category'], message: string) => void;
}

const MetroContext = createContext<MetroContextValue | null>(null);

function buildInitialSimulationState(scenario: SimulationScenario): SimulationState {
  const lines = INITIAL_LINES.map((l) => ({
    ...l,
    headwayMin: scenario.headwayOverrideMin ?? l.baseHeadwayMin,
  }));
  const stations = INITIAL_STATIONS.map((s) => ({
    ...s,
    infrastructure: { ...s.infrastructure },
    currentWaitingPassengers: Math.round(s.currentWaitingPassengers * scenario.demandMultiplier),
  }));
  const inactiveSet = new Set(scenario.inactiveConnectionIds ?? []);
  const connections = INITIAL_CONNECTIONS.map((c) => ({
    ...c,
    operationalState: inactiveSet.has(c.id) ? ('inactive' as const) : ('active' as const),
  }));
  const trains = createInitialTrains(lines);

  const disruptions: DisruptionEvent[] = scenario.seededDisruption
    ? [
        {
          id: `DIS-SEED-${scenario.id}`,
          ...scenario.seededDisruption,
          startTick: 0,
          remainingMin: scenario.seededDisruption.durationMin,
          active: true,
        },
      ]
    : [];

  return {
    simTimeMin: Math.round(scenario.startHour * 60),
    tickCount: 0,
    demandMultiplier: scenario.demandMultiplier,
    demandPeriod: scenario.demandPeriod ?? 'morning_peak',
    transferIntensity: scenario.transferIntensity ?? 1.0,
    seed: scenario.seed ?? 202604,
    totalPassengersTransported: 0,
    lines,
    stations,
    connections,
    trains,
    disruptions,
    appliedStrategyIds: [...(scenario.appliedStrategyIds ?? [])],
  };
}

function warmUpSimulation(scenario: SimulationScenario, steps = 8) {
  let state = buildInitialSimulationState(scenario);
  let lastResult = stepSimulation(state, 0.5);
  const history: SimulationHistoryPoint[] = [
    {
      tick: lastResult.metrics.tickCount,
      timeLabel: lastResult.metrics.timeLabel,
      avgWaitTimeMin: lastResult.metrics.avgWaitTimeMin,
      networkLoadPct: lastResult.metrics.networkLoadPct,
      onTimePerformancePct: lastResult.metrics.onTimePerformancePct,
      totalWaitingPax: lastResult.metrics.totalPassengersWaiting,
      totalOnboardPax: lastResult.metrics.totalPassengersOnboard,
      throughputPerHour: lastResult.metrics.throughputPerHour,
    },
  ];
  state = lastResult.nextState;

  for (let i = 1; i < steps; i++) {
    lastResult = stepSimulation(state, 0.5);
    state = lastResult.nextState;
    history.push({
      tick: lastResult.metrics.tickCount,
      timeLabel: lastResult.metrics.timeLabel,
      avgWaitTimeMin: lastResult.metrics.avgWaitTimeMin,
      networkLoadPct: lastResult.metrics.networkLoadPct,
      onTimePerformancePct: lastResult.metrics.onTimePerformancePct,
      totalWaitingPax: lastResult.metrics.totalPassengersWaiting,
      totalOnboardPax: lastResult.metrics.totalPassengersOnboard,
      throughputPerHour: lastResult.metrics.throughputPerHour,
    });
  }

  return { ...lastResult, initialHistory: history };
}

export const MetroProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeModule, setActiveModule] = useState<NavigationModule>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  const [customScenarios, setCustomScenarios] = useState<SimulationScenario[]>(() => loadLocalScenarios());
  const [reports, setReports] = useState<OptimizationReport[]>(() => loadLocalReports());
  const [settings, setSettings] = useState<OperatorSettings>(() => loadLocalSettings());
  const [activeScenarioId, setActiveScenarioId] = useState<string>(BUILTIN_SCENARIOS[0].id);

  const scenarios = useMemo(
    () => [...BUILTIN_SCENARIOS, ...customScenarios],
    [customScenarios]
  );

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeScenarioId) ?? BUILTIN_SCENARIOS[0],
    [scenarios, activeScenarioId]
  );

  // Boot simulation synchronously with 8 warm-up ticks so initial metrics & trajectory curve are populated immediately
  const initialBoot = useMemo(() => warmUpSimulation(BUILTIN_SCENARIOS[0], 8), []);

  const [simState, setSimState] = useState<SimulationState>(initialBoot.nextState);
  const [metrics, setMetrics] = useState<SimulationMetrics>(initialBoot.metrics);
  const [predictions, setPredictions] = useState<FailurePrediction[]>(initialBoot.predictions);
  const [alerts, setAlerts] = useState<AlertNotification[]>(initialBoot.alerts);
  const [history, setHistory] = useState<SimulationHistoryPoint[]>(initialBoot.initialHistory);
  const [readAlertIds, setReadAlertIds] = useState<Set<string>>(() => new Set());
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>(() => [
    {
      id: 'act-boot-2',
      timeLabel: initialBoot.metrics.timeLabel,
      category: 'simulation',
      message: `Completed ${initialBoot.initialHistory.length} deterministic warm-up ticks across 4 lines.`,
    },
    {
      id: 'act-boot-1',
      timeLabel: '08:15:00',
      category: 'scenario',
      message: `Loaded scenario "${BUILTIN_SCENARIOS[0].name}" (${BUILTIN_SCENARIOS[0].demandMultiplier.toFixed(2)}x demand).`,
    },
  ]);

  const [isRunning, setIsRunningState] = useState<boolean>(false);
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 5>(1);
  const [selectedAsset, setSelectedAsset] = useState<{
    type: 'station' | 'connection' | 'train';
    id: string;
  } | null>({ type: 'station', id: 'ST-MX' });

  const setIsRunning = useCallback((v: boolean) => {
    setIsRunningState(v);
    if (v) setHasStarted(true);
  }, []);

  const [cascadeResult, setCascadeResult] = useState<DisruptionCascadeResult | null>(() =>
    simulateDisruptionCascade(
      {
        targetType: 'connection',
        targetId: 'C-L1-3',
        failureMode: 'signal_fault',
        severity: 2,
        durationMin: 45,
      },
      initialBoot.nextState.stations,
      initialBoot.nextState.connections,
      initialBoot.nextState.lines
    )
  );

  // Auth & Cloud Persistence
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [persistenceNotice, setPersistenceNotice] = useState<string | null>(null);

  // AI Advisor State
  const [aiBriefing, setAiBriefing] = useState<AiOperationalBriefing | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Predictive Maintenance Approval Map, Disruption Prefill & Copilot State
  const [maintenanceApprovals, setMaintenanceApprovals] = useState<
    Record<string, MaintenanceApprovalStatus>
  >({});
  const [disruptionDraft, setDisruptionDraft] = useState<DisruptionInput | null>(null);
  const [copilotExchanges, setCopilotExchanges] = useState<CopilotExchange[]>([]);
  const [whatIfConfig, setWhatIfConfig] = useState<WhatIfScenarioConfig>(WHAT_IF_PRESETS[5]);
  const [whatIfResult, setWhatIfResult] = useState<BaselineVsAdaptiveResult | null>(() =>
    runBaselineVsAdaptiveComparison(initialBoot.nextState, WHAT_IF_PRESETS[5])
  );

  const simStateRef = useRef(simState);
  simStateRef.current = simState;

  // Startup Firestore connection check & auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = subscribeToAuth(async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const [cloudScenarios, cloudSettings] = await Promise.all([
            loadCloudScenarios(nextUser.uid),
            loadOperatorSettingsFromCloud(nextUser.uid),
          ]);
          if (cloudScenarios.length > 0) {
            setCustomScenarios((prev) => {
              const cloudIds = new Set(cloudScenarios.map((s) => s.id));
              const localOnly = prev.filter((p) => !cloudIds.has(p.id));
              return [...cloudScenarios, ...localOnly];
            });
          }
          if (cloudSettings) {
            setSettings(cloudSettings);
            saveLocalSettings(cloudSettings);
          }
        } catch (err) {
          console.error('Cloud hydration error:', err);
          setPersistenceNotice('Cloud sync active with local fallback.');
        }
      }
    });
    return unsub;
  }, []);

  const mergeAlerts = useCallback(
    (incoming: AlertNotification[]) => {
      setAlerts(
        incoming.map((a) => ({
          ...a,
          read: readAlertIds.has(a.id),
        }))
      );
    },
    [readAlertIds]
  );

  const logActivity = useCallback(
    (category: ActivityLogEntry['category'], message: string, timeLabelOverride?: string) => {
      const timeLabel = timeLabelOverride ?? metrics.timeLabel;
      const entry: ActivityLogEntry = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timeLabel,
        category,
        message,
      };
      setActivityLog((prev) => [entry, ...prev].slice(0, 14));
    },
    [metrics.timeLabel]
  );

  const stepOnce = useCallback(() => {
    setHasStarted(true);
    const result = stepSimulation(simStateRef.current, 0.5);
    simStateRef.current = result.nextState;
    setSimState(result.nextState);
    setMetrics(result.metrics);
    setPredictions(result.predictions);
    mergeAlerts(result.alerts);
    setHistory((prev) => {
      const next = [
        ...prev,
        {
          tick: result.metrics.tickCount,
          timeLabel: result.metrics.timeLabel,
          avgWaitTimeMin: result.metrics.avgWaitTimeMin,
          networkLoadPct: result.metrics.networkLoadPct,
          onTimePerformancePct: result.metrics.onTimePerformancePct,
          totalWaitingPax: result.metrics.totalPassengersWaiting,
          totalOnboardPax: result.metrics.totalPassengersOnboard,
          throughputPerHour: result.metrics.throughputPerHour,
        },
      ];
      return next.slice(-40);
    });
  }, [mergeAlerts]);

  const advanceByInterval = useCallback(
    (minutes: number) => {
      setHasStarted(true);
      const result = advanceSimulationByInterval(simStateRef.current, minutes, 0.5);
      simStateRef.current = result.nextState;
      setSimState(result.nextState);
      setMetrics(result.metrics);
      setPredictions(result.predictions);
      mergeAlerts(result.alerts);
      setHistory((prev) => [...prev, ...result.historyPoints].slice(-40));
      logActivity(
        'simulation',
        `Advanced simulation by +${minutes < 1 ? `${Math.round(minutes * 60)}s` : `${minutes}m`} to ${result.metrics.timeLabel}.`,
        result.metrics.timeLabel
      );
    },
    [mergeAlerts, logActivity]
  );

  useEffect(() => {
    if (!isRunning) return;
    const intervalMs = simSpeed === 5 ? 320 : simSpeed === 2 ? 750 : 1400;
    const timer = window.setInterval(() => {
      stepOnce();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isRunning, simSpeed, stepOnce]);

  const applyScenarioState = useCallback(
    (scenario: SimulationScenario) => {
      const r1 = warmUpSimulation(scenario, 8);
      simStateRef.current = r1.nextState;
      setSimState(r1.nextState);
      setMetrics(r1.metrics);
      setPredictions(r1.predictions);
      mergeAlerts(r1.alerts);
      setHistory(r1.initialHistory);
      setAiBriefing(null);
      setAiError(null);
      setHasStarted(false);
      return r1.metrics.timeLabel;
    },
    [mergeAlerts]
  );

  const selectScenario = useCallback(
    (scenarioId: string) => {
      const target = scenarios.find((s) => s.id === scenarioId) ?? BUILTIN_SCENARIOS[0];
      setActiveScenarioId(target.id);
      setIsRunningState(false);
      const nextTime = applyScenarioState(target);
      logActivity(
        'scenario',
        `Loaded scenario "${target.name}" (${target.demandMultiplier.toFixed(2)}x demand).`,
        nextTime
      );
    },
    [scenarios, applyScenarioState, logActivity]
  );

  const resetSimulation = useCallback(() => {
    setIsRunningState(false);
    const nextTime = applyScenarioState(activeScenario);
    logActivity('simulation', `Reset simulation to initial "${activeScenario.name}" baseline.`, nextTime);
  }, [activeScenario, applyScenarioState, logActivity]);

  const setDemandMultiplier = useCallback((val: number) => {
    const safeVal = Number.isFinite(val) ? val : 1;
    const clamped = Math.max(0, Math.min(2.5, Math.round(safeVal * 100) / 100));
    const nextState = { ...simStateRef.current, demandMultiplier: clamped };
    simStateRef.current = nextState;
    setSimState(nextState);
  }, []);

  const setDemandPeriod = useCallback((period: DemandPeriod) => {
    const cfg = DEMAND_PERIOD_CONFIG[period];
    const baseState: SimulationState = {
      ...simStateRef.current,
      demandPeriod: period,
      demandMultiplier: cfg.arrivalScale,
      transferIntensity: cfg.transferScale,
      simTimeMin: Math.round(cfg.defaultHour * 60),
    };
    const res = stepSimulation(baseState, 0.25);
    simStateRef.current = res.nextState;
    setSimState(res.nextState);
    setMetrics(res.metrics);
    setPredictions(res.predictions);
    mergeAlerts(res.alerts);
  }, [mergeAlerts]);

  const setTransferIntensity = useCallback((val: number) => {
    const safeVal = Number.isFinite(val) ? val : 1;
    const clamped = Math.max(0.5, Math.min(1.6, Math.round(safeVal * 100) / 100));
    const nextState = { ...simStateRef.current, transferIntensity: clamped };
    simStateRef.current = nextState;
    setSimState(nextState);
  }, []);

  const setScenarioSeed = useCallback((seed: number) => {
    const safeSeed = Math.max(1, Math.floor(Number.isFinite(seed) ? seed : 202604));
    const nextState = { ...simStateRef.current, seed: safeSeed };
    simStateRef.current = nextState;
    setSimState(nextState);
  }, []);

  const strategies = useMemo(
    () =>
      computeOptimizationStrategies(
        simState.lines,
        simState.stations,
        simState.trains,
        simState.disruptions,
        predictions,
        simState.appliedStrategyIds,
        simState.connections
      ),
    [
      simState.lines,
      simState.stations,
      simState.trains,
      simState.disruptions,
      predictions,
      simState.appliedStrategyIds,
      simState.connections,
    ]
  );

  const stationFlowMetrics = useMemo(
    () =>
      computeStationPassengerFlowMetrics(
        simState.stations,
        simState.lines,
        simState.trains
      ),
    [simState.stations, simState.lines, simState.trains]
  );

  const toggleOptimizationStrategy = useCallback(
    (strategyId: string) => {
      const target = strategies.find((s) => s.id === strategyId);
      if (!target) return;

      const currentlyApplied = simStateRef.current.appliedStrategyIds.includes(strategyId);
      const enable = !currentlyApplied;
      const nextApplied = enable
        ? [...simStateRef.current.appliedStrategyIds, strategyId]
        : simStateRef.current.appliedStrategyIds.filter((id) => id !== strategyId);

      const effect = applyStrategyEffectsToState(
        simStateRef.current.lines,
        simStateRef.current.stations,
        target,
        enable
      );

      const updatedBase: SimulationState = {
        ...simStateRef.current,
        lines: effect.lines,
        stations: effect.stations,
        appliedStrategyIds: nextApplied,
      };
      const stepRes = stepSimulation(updatedBase, 0.25);
      simStateRef.current = stepRes.nextState;
      setSimState(stepRes.nextState);
      setMetrics(stepRes.metrics);
      setPredictions(stepRes.predictions);
      mergeAlerts(stepRes.alerts);
      logActivity(
        'optimization',
        `${enable ? 'Applied' : 'Reverted'} strategy "${target.title}".`,
        stepRes.metrics.timeLabel
      );
    },
    [strategies, mergeAlerts, logActivity]
  );

  const applyTopRecommendations = useCallback(() => {
    let workingState = { ...simStateRef.current };
    const nextApplied = new Set(workingState.appliedStrategyIds);
    let addedCount = 0;
    for (const s of strategies.filter((st) => st.feasible !== false).slice(0, 3)) {
      if (!nextApplied.has(s.id)) {
        nextApplied.add(s.id);
        addedCount += 1;
        const eff = applyStrategyEffectsToState(workingState.lines, workingState.stations, s, true);
        workingState = {
          ...workingState,
          lines: eff.lines,
          stations: eff.stations,
        };
      }
    }
    workingState.appliedStrategyIds = Array.from(nextApplied);
    const stepRes = stepSimulation(workingState, 0.25);
    simStateRef.current = stepRes.nextState;
    setSimState(stepRes.nextState);
    setMetrics(stepRes.metrics);
    setPredictions(stepRes.predictions);
    mergeAlerts(stepRes.alerts);
    if (addedCount > 0) {
      logActivity('optimization', `Applied top ${addedCount} adaptive optimization strategies.`, stepRes.metrics.timeLabel);
    }
  }, [strategies, mergeAlerts, logActivity]);

  const applyAdaptivePortfolioToLiveSim = useCallback(
    (strategyIds: string[]) => {
      let workingState = { ...simStateRef.current };
      const nextApplied = new Set(workingState.appliedStrategyIds);
      let addedCount = 0;
      for (const s of strategies) {
        if (strategyIds.includes(s.id) && !nextApplied.has(s.id) && s.feasible !== false) {
          nextApplied.add(s.id);
          addedCount += 1;
          const eff = applyStrategyEffectsToState(workingState.lines, workingState.stations, s, true);
          workingState = {
            ...workingState,
            lines: eff.lines,
            stations: eff.stations,
          };
        }
      }
      workingState.appliedStrategyIds = Array.from(nextApplied);
      const stepRes = stepSimulation(workingState, 0.25);
      simStateRef.current = stepRes.nextState;
      setSimState(stepRes.nextState);
      setMetrics(stepRes.metrics);
      setPredictions(stepRes.predictions);
      mergeAlerts(stepRes.alerts);
      if (addedCount > 0) {
        logActivity('optimization', `Deployed What-If adaptive portfolio (${addedCount} new strategies).`, stepRes.metrics.timeLabel);
      }
    },
    [strategies, mergeAlerts, logActivity]
  );

  const runCascadeAnalysis = useCallback((input: DisruptionInput) => {
    const res = simulateDisruptionCascade(
      input,
      simStateRef.current.stations,
      simStateRef.current.connections,
      simStateRef.current.lines
    );
    setCascadeResult(res);
    return res;
  }, []);

  const runMultiCascadeAnalysis = useCallback((inputs: DisruptionInput[]) => {
    const res = simulateMultiDisruptionCascade(
      inputs,
      simStateRef.current.stations,
      simStateRef.current.connections,
      simStateRef.current.lines,
      simStateRef.current.trains
    );
    setCascadeResult(res);
    return res;
  }, []);

  const runWhatIfComparison = useCallback(
    (cfg?: WhatIfScenarioConfig, customStrategyIds?: string[]) => {
      const targetCfg = cfg ?? whatIfConfig;
      if (cfg) {
        setWhatIfConfig(cfg);
      }
      const res = runBaselineVsAdaptiveComparison(
        simStateRef.current,
        targetCfg,
        customStrategyIds
      );
      setWhatIfResult(res);
      return res;
    },
    [whatIfConfig]
  );

  const launchWhatIfFromDisruption = useCallback(
    (inputs: DisruptionInput[]) => {
      const customCfg: WhatIfScenarioConfig = {
        id: `wif-custom-${Date.now()}`,
        label:
          inputs.length > 1
            ? `Custom Multi-Disruption (${inputs.length} incidents)`
            : `Disruption Response (${inputs[0]?.failureMode ?? 'signal_fault'})`,
        description: `Imported directly from Cascading Disruption Simulator (${inputs.length} incident${inputs.length > 1 ? 's' : ''}).`,
        archetype: inputs.length > 1 ? 'multi_disruption' : 'section_failure',
        demandMultiplier: Math.max(1.35, simStateRef.current.demandMultiplier),
        surgeStationIds: inputs
          .filter((i) => i.targetType === 'station')
          .map((i) => i.targetId),
        unavailableTrainCount: 0,
        disruptions: inputs,
        inactiveConnectionIds: [],
        durationMin: 45,
        seed: simStateRef.current.seed ?? 202604,
      };
      runWhatIfComparison(customCfg);
      setActiveModule('optimization');
    },
    [runWhatIfComparison]
  );

  const injectDisruption = useCallback(
    (input: DisruptionInput) => {
      const penalties = getFailureModePenalties(input.failureMode, input.severity);
      let targetName = input.targetId;
      if (input.targetType === 'station') {
        targetName =
          simStateRef.current.stations.find((s) => s.id === input.targetId)?.name ??
          input.targetId;
      } else {
        const conn = simStateRef.current.connections.find((c) => c.id === input.targetId);
        if (conn) {
          const f =
            simStateRef.current.stations.find((s) => s.id === conn.fromStationId)?.name ??
            conn.fromStationId;
          const t =
            simStateRef.current.stations.find((s) => s.id === conn.toStationId)?.name ??
            conn.toStationId;
          targetName = `${f} ↔ ${t}`;
        }
      }

      const event: DisruptionEvent = {
        id: `DIS-${Date.now()}`,
        title: `${penalties.label} (${targetName})`,
        targetType: input.targetType,
        targetId: input.targetId,
        targetName,
        failureMode: input.failureMode,
        severity: input.severity,
        startTick: simStateRef.current.tickCount,
        durationMin: input.durationMin,
        remainingMin: input.durationMin,
        speedPenaltyPct: penalties.speedPenaltyPct,
        capacityPenaltyPct: penalties.capacityPenaltyPct,
        active: true,
      };

      const nextBase: SimulationState = {
        ...simStateRef.current,
        disruptions: [event, ...simStateRef.current.disruptions.filter((d) => d.active)],
      };

      const stepRes = stepSimulation(nextBase, 0.5);
      simStateRef.current = stepRes.nextState;
      setSimState(stepRes.nextState);
      setMetrics(stepRes.metrics);
      setPredictions(stepRes.predictions);
      mergeAlerts(stepRes.alerts);
      runCascadeAnalysis(input);
      logActivity('disruption', `Injected Sev ${input.severity} ${penalties.label} at ${targetName}.`, stepRes.metrics.timeLabel);
    },
    [mergeAlerts, runCascadeAnalysis, logActivity]
  );

  const resolveDisruption = useCallback(
    (id: string) => {
      const target = simStateRef.current.disruptions.find((d) => d.id === id);
      const nextBase: SimulationState = {
        ...simStateRef.current,
        disruptions: simStateRef.current.disruptions.map((d) =>
          d.id === id ? { ...d, active: false, remainingMin: 0 } : d
        ),
      };
      const stepRes = stepSimulation(nextBase, 0.25);
      simStateRef.current = stepRes.nextState;
      setSimState(stepRes.nextState);
      setMetrics(stepRes.metrics);
      setPredictions(stepRes.predictions);
      mergeAlerts(stepRes.alerts);
      if (target) {
        logActivity('disruption', `Resolved active incident "${target.title}".`, stepRes.metrics.timeLabel);
      }
    },
    [mergeAlerts, logActivity]
  );

  const toggleConnectionAvailability = useCallback(
    (connId: string) => {
      const conn = simStateRef.current.connections.find((c) => c.id === connId);
      const willClose = conn?.operationalState !== 'inactive';
      const nextBase: SimulationState = {
        ...simStateRef.current,
        connections: simStateRef.current.connections.map((c) =>
          c.id === connId
            ? {
                ...c,
                operationalState: c.operationalState === 'inactive' ? 'active' : 'inactive',
              }
            : c
        ),
      };
      const stepRes = stepSimulation(nextBase, 0.25);
      simStateRef.current = stepRes.nextState;
      setSimState(stepRes.nextState);
      setMetrics(stepRes.metrics);
      setPredictions(stepRes.predictions);
      mergeAlerts(stepRes.alerts);
      if (conn) {
        logActivity(
          'disruption',
          `${willClose ? 'Closed' : 'Reopened'} corridor segment ${conn.code}.`,
          stepRes.metrics.timeLabel
        );
      }
    },
    [mergeAlerts, logActivity]
  );

  const saveCurrentScenario = useCallback(
    async (name: string, description: string): Promise<SimulationScenario> => {
      const now = new Date().toISOString();
      const inactiveIds = simStateRef.current.connections
        .filter((c) => c.operationalState === 'inactive')
        .map((c) => c.id);
      const newScenario: SimulationScenario = {
        id: `scen_${Date.now()}`,
        name: name.trim() || `Scenario ${customScenarios.length + 1}`,
        description:
          description.trim() ||
          `Captured at ${metrics.timeLabel} · Load ${metrics.networkLoadPct}%`,
        presetKey: activeScenario.presetKey,
        isBuiltIn: false,
        demandMultiplier: simStateRef.current.demandMultiplier,
        demandPeriod: simStateRef.current.demandPeriod,
        transferIntensity: simStateRef.current.transferIntensity,
        seed: simStateRef.current.seed,
        startHour: simStateRef.current.simTimeMin / 60,
        inactiveConnectionIds: inactiveIds,
        createdAt: now,
        updatedAt: now,
        appliedStrategyIds: [...simStateRef.current.appliedStrategyIds],
        lastMetrics: {
          avgWaitTimeMin: metrics.avgWaitTimeMin,
          networkLoadPct: metrics.networkLoadPct,
          onTimePerformancePct: metrics.onTimePerformancePct,
          highRiskAssetsCount: metrics.highRiskAssetsCount,
        },
      };

      const updated = [newScenario, ...customScenarios];
      setCustomScenarios(updated);
      saveLocalScenarios(updated);
      setActiveScenarioId(newScenario.id);

      if (user) {
        await saveScenarioToCloud(newScenario);
      }
      return newScenario;
    },
    [customScenarios, metrics, activeScenario.presetKey, user]
  );

  const deleteCustomScenario = useCallback(
    async (scenarioId: string) => {
      const updated = customScenarios.filter((s) => s.id !== scenarioId);
      setCustomScenarios(updated);
      saveLocalScenarios(updated);
      if (activeScenarioId === scenarioId) {
        selectScenario(BUILTIN_SCENARIOS[0].id);
      }
      if (user) {
        await deleteScenarioFromCloud(scenarioId);
      }
    },
    [customScenarios, activeScenarioId, selectScenario, user]
  );

  const saveOptimizationReport = useCallback(
    async (title: string): Promise<OptimizationReport> => {
      const appliedTitles = strategies
        .filter((s) => simStateRef.current.appliedStrategyIds.includes(s.id))
        .map((s) => s.title);

      // Strictly derive comparison metrics from actual What-If simulation output (never fabricated multipliers)
      const cmp = whatIfResult;
      const baselineWaitMin = cmp ? cmp.baseline.avgWaitTimeMin : metrics.baselineWaitTimeMin;
      const optimizedWaitMin = cmp ? cmp.adaptive.avgWaitTimeMin : metrics.avgWaitTimeMin;
      const baselineLoadPct = cmp ? cmp.baseline.avgStationCrowdingPct : metrics.networkLoadPct;
      const optimizedLoadPct = cmp ? cmp.adaptive.avgStationCrowdingPct : metrics.networkLoadPct;
      const crowdingReductionPct = cmp ? cmp.improvements.avgCrowdingChangePct : 0;

      const report: OptimizationReport = {
        id: `rep_${Date.now()}`,
        scenarioId: activeScenario.id,
        scenarioName: cmp ? `${activeScenario.name} (${cmp.scenario.label})` : activeScenario.name,
        title: title.trim() || `${activeScenario.name} — Optimization Run`,
        createdAt: new Date().toISOString(),
        baselineWaitMin,
        optimizedWaitMin,
        baselineLoadPct,
        optimizedLoadPct,
        crowdingReductionPct,
        appliedStrategies:
          appliedTitles.length > 0
            ? appliedTitles
            : cmp?.selectedStrategies.map((s) => s.title) ?? [],
        aiBriefing: aiBriefing?.executiveSummary,
      };

      const updated = [report, ...reports];
      setReports(updated);
      saveLocalReports(updated);

      if (user) {
        await saveOptimizationReportToCloud(report, activeScenario);
      }
      return report;
    },
    [strategies, whatIfResult, activeScenario, metrics, aiBriefing, reports, user]
  );

  const markAllAlertsRead = useCallback(() => {
    const nextRead = new Set(readAlertIds);
    alerts.forEach((a) => nextRead.add(a.id));
    setReadAlertIds(nextRead);
    setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  }, [alerts, readAlertIds]);

  const unreadAlertsCount = useMemo(
    () => alerts.filter((a) => !a.read).length,
    [alerts]
  );

  const updateSettings = useCallback(
    async (next: OperatorSettings) => {
      setSettings(next);
      saveLocalSettings(next);
      if (user) {
        await saveOperatorSettingsToCloud(user.uid, next);
      }
    },
    [user]
  );

  const handleSignInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setPersistenceNotice(null);
    try {
      const signedUser = await signInOperatorWithGoogle();
      setPersistenceNotice(`Signed in as ${signedUser.displayName || signedUser.email}. Cloud sync active.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in canceled or failed.';
      setPersistenceNotice(msg);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutOperator();
      setPersistenceNotice('Signed out. Local session persistence remains active.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const requestAiBriefing = useCallback(async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const topCongested = [...simStateRef.current.stations]
        .sort(
          (a, b) =>
            b.currentWaitingPassengers / b.platformCapacity -
            a.currentWaitingPassengers / a.platformCapacity
        )
        .slice(0, 4)
        .map((s) => ({
          name: s.name,
          code: s.code,
          waiting: s.currentWaitingPassengers,
          capacity: s.platformCapacity,
          loadPct: Math.round((s.currentWaitingPassengers / s.platformCapacity) * 100),
        }));

      const res = await fetch('/api/ai/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioName: activeScenario.name,
          metrics,
          topRisks: predictions.slice(0, 4).map((p) => ({
            asset: p.assetName,
            probPct: p.failureProbabilityPct,
            rulHours: p.estimatedRulHours,
            driver: p.primaryDriver,
          })),
          topCongested,
          disruptions: simStateRef.current.disruptions
            .filter((d) => d.active)
            .map((d) => ({
              title: d.title,
              target: d.targetName,
              severity: d.severity,
              remainingMin: Math.round(d.remainingMin),
            })),
          candidateStrategies: strategies.slice(0, 4).map((s) => ({
            title: s.title,
            waitReductionPct: s.estimatedWaitReductionPct,
            crowdingReductionPct: s.estimatedCrowdingReductionPct,
            applied: s.applied,
          })),
        }),
      });

      let data: Record<string, unknown> = {};
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        try {
          data = (await res.json()) as Record<string, unknown>;
        } catch {
          throw new Error('AI service returned an unreadable response. Simulation data remains intact.');
        }
      } else if (!res.ok) {
        throw new Error(`AI service is currently unavailable (HTTP ${res.status}).`);
      }
      if (!res.ok) {
        throw new Error(String(data.error || `AI service returned status ${res.status}`));
      }
      setAiBriefing(data as unknown as AiOperationalBriefing);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI advisor service.');
    } finally {
      setAiLoading(false);
    }
  }, [activeScenario.name, metrics, predictions, strategies]);

  const modelValidation = useMemo(() => trainAndEvaluateFailureClassifier().metrics, []);

  const infrastructureAssets = useMemo(
    () =>
      buildInfrastructureAssetCatalog(
        simState.stations,
        simState.connections,
        simState.trains,
        simState.disruptions,
        simState.simTimeMin
      ),
    [
      simState.stations,
      simState.connections,
      simState.trains,
      simState.disruptions,
      simState.simTimeMin,
    ]
  );

  const infrastructureAnomalies = useMemo(
    () => detectInfrastructureAnomalies(infrastructureAssets),
    [infrastructureAssets]
  );

  const disruptionForecasts = useMemo(
    () =>
      computeAssetDisruptionForecasts(
        infrastructureAssets,
        simState.stations,
        simState.connections,
        simState.trains,
        simState.lines
      ),
    [
      infrastructureAssets,
      simState.stations,
      simState.connections,
      simState.trains,
      simState.lines,
    ]
  );

  const maintenanceRecommendations = useMemo(
    () =>
      generateMaintenanceRecommendations(
        infrastructureAssets,
        infrastructureAnomalies,
        disruptionForecasts,
        maintenanceApprovals
      ),
    [infrastructureAssets, infrastructureAnomalies, disruptionForecasts, maintenanceApprovals]
  );

  const updateMaintenanceApproval = useCallback(
    (recId: string, status: MaintenanceApprovalStatus) => {
      setMaintenanceApprovals((prev) => ({ ...prev, [recId]: status }));
      logActivity('maintenance', `Maintenance recommendation ${recId} marked "${status}".`);
    },
    [logActivity]
  );

  const openInDisruptionSimulator = useCallback(
    (input: DisruptionInput) => {
      setDisruptionDraft(input);
      runCascadeAnalysis(input);
      setActiveModule('disruptions');
    },
    [runCascadeAnalysis]
  );

  const clearDisruptionDraft = useCallback(() => {
    setDisruptionDraft(null);
  }, []);

  const askCopilot = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed) return;

      const calculated = answerCopilotQuestionDeterministically(trimmed, {
        metrics,
        stations: simStateRef.current.stations,
        connections: simStateRef.current.connections,
        lines: simStateRef.current.lines,
        trains: simStateRef.current.trains,
        disruptions: simStateRef.current.disruptions,
        assets: infrastructureAssets,
        anomalies: infrastructureAnomalies,
        forecasts: disruptionForecasts,
        recommendations: maintenanceRecommendations,
        strategies,
      });

      const exchangeId = `COP-${Date.now()}`;
      const newExchange: CopilotExchange = {
        id: exchangeId,
        question: trimmed,
        askedAtLabel: metrics.timeLabel,
        calculated,
        aiExplanation: null,
        aiActionPlan: [],
        aiStatus: 'loading',
      };

      setCopilotExchanges((prev) => [newExchange, ...prev.slice(0, 9)]);

      try {
        const res = await fetch('/api/ai/copilot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: trimmed,
            calculated,
            snapshot: {
              scenario: activeScenario.name,
              timeLabel: metrics.timeLabel,
              networkLoadPct: metrics.networkLoadPct,
              avgWaitTimeMin: metrics.avgWaitTimeMin,
              onTimePerformancePct: metrics.onTimePerformancePct,
              delayedTrains: metrics.delayedTrains,
              activeDisruptions: simStateRef.current.disruptions
                .filter((d) => d.active)
                .map((d) => d.title),
            },
          }),
        });
        let data: Record<string, unknown> = {};
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('application/json')) {
          try {
            data = (await res.json()) as Record<string, unknown>;
          } catch {
            data = { error: 'Received an unreadable AI response. Showing verified calculated facts only.' };
          }
        }
        if (!res.ok) {
          setCopilotExchanges((prev) =>
            prev.map((ex) =>
              ex.id === exchangeId
                ? {
                    ...ex,
                    aiStatus: res.status === 503 ? 'unavailable' : 'error',
                    aiNotice: String(data.error || `AI endpoint returned HTTP ${res.status}`),
                  }
                : ex
            )
          );
          return;
        }

        const explanationText =
          typeof data.explanation === 'string' ? data.explanation.trim() : '';
        if (!explanationText) {
          setCopilotExchanges((prev) =>
            prev.map((ex) =>
              ex.id === exchangeId
                ? {
                    ...ex,
                    aiStatus: 'error',
                    aiNotice:
                      'AI synthesis returned an empty narrative. Verified calculated simulation facts remain displayed above.',
                  }
                : ex
            )
          );
          return;
        }

        setCopilotExchanges((prev) =>
          prev.map((ex) =>
            ex.id === exchangeId
              ? {
                  ...ex,
                  aiStatus: 'ready',
                  aiExplanation: explanationText,
                  aiActionPlan: Array.isArray(data.recommendedSteps)
                    ? data.recommendedSteps.map(String).filter(Boolean)
                    : [],
                }
              : ex
          )
        );
      } catch (err) {
        setCopilotExchanges((prev) =>
          prev.map((ex) =>
            ex.id === exchangeId
              ? {
                  ...ex,
                  aiStatus: 'error',
                  aiNotice:
                    err instanceof Error
                      ? err.message
                      : 'Unable to reach AI Copilot synthesis endpoint.',
                }
              : ex
          )
        );
      }
    },
    [
      metrics,
      infrastructureAssets,
      infrastructureAnomalies,
      disruptionForecasts,
      maintenanceRecommendations,
      strategies,
      activeScenario.name,
    ]
  );

  const value: MetroContextValue = {
    activeModule,
    setActiveModule,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    isRunning,
    hasStarted,
    setIsRunning,
    simSpeed,
    setSimSpeed,
    stepOnce,
    advanceByInterval,
    resetSimulation,
    setDemandMultiplier,
    demandPeriod: simState.demandPeriod ?? 'morning_peak',
    setDemandPeriod,
    transferIntensity: simState.transferIntensity ?? 1.0,
    setTransferIntensity,
    scenarioSeed: simState.seed ?? 202604,
    setScenarioSeed,
    lines: simState.lines,
    stations: simState.stations,
    connections: simState.connections,
    trains: simState.trains,
    odFlows: INITIAL_OD_FLOWS,
    disruptions: simState.disruptions,
    demandMultiplier: simState.demandMultiplier,
    metrics,
    history,
    predictions,
    strategies,
    appliedStrategyIds: simState.appliedStrategyIds,
    toggleOptimizationStrategy,
    applyTopRecommendations,
    applyAdaptivePortfolioToLiveSim,
    stationFlowMetrics,
    injectDisruption,
    resolveDisruption,
    toggleConnectionAvailability,
    cascadeResult,
    runCascadeAnalysis,
    runMultiCascadeAnalysis,
    whatIfConfig,
    setWhatIfConfig,
    whatIfResult,
    runWhatIfComparison,
    launchWhatIfFromDisruption,
    selectedAsset,
    setSelectedAsset,
    scenarios,
    activeScenarioId,
    activeScenario,
    selectScenario,
    saveCurrentScenario,
    deleteCustomScenario,
    reports,
    saveOptimizationReport,
    alerts,
    unreadAlertsCount,
    markAllAlertsRead,
    notificationOpen,
    setNotificationOpen,
    settings,
    updateSettings,
    settingsModalOpen,
    setSettingsModalOpen,
    user,
    authReady,
    authBusy,
    signInWithGoogle: handleSignInWithGoogle,
    signOut: handleSignOut,
    persistenceNotice,
    aiBriefing,
    aiLoading,
    aiError,
    requestAiBriefing,
    infrastructureAssets,
    infrastructureAnomalies,
    disruptionForecasts,
    maintenanceRecommendations,
    modelValidation,
    updateMaintenanceApproval,
    disruptionDraft,
    openInDisruptionSimulator,
    clearDisruptionDraft,
    copilotExchanges,
    askCopilot,
    clearCopilotHistory: () => setCopilotExchanges([]),
    activityLog,
    logActivity,
  };

  return <MetroContext.Provider value={value}>{children}</MetroContext.Provider>;
};

export function useMetro(): MetroContextValue {
  const ctx = useContext(MetroContext);
  if (!ctx) {
    throw new Error('useMetro must be used within MetroProvider');
  }
  return ctx;
}
