import React, { useState } from 'react';
import {
  Bell,
  FastForward,
  Menu,
  Pause,
  Play,
  RotateCcw,
  UserCircle2,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext';
import { useUiFeedback } from '../context/UiFeedbackContext';
import { formatSimClock } from '../engine/simulationEngine';
import operatorAvatar from '../assets/images/operator_avatar_1798068140628.jpg';

const MODULE_TITLES: Record<string, { full: string; compact: string }> = {
  overview: { full: 'Executive Operations Dashboard', compact: 'Overview' },
  twin: { full: 'Interactive Network Digital Twin', compact: 'Digital Twin' },
  predictive: { full: 'Predictive Failure Intelligence', compact: 'Predictive' },
  passengers: { full: 'Passenger Flow & Crowd Intelligence', compact: 'Crowd Flow' },
  disruptions: { full: 'Disruption & Cascading Impact Simulator', compact: 'Disruptions' },
  optimization: { full: 'Adaptive Service Optimization Engine', compact: 'Optimize' },
  assistant: { full: 'AI Metro Assistant', compact: 'Assistant' },
  analytics: { full: 'Performance Comparison & Analytics', compact: 'Analytics' },
  reports: { full: 'Scenario Management & History', compact: 'Scenarios' },
  demo: { full: 'Guided Demo & System Architecture', compact: 'Demo' },
};

export const TopBar: React.FC = () => {
  const {
    activeModule,
    setMobileNavOpen,
    scenarios,
    activeScenarioId,
    selectScenario,
    isRunning,
    hasStarted,
    setIsRunning,
    simSpeed,
    setSimSpeed,
    advanceByInterval,
    resetSimulation,
    metrics,
    unreadAlertsCount,
    setNotificationOpen,
    setSettingsModalOpen,
    settings,
    user,
  } = useMetro();

  const { notify, requestConfirm } = useUiFeedback();
  const [stepIntervalMin, setStepIntervalMin] = useState<number>(2);
  const formattedClock = formatSimClock(metrics.simTimeMin, settings.timeFormat);
  const titleObj = MODULE_TITLES[activeModule] ?? MODULE_TITLES.overview;
  const runLabel = isRunning ? 'Pause' : hasStarted ? 'Resume' : 'Start';

  const handleScenarioChange = (id: string) => {
    selectScenario(id);
    const picked = scenarios.find((s) => s.id === id);
    if (picked) {
      notify('info', `Loaded scenario: ${picked.name}`, 'Simulation clock and KPIs reset to baseline.');
    }
  };

  const handleAdvance = () => {
    advanceByInterval(stepIntervalMin);
    notify(
      'info',
      `Advanced +${stepIntervalMin < 1 ? '30s' : `${stepIntervalMin}m`}`,
      'Passenger queues, trains, and risk indicators updated.'
    );
  };

  const handleReset = () => {
    requestConfirm({
      title: 'Reset Active Simulation?',
      description:
        'This restores train positions, passenger queues, and cleared disruptions back to the initial warm-up baseline for the current scenario.',
      confirmLabel: 'Reset Simulation',
      tone: 'warning',
      onConfirm: () => {
        resetSimulation();
        notify('success', 'Simulation reset to baseline');
      },
    });
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#0A1020]/95 backdrop-blur-md border-b border-slate-800/80 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile menu + Module Title + Clock */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-display text-sm sm:text-base font-semibold text-slate-100 truncate">
            <span className="lg:hidden">{titleObj.compact}</span>
            <span className="hidden lg:inline">{titleObj.full}</span>
          </h1>
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
            <span className="font-mono tabular-nums text-slate-300">{formattedClock}</span>
            <span aria-hidden="true">·</span>
            <span>{isRunning ? 'Simulation Running' : hasStarted ? 'Simulation Paused' : 'Simulation Ready'}</span>
            <span aria-hidden="true">·</span>
            <span>Simulated Data</span>
          </div>
        </div>
      </div>

      {/* Center/Right: Scenario selector + Sim controls + Alerts + Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Scenario selector */}
        <div className="hidden lg:flex items-center gap-2">
          <label htmlFor="scenario-select" className="sr-only">
            Active simulation scenario
          </label>
          <select
            id="scenario-select"
            value={activeScenarioId}
            onChange={(e) => handleScenarioChange(e.target.value)}
            className="h-9 px-2.5 rounded-lg bg-[#0F1729] border border-slate-700/80 text-xs font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-[195px] transition-colors"
          >
            {scenarios.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.name}
              </option>
            ))}
          </select>
        </div>

        {/* Simulation Controls */}
        <div className="flex items-center bg-[#0F172A] border border-slate-800 rounded-lg p-1 gap-1">
          <button
            type="button"
            onClick={() => setIsRunning(!isRunning)}
            aria-label={isRunning ? 'Pause simulation' : hasStarted ? 'Resume simulation' : 'Start simulation'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isRunning
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                : 'bg-indigo-600 text-white hover:bg-indigo-500'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{runLabel}</span>
          </button>

          <div className="hidden sm:flex items-center gap-1 border-l border-slate-800 pl-1">
            <label htmlFor="interval-step-select" className="sr-only">
              Time interval to advance
            </label>
            <select
              id="interval-step-select"
              value={stepIntervalMin}
              onChange={(e) => setStepIntervalMin(Number(e.target.value))}
              className="h-7 px-1.5 rounded bg-[#080D1A] border border-slate-700/70 text-[11px] font-mono tabular-nums text-slate-200 focus:outline-none"
            >
              <option value={0.5}>+30s</option>
              <option value={2}>+2m</option>
              <option value={5}>+5m</option>
              <option value={15}>+15m</option>
            </select>
            <button
              type="button"
              onClick={handleAdvance}
              title={`Advance simulation by ${stepIntervalMin < 1 ? '30 seconds' : `${stepIntervalMin} minutes`}`}
              aria-label="Advance simulation by selected interval"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Advance</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleAdvance}
            aria-label="Step simulation forward"
            className="sm:hidden p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <FastForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSimSpeed(simSpeed === 1 ? 2 : simSpeed === 2 ? 5 : 1)}
            aria-label={`Simulation speed ${simSpeed}x`}
            className="px-2 py-1 rounded-md text-xs font-mono tabular-nums text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {simSpeed}x
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="Reset scenario"
            aria-label="Reset simulation"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Notification Centre Trigger */}
        <button
          type="button"
          onClick={() => setNotificationOpen(true)}
          aria-label={`Open notification centre (${unreadAlertsCount} unread alerts)`}
          className="relative p-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors shrink-0"
        >
          <Bell className="w-4 h-4" />
          {unreadAlertsCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-mono font-semibold text-white flex items-center justify-center">
              {unreadAlertsCount}
            </span>
          )}
        </button>

        {/* User Profile / Settings Trigger */}
        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          aria-label="Open operator profile and settings"
          className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg bg-[#0F172A] border border-slate-800 hover:border-slate-700 transition-colors shrink-0"
        >
          <img
            src={operatorAvatar}
            alt="Operator avatar"
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-md object-cover bg-slate-800"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <UserCircle2 className="w-4 h-4 text-slate-400 hidden first:block" />
          <div className="hidden xl:block text-left leading-tight">
            <div className="text-xs font-medium text-slate-200 whitespace-nowrap">
              {user?.displayName || settings.operatorName}
            </div>
            <div className="text-[11px] text-slate-400 whitespace-nowrap">
              {user ? 'Cloud Synced' : 'Local Session'}
            </div>
          </div>
        </button>
      </div>
    </header>
  );
};
