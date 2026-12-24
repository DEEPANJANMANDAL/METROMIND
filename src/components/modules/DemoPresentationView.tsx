import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileText,
  Layers,
  Network,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import { useMetro } from '../../context/MetroContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import {
  WHAT_IF_PRESETS,
  formatComparisonReportCsv,
  formatComparisonReportMarkdown,
} from '../../engine/optimizationEngine';
import { NavigationModule } from '../../types/metro';

interface WalkthroughStep {
  number: string;
  title: string;
  description: string;
  actionLabel: string;
  targetModule: NavigationModule;
  onExecute: () => void;
}

const ARCHITECTURE_LAYERS = [
  {
    step: '01',
    title: 'Synthetic Network Seed',
    detail: '4 lines, 13 stations (7 interchanges), 18 bidirectional track links, 19 train consists, and 8 OD corridors with zero external sensor dependencies.',
    Icon: Database,
    accent: 'text-sky-400 border-sky-500/30 bg-sky-500/10',
  },
  {
    step: '02',
    title: 'Deterministic Simulation Engine',
    detail: 'Seeded 30-second discrete ticks modeling headway buffers, train dwell, passenger boarding/alighting/transfers, and corridor blockades.',
    Icon: Activity,
    accent: 'text-blue-400 border-blue-500/30 bg-blue-500/10',
  },
  {
    step: '03',
    title: 'Predictive Risk & Anomaly Layer',
    detail: 'Logistic-style heuristic classifier trained on a synthetic 120/60 split plus 5-type sensor anomaly detection with uncertainty margins.',
    Icon: Cpu,
    accent: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/10',
  },
  {
    step: '04',
    title: 'Cascading Disruption Graph',
    detail: 'BFS multi-hop propagation engine estimating downstream queue spillover, train availability loss, throughput drop, and recovery horizons.',
    Icon: Zap,
    accent: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
  },
  {
    step: '05',
    title: 'Constrained Adaptive Optimizer',
    detail: 'Evaluates feasible multi-strategy portfolios under fleet spare, headway floor, and closed-track rules against an identical Fixed Baseline.',
    Icon: SlidersHorizontal,
    accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  },
  {
    step: '06',
    title: 'Human-in-the-Loop & Optional Sync',
    detail: 'Operator approvals, offline localStorage persistence, CSV/Markdown exports, optional cloud sync, and optional server-side AI narrative synthesis.',
    Icon: ShieldCheck,
    accent: 'text-violet-400 border-violet-500/30 bg-violet-500/10',
  },
];

const PS04_REQUIREMENTS = [
  {
    code: 'R1',
    requirement: 'Multi-station metro corridor modeling with trains, interchanges, capacities & demand',
    module: 'Network Digital Twin',
    target: 'twin' as NavigationModule,
    status: 'Verified',
  },
  {
    code: 'R2',
    requirement: 'Predictive infrastructure health, anomaly detection & uncertainty disclosure',
    module: 'Predictive Intelligence',
    target: 'predictive' as NavigationModule,
    status: 'Verified',
  },
  {
    code: 'R3',
    requirement: 'Passenger arrival, boarding/alighting, transfer, waiting time & crowding tiers',
    module: 'Passenger Flow',
    target: 'passengers' as NavigationModule,
    status: 'Verified',
  },
  {
    code: 'R4',
    requirement: 'Cascading disruption propagation across connected stations, queues & recovery',
    module: 'Disruption Simulator',
    target: 'disruptions' as NavigationModule,
    status: 'Verified',
  },
  {
    code: 'R5',
    requirement: 'Adaptive service optimization outperforming a fixed operating plan fairly',
    module: 'Optimization Engine',
    target: 'optimization' as NavigationModule,
    status: 'Verified',
  },
  {
    code: 'R6',
    requirement: 'Downloadable comparative analytics, trade-offs & saved scenario history',
    module: 'Analytics & Reports',
    target: 'reports' as NavigationModule,
    status: 'Verified',
  },
];

const LIMITATIONS_AND_DISCLOSURES = [
  {
    aspect: 'Network & Telemetry Data',
    mode: 'Simulated',
    detail: 'All stations, train positions, passenger arrivals, sensor readings, and maintenance logs represent a fictional Meridian Urban Rail corridor.',
  },
  {
    aspect: 'Live Railway Hardware Control',
    mode: 'Not Connected',
    detail: 'MetroMind AI never accesses live railway sensors, interlocking PLC hardware, CCTV feeds, or real emergency dispatch systems.',
  },
  {
    aspect: 'Predictive Failure Scores',
    mode: 'Synthetic Heuristic',
    detail: 'Failure risk scores are calibrated on a deterministic synthetic dataset (120 train / 60 test) and represent triage guidance, not certified field probabilities.',
  },
  {
    aspect: 'Service Optimization Execution',
    mode: 'Decision Support',
    detail: 'Recommended headway, short-turn, skip-stop, and metering adjustments require explicit human controller approval before operational adoption.',
  },
  {
    aspect: 'Optional AI & Cloud Services',
    mode: 'Offline-Ready',
    detail: 'Full simulation, cascade analysis, optimization, and report exports run locally offline. AI briefings and cloud sync are optional enhancements.',
  },
];

export const DemoPresentationView: React.FC = () => {
  const {
    setActiveModule,
    selectScenario,
    runWhatIfComparison,
    whatIfResult,
    metrics,
    modelValidation,
  } = useMetro();
  const { notify } = useUiFeedback();
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  const launchPresetScenario = (presetId: string, module: NavigationModule, label: string) => {
    selectScenario(presetId);
    setActiveModule(module);
    notify('info', label, 'Preconfigured offline demonstration scenario loaded.');
  };

  const walkthroughSteps: WalkthroughStep[] = [
    {
      number: '01',
      title: 'Inspect Multi-Station Corridor',
      description:
        'Start from the Afternoon Balanced Operations baseline to review the 13-station network, 4 lines, live consists, and interchange topology.',
      actionLabel: 'Open Digital Twin',
      targetModule: 'twin',
      onExecute: () =>
        launchPresetScenario('preset-midday-nominal', 'twin', 'Step 1: Balanced Digital Twin'),
    },
    {
      number: '02',
      title: 'Observe Peak Demand & Crowd Flow',
      description:
        'Load Morning Commuter Peak (1.32x demand) to inspect station queues, crowding tiers, transfer rates, and Arrival Scale controls (including 0.0x edge test).',
      actionLabel: 'Open Passenger Flow',
      targetModule: 'passengers',
      onExecute: () =>
        launchPresetScenario('preset-morning-peak', 'passengers', 'Step 2: Morning Peak Flow'),
    },
    {
      number: '03',
      title: 'Trigger Peak-Hour Interruption',
      description:
        'Switch to the Signal Fault Cascade (M1-03) scenario to trace how a signal interlocking failure propagates delays across connected stations.',
      actionLabel: 'Open Disruptions',
      targetModule: 'disruptions',
      onExecute: () =>
        launchPresetScenario(
          'preset-signal-cascade',
          'disruptions',
          'Step 3: M1-03 Signal Fault Cascade'
        ),
    },
    {
      number: '04',
      title: 'Audit Predictive Risk & Anomalies',
      description:
        'Inspect subsystem health records, delayed/missing sensor uncertainty margins, 5-type anomalies, and human-approved maintenance triage.',
      actionLabel: 'Open Predictive',
      targetModule: 'predictive',
      onExecute: () => {
        setActiveModule('predictive');
        notify('info', 'Step 4: Predictive Failure & Anomaly Audit');
      },
    },
    {
      number: '05',
      title: 'Compare Fixed vs. Adaptive Plan',
      description:
        'Run the deterministic multi-disruption benchmark under identical seed and demand to verify waiting time, crowding, throughput, and trade-offs.',
      actionLabel: 'Run Benchmark',
      targetModule: 'optimization',
      onExecute: () => {
        const multiPreset =
          WHAT_IF_PRESETS.find((p) => p.archetype === 'multi_disruption') ?? WHAT_IF_PRESETS[0];
        runWhatIfComparison(multiPreset);
        setActiveModule('optimization');
        notify(
          'success',
          'Step 5: Fixed vs. Adaptive Benchmark Executed',
          'Identical seed, demand, and disruption inputs applied to both plans.'
        );
      },
    },
  ];

  const handleLaunchFullDemo = () => {
    setActiveStepIndex(0);
    selectScenario('preset-signal-cascade');
    const multiPreset =
      WHAT_IF_PRESETS.find((p) => p.archetype === 'multi_disruption') ?? WHAT_IF_PRESETS[0];
    runWhatIfComparison(multiPreset);
    setActiveModule('overview');
    notify(
      'success',
      'PS-04 Live Demo Scenario Ready',
      'Signal Fault Cascade (M1-03) and Adaptive Benchmark loaded locally.'
    );
  };

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarkdown = () => {
    if (!whatIfResult) {
      const multiPreset =
        WHAT_IF_PRESETS.find((p) => p.archetype === 'multi_disruption') ?? WHAT_IF_PRESETS[0];
      const computed = runWhatIfComparison(multiPreset);
      downloadFile(
        formatComparisonReportMarkdown(computed),
        'metromind-ps04-comparison-report.md',
        'text/markdown;charset=utf-8'
      );
    } else {
      downloadFile(
        formatComparisonReportMarkdown(whatIfResult),
        'metromind-ps04-comparison-report.md',
        'text/markdown;charset=utf-8'
      );
    }
    notify('success', 'Downloaded offline Markdown report');
  };

  const handleDownloadCsv = () => {
    const result =
      whatIfResult ??
      runWhatIfComparison(
        WHAT_IF_PRESETS.find((p) => p.archetype === 'multi_disruption') ?? WHAT_IF_PRESETS[0]
      );
    downloadFile(
      formatComparisonReportCsv(result),
      'metromind-ps04-comparison-report.csv',
      'text/csv;charset=utf-8'
    );
    notify('success', 'Downloaded offline CSV comparison');
  };

  return (
    <div className="space-y-6">
      {/* Executive Demo Hero */}
      <section className="bg-[#0F1729] border border-slate-800/90 rounded-2xl p-5 sm:p-7 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 w-72 h-72 rounded-full bg-blue-600/10 blur-3xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-300 uppercase tracking-wider">
              <span>INVENTRA 2026 · PS-04 Demonstration Brief</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-400">Offline-Ready Simulation</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
              MetroMind AI — Operations & Adaptive Optimization Guide
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              This console provides a self-contained digital twin of the fictional Meridian Urban Rail corridor. Every waiting time, queue overflow, predictive risk score, and Fixed-versus-Adaptive delta is computed live by the internal simulation engine using clearly labelled synthetic data.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
              <span>13 Stations · 4 Lines · {metrics.activeTrains} Active Consists</span>
              <span aria-hidden="true">·</span>
              <span>
                Synthetic Classifier F1: <span className="font-mono text-slate-200">{(modelValidation.f1Score * 100).toFixed(1)}%</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Zero External Sensor Claims</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleLaunchFullDemo}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>Start Guided PS-04 Demo</span>
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#080E1C] border border-slate-700/80 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-sky-400" />
                <span>Report (.md)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#080E1C] border border-slate-700/80 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export (.csv)</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 5-Step Judge Walkthrough */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Recommended Live Demonstration Sequence
            </h3>
            <p className="text-xs text-slate-400">
              Step through each PS-04 requirement in order using preconfigured offline scenarios.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
          {walkthroughSteps.map((step, idx) => {
            const isSelected = activeStepIndex === idx;
            return (
              <div
                key={step.number}
                className={`flex flex-col justify-between bg-[#0F1729] border rounded-xl p-4 transition-colors ${
                  isSelected ? 'border-blue-500/60 bg-blue-950/15' : 'border-slate-800/90'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-blue-400">
                      Step {step.number}
                    </span>
                    {idx === 4 && (
                      <span className="text-[11px] font-medium text-emerald-400">Benchmark</span>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold text-slate-100 leading-snug">
                    {step.title}
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">{step.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveStepIndex(idx);
                    step.onExecute();
                  }}
                  className="mt-4 w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#080E1C] border border-slate-700/80 hover:border-blue-500/60 hover:text-blue-200 text-xs font-medium text-slate-200 transition-colors"
                >
                  <span className="truncate">{step.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Latest Live Comparison Snapshot (Honest Calculated Output) */}
      {whatIfResult && (
        <section className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                Latest Fixed vs. Adaptive Benchmark Snapshot
              </h3>
              <p className="text-xs text-slate-400">
                Scenario: {whatIfResult.scenario.label} · Horizon: {whatIfResult.scenario.durationMin}m · Seed: {whatIfResult.scenario.seed}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('optimization')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap"
            >
              <span>Inspect full comparison charts</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-400">Avg Wait Time</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {whatIfResult.adaptive.avgWaitTimeMin.toFixed(2)}m
                </span>
                <span className="text-[11px] text-slate-500 line-through font-mono tabular-nums">
                  {whatIfResult.baseline.avgWaitTimeMin.toFixed(2)}m
                </span>
              </div>
              <div
                className={`mt-1 text-xs font-mono tabular-nums ${
                  whatIfResult.improvements.waitTimeChangePct > 0
                    ? 'text-emerald-400'
                    : whatIfResult.improvements.waitTimeChangePct < 0
                      ? 'text-rose-400'
                      : 'text-slate-400'
                }`}
              >
                {whatIfResult.improvements.waitTimeChangePct === 0
                  ? '0%'
                  : `${whatIfResult.improvements.waitTimeChangePct > 0 ? '−' : '+'}${Math.abs(whatIfResult.improvements.waitTimeChangePct)}%`}{' '}
                vs baseline
              </div>
            </div>

            <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-400">Avg Station Crowding</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {whatIfResult.adaptive.avgStationCrowdingPct.toFixed(1)}%
                </span>
                <span className="text-[11px] text-slate-500 line-through font-mono tabular-nums">
                  {whatIfResult.baseline.avgStationCrowdingPct.toFixed(1)}%
                </span>
              </div>
              <div
                className={`mt-1 text-xs font-mono tabular-nums ${
                  whatIfResult.improvements.avgCrowdingChangePct > 0
                    ? 'text-emerald-400'
                    : whatIfResult.improvements.avgCrowdingChangePct < 0
                      ? 'text-rose-400'
                      : 'text-slate-400'
                }`}
              >
                {whatIfResult.improvements.avgCrowdingChangePct === 0
                  ? '0%'
                  : `${whatIfResult.improvements.avgCrowdingChangePct > 0 ? '−' : '+'}${Math.abs(whatIfResult.improvements.avgCrowdingChangePct)}%`}{' '}
                vs baseline
              </div>
            </div>

            <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-400">Peak Station Queue</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {whatIfResult.adaptive.maxStationQueuePax.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 line-through font-mono tabular-nums">
                  {whatIfResult.baseline.maxStationQueuePax.toLocaleString()}
                </span>
              </div>
              <div
                className={`mt-1 text-xs font-mono tabular-nums ${
                  whatIfResult.improvements.maxQueueChangePct > 0
                    ? 'text-emerald-400'
                    : whatIfResult.improvements.maxQueueChangePct < 0
                      ? 'text-rose-400'
                      : 'text-slate-400'
                }`}
              >
                {whatIfResult.improvements.maxQueueChangePct === 0
                  ? '0%'
                  : `${whatIfResult.improvements.maxQueueChangePct > 0 ? '−' : '+'}${Math.abs(whatIfResult.improvements.maxQueueChangePct)}%`}{' '}
                vs baseline
              </div>
            </div>

            <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-400">Est. Recovery Horizon</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {whatIfResult.adaptive.serviceRecoveryTimeMin}m
                </span>
                <span className="text-[11px] text-slate-500 line-through font-mono tabular-nums">
                  {whatIfResult.baseline.serviceRecoveryTimeMin}m
                </span>
              </div>
              <div
                className={`mt-1 text-xs font-mono tabular-nums ${
                  whatIfResult.improvements.recoveryTimeChangePct > 0
                    ? 'text-emerald-400'
                    : whatIfResult.improvements.recoveryTimeChangePct < 0
                      ? 'text-rose-400'
                      : 'text-slate-400'
                }`}
              >
                {whatIfResult.improvements.recoveryTimeChangePct === 0
                  ? '0%'
                  : `${whatIfResult.improvements.recoveryTimeChangePct > 0 ? '−' : '+'}${Math.abs(whatIfResult.improvements.recoveryTimeChangePct)}%`}{' '}
                vs baseline
              </div>
            </div>
          </div>
        </section>
      )}

      {/* System Architecture Overview */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-400" />
          <h3 className="font-display text-base font-semibold text-slate-100">
            System Architecture Overview
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ARCHITECTURE_LAYERS.map(({ step, title, detail, Icon, accent }) => (
            <div
              key={step}
              className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className={`w-9 h-9 rounded-lg border flex items-center justify-center ${accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <span className="font-mono text-xs text-slate-500">Layer {step}</span>
              </div>
              <h4 className="text-sm font-semibold text-slate-100">{title}</h4>
              <p className="text-xs text-slate-400 leading-relaxed">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Two-column: PS-04 Compliance Matrix + Technical Limitations */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-slate-100">
              PS-04 Problem Statement Compliance
            </h3>
          </div>
          <div className="divide-y divide-slate-800/80">
            {PS04_REQUIREMENTS.map((item) => (
              <div
                key={item.code}
                className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      {item.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveModule(item.target)}
                      className="text-xs font-medium text-blue-400 hover:text-blue-300 truncate"
                    >
                      {item.module}
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed pl-5">
                    {item.requirement}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-emerald-400 shrink-0">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#0F1729] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h3 className="font-display text-base font-semibold text-slate-100">
              Technical Limitations & Data Disclosures
            </h3>
          </div>
          <div className="divide-y divide-slate-800/80">
            {LIMITATIONS_AND_DISCLOSURES.map((row) => (
              <div key={row.aspect} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">{row.aspect}</span>
                  <span className="text-[11px] font-mono text-amber-300 shrink-0">
                    {row.mode}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{row.detail}</p>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2 text-xs text-slate-400">
            <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>
              All operational recommendations remain strictly advisory under human controller authority.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
