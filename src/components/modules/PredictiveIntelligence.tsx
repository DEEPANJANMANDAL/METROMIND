import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  Clock,
  Cpu,
  GitBranch,
  History,
  Info,
  Layers,
  Search,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMetro } from '../../context/MetroContext';
import { SUBSYSTEM_CATEGORY_LABELS } from '../../engine/predictiveEngine';
import { AssetStatus, SubsystemCategory } from '../../types/metro';
import { StatusLabel } from '../StatusText';
import { AnomalyDetectionPanel } from './predictive/AnomalyDetectionPanel';
import { DisruptionForecastMaintenancePanel } from './predictive/DisruptionForecastMaintenancePanel';
import { MetroMindCopilotPanel } from './predictive/MetroMindCopilotPanel';

type PredictiveTab = 'overview' | 'anomalies' | 'forecast_maintenance' | 'copilot_validation';

const SUBSYSTEM_FILTERS: { id: 'all' | SubsystemCategory; label: string }[] = [
  { id: 'all', label: 'All 5 Subsystems' },
  { id: 'track_section', label: 'Railway Track' },
  { id: 'signalling_system', label: 'Signalling' },
  { id: 'train_component', label: 'Train Components' },
  { id: 'electrical_power', label: 'Electrical & Power' },
  { id: 'station_equipment', label: 'Station Equipment' },
];

export const PredictiveIntelligence: React.FC = () => {
  const {
    infrastructureAssets,
    infrastructureAnomalies,
    disruptionForecasts,
    maintenanceRecommendations,
    modelValidation,
    updateMaintenanceApproval,
    openInDisruptionSimulator,
    copilotExchanges,
    askCopilot,
    setSelectedAsset,
    setActiveModule,
    settings,
  } = useMetro();

  const [activeTab, setActiveTab] = useState<PredictiveTab>('overview');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SubsystemCategory>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | AssetStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [focusedId, setFocusedId] = useState<string>(
    infrastructureAssets[0]?.assetId ?? 'ASSET-TRK-L1-3'
  );

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return infrastructureAssets.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (riskFilter !== 'all' && a.riskCategory !== riskFilter) return false;
      if (
        q &&
        !a.assetName.toLowerCase().includes(q) &&
        !a.assetCode.toLowerCase().includes(q) &&
        !SUBSYSTEM_CATEGORY_LABELS[a.category].toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [infrastructureAssets, categoryFilter, riskFilter, searchQuery]);

  const focusedAsset =
    infrastructureAssets.find((a) => a.assetId === focusedId) ??
    filteredAssets[0] ??
    infrastructureAssets[0];

  const topRiskChartData = useMemo(
    () =>
      infrastructureAssets.slice(0, 10).map((a) => ({
        code: a.assetCode,
        risk: a.heuristicRiskScorePct,
        uncertainty: a.uncertaintyMarginPct,
        tier: a.riskCategory,
      })),
    [infrastructureAssets]
  );

  const riskDistributionData = useMemo(() => {
    const tiers: { tier: AssetStatus; label: string; color: string }[] = [
      { tier: 'critical', label: 'Critical', color: '#EF4444' },
      { tier: 'high', label: 'High Risk', color: '#F97316' },
      { tier: 'elevated', label: 'Elevated', color: '#FACC15' },
      { tier: 'nominal', label: 'Nominal', color: '#10B981' },
    ];
    return tiers.map((t) => ({
      ...t,
      count: infrastructureAssets.filter((a) => a.riskCategory === t.tier).length,
    }));
  }, [infrastructureAssets]);

  const highRiskCount = infrastructureAssets.filter(
    (a) => a.heuristicRiskScorePct >= settings.riskAlertThresholdPct
  ).length;
  const pendingApprovalCount = maintenanceRecommendations.filter(
    (r) => r.approvalStatus === 'pending'
  ).length;

  const handleInspectAssetFromAnomaly = (assetId: string) => {
    setFocusedId(assetId);
    setActiveTab('overview');
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Strip & Epistemic Honesty Disclosure */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Monitored Subsystems</span>
            <Layers className="w-4 h-4 text-sky-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100 mt-1">
            {infrastructureAssets.length} assets
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            Across 5 subsystem classes · {highRiskCount} above {settings.riskAlertThresholdPct}%
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Telemetry Anomalies</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-amber-300 mt-1">
            {infrastructureAnomalies.length} flagged
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {infrastructureAnomalies.filter((a) => a.severity === 'critical').length} critical ·
            Includes missing/delayed sensors
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Maintenance Queue</span>
            <Wrench className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100 mt-1">
            {pendingApprovalCount} pending
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {maintenanceRecommendations.length} recommendations awaiting operator sign-off
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Held-Out Synthetic F1</span>
            <Cpu className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-indigo-300 mt-1">
            {(modelValidation.f1Score * 100).toFixed(1)}%
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            Precision {(modelValidation.precision * 100).toFixed(0)}% · Recall{' '}
            {(modelValidation.recall * 100).toFixed(0)}% ({modelValidation.testSamplesCount}-sample test)
          </div>
        </div>
      </div>

      {/* Explicit Simulated / Heuristic Epistemic Notice */}
      <div className="bg-[#0F172A] border border-amber-500/30 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-300">
        <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          <strong className="text-amber-200 font-medium">Simulated Data & Heuristic Risk Notice:</strong>{' '}
          All telemetry, condition histories, and failure-risk scores are generated from a synthetic metro simulation model blended with a classifier evaluated on held-out synthetic records. Risk percentages carry explicit uncertainty bounds (±%) and must be treated as heuristic maintenance guidance—not verified probabilities of physical asset failure.
        </span>
      </div>

      {/* Module Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Predictive intelligence sections"
        className="flex flex-wrap items-center gap-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-1.5"
      >
        {(
          [
            {
              id: 'overview',
              label: 'Health & Risk Overview',
              icon: Activity,
            },
            {
              id: 'anomalies',
              label: `Anomaly Detection (${infrastructureAnomalies.length})`,
              icon: AlertCircle,
            },
            {
              id: 'forecast_maintenance',
              label: `Disruption Forecast & Maintenance (${pendingApprovalCount})`,
              icon: GitBranch,
            },
            {
              id: 'copilot_validation',
              label: 'MetroMind Copilot & Validation',
              icon: Bot,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: HEALTH & RISK OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top Charts Row */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  Top 10 Subsystem Heuristic Failure-Risk Ranking (%)
                </h2>
                <p className="text-xs text-slate-400">
                  Scored across track, signalling, rolling stock, traction power, and station equipment features
                </p>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topRiskChartData}
                    margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis
                      dataKey="code"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 10 }}
                      tickLine={false}
                      interval={0}
                      angle={-22}
                      textAnchor="end"
                      height={48}
                    />
                    <YAxis
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickLine={false}
                      domain={[0, 100]}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#080D1A',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E2E8F0',
                      }}
                    />
                    <Bar dataKey="risk" name="Heuristic Risk (%)" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                      {topRiskChartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            entry.tier === 'critical'
                              ? '#EF4444'
                              : entry.tier === 'high'
                                ? '#F97316'
                                : entry.tier === 'elevated'
                                  ? '#FACC15'
                                  : '#10B981'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  Risk Tier Distribution
                </h2>
                <p className="text-xs text-slate-400">
                  Subsystem count across operational risk categories
                </p>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={riskDistributionData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis
                      dataKey="label"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#080D1A',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E2E8F0',
                      }}
                    />
                    <Bar dataKey="count" name="Assets" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                      {riskDistributionData.map((entry) => (
                        <Cell key={entry.tier} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="bg-[#0F1729] border border-slate-800/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {SUBSYSTEM_FILTERS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === cat.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-[#080E1C] border border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="relative">
                <label htmlFor="asset-search" className="sr-only">
                  Search infrastructure assets
                </label>
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="asset-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assets..."
                  className="h-9 pl-8 pr-3 w-44 rounded-lg bg-[#080E1C] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                aria-label="Filter by risk tier"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value as 'all' | AssetStatus)}
                className="h-9 px-3 rounded-lg bg-[#080E1C] border border-slate-800 text-xs font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Risk Categories</option>
                <option value="critical">Critical Risk</option>
                <option value="high">High Risk</option>
                <option value="elevated">Elevated Risk</option>
                <option value="nominal">Nominal</option>
              </select>
            </div>
          </div>

          {/* Asset Ranking Table + Deep Asset Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 bg-[#0F1729] border border-slate-800/80 rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">
                    Infrastructure Health & Failure-Risk Register
                  </h2>
                  <p className="text-[11px] text-slate-400">Select any row to inspect sensor diagnostics</p>
                </div>
                <span className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
                  {filteredAssets.length} subsystems
                </span>
              </div>

              {filteredAssets.length === 0 ? (
                <div className="p-10 text-center space-y-2.5">
                  <div className="text-sm font-medium text-slate-200">No matching infrastructure assets</div>
                  <p className="text-xs text-slate-400">Adjust your search query or clear subsystem and risk filters.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('all');
                      setRiskFilter('all');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0A1020]">
                        <th className="py-2.5 px-4">Asset & Subsystem</th>
                        <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Cond.</th>
                        <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Risk ± Unc.</th>
                        <th className="py-2.5 px-2.5 whitespace-nowrap">Priority</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-xs">
                      {filteredAssets.map((item) => {
                        const isSelected = focusedAsset?.assetId === item.assetId;
                        return (
                          <tr
                            key={item.assetId}
                            onClick={() => setFocusedId(item.assetId)}
                            className={`cursor-pointer hover:bg-slate-800/40 transition-colors ${
                              isSelected ? 'bg-indigo-950/35' : ''
                            }`}
                          >
                            <td className="py-2.5 px-4 min-w-[180px]">
                              <div className="font-mono text-[11px] text-blue-400">
                                {item.assetCode}
                                <span className="text-slate-500 font-sans ml-1.5">
                                  · {SUBSYSTEM_CATEGORY_LABELS[item.category]}
                                </span>
                              </div>
                              <div className="font-medium text-slate-200 max-w-[230px] truncate">
                                {item.assetName}
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                              {item.currentConditionPct.toFixed(0)}%
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              <div className="text-slate-100 font-semibold">
                                {item.heuristicRiskScorePct.toFixed(1)}%
                              </div>
                              <div className="text-[11px] text-slate-400">
                                ±{item.uncertaintyMarginPct}%
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                              {item.inspectionPriority}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <StatusLabel status={item.riskCategory} context="risk" />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Deep Asset Inspector */}
            {focusedAsset && (
              <div className="xl:col-span-5 bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-indigo-400">
                      {focusedAsset.assetCode} · {focusedAsset.categoryLabel}
                    </span>
                    <StatusLabel status={focusedAsset.riskCategory} context="risk" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {focusedAsset.assetName}
                  </h3>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    Operating {focusedAsset.operatingDurationHours.toLocaleString()}h ·{' '}
                    {focusedAsset.historicalFaultsCount} historical faults · Maintained{' '}
                    {focusedAsset.daysSinceMaintenance}d ago
                  </div>
                </div>

                {/* Risk, Uncertainty & RUL Tiles */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Heuristic Risk</div>
                    <div className="font-mono tabular-nums text-lg font-semibold text-slate-100">
                      {focusedAsset.heuristicRiskScorePct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Uncertainty Band</div>
                    <div className="font-mono tabular-nums text-lg font-semibold text-amber-300">
                      ±{focusedAsset.uncertaintyMarginPct}%
                    </div>
                  </div>
                  <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Est. RUL</div>
                    <div className="font-mono tabular-nums text-lg font-semibold text-slate-100">
                      {focusedAsset.estimatedRulHours}h
                    </div>
                  </div>
                </div>

                {/* Historical Condition & Sensor Trends Chart */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      12-Hour Condition & Vibration History
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      Confidence: {focusedAsset.confidenceLabel}
                    </span>
                  </div>
                  <div className="h-44 w-full bg-[#080D1A] border border-slate-800 rounded-lg p-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={focusedAsset.historicalReadings}
                        margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis
                          dataKey="label"
                          stroke="#64748B"
                          tick={{ fill: '#94A3B8', fontSize: 10 }}
                          tickLine={false}
                        />
                        <YAxis
                          yAxisId="left"
                          domain={[30, 100]}
                          stroke="#64748B"
                          tick={{ fill: '#94A3B8', fontSize: 10 }}
                          tickLine={false}
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          domain={[0, 8]}
                          stroke="#64748B"
                          tick={{ fill: '#94A3B8', fontSize: 10 }}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#080E1C',
                            borderColor: '#334155',
                            borderRadius: '8px',
                            fontSize: '11px',
                            color: '#E2E8F0',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="conditionScore"
                          name="Condition (%)"
                          stroke="#38BDF8"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="vibrationMmS"
                          name="Vibration (mm/s)"
                          stroke="#F59E0B"
                          strokeWidth={2}
                          dot={{ r: 2 }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Live Simulated Sensor Readings */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-200">
                    Simulated Sensor Readings
                  </div>
                  <div className="space-y-2">
                    {focusedAsset.sensors.map((sen) => (
                      <div
                        key={sen.sensorId}
                        className="bg-[#080D1A] border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-200 font-medium truncate">
                            {sen.metricName}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Normal: {sen.normalRange} · {sen.lastUpdatedLabel}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`font-mono tabular-nums font-semibold ${
                              sen.status === 'missing'
                                ? 'text-rose-400'
                                : sen.isAbnormal
                                  ? 'text-amber-300'
                                  : 'text-emerald-300'
                            }`}
                          >
                            {sen.value === null ? 'MISSING' : `${sen.value} ${sen.unit}`}
                          </div>
                          <div className="text-[10px] uppercase tracking-wide text-slate-400">
                            {sen.status}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Contributing Factors */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-200">
                    Main Contributing Factors
                  </div>
                  {focusedAsset.contributingFactors.map((cf, i) => (
                    <div key={i} className="space-y-1">
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <span className="text-slate-300 leading-snug">{cf.factor}</span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                          {cf.contributionPct}%
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">{cf.reading}</div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-500"
                          style={{ width: `${cf.contributionPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Maintenance History */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                    <History className="w-3.5 h-3.5 text-slate-400" />
                    <span>Maintenance History</span>
                  </div>
                  <div className="space-y-1.5">
                    {focusedAsset.maintenanceHistory.map((log) => (
                      <div
                        key={log.id}
                        className="bg-[#080D1A] border border-slate-800 rounded-lg px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-200">{log.workType}</span>
                          <span className="font-mono text-slate-400">
                            {log.dateLabel} · {log.outcome}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{log.summary}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-2.5 text-[11px] text-slate-400 flex items-start gap-2">
                  <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{focusedAsset.epistemicNote}</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (focusedAsset.associatedConnectionId) {
                      setSelectedAsset({
                        type: 'connection',
                        id: focusedAsset.associatedConnectionId,
                      });
                    } else if (focusedAsset.associatedTrainId) {
                      setSelectedAsset({
                        type: 'train',
                        id: focusedAsset.associatedTrainId,
                      });
                    } else {
                      setSelectedAsset({
                        type: 'station',
                        id: focusedAsset.associatedStationId,
                      });
                    }
                    setActiveModule('twin');
                  }}
                  className="w-full py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
                >
                  Locate Associated Asset in Digital Twin
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ANOMALY DETECTION */}
      {activeTab === 'anomalies' && (
        <AnomalyDetectionPanel
          anomalies={infrastructureAnomalies}
          onInspectAsset={handleInspectAssetFromAnomaly}
        />
      )}

      {/* TAB 3: DISRUPTION FORECAST & MAINTENANCE */}
      {activeTab === 'forecast_maintenance' && (
        <DisruptionForecastMaintenancePanel
          forecasts={disruptionForecasts}
          recommendations={maintenanceRecommendations}
          onApproveMaintenance={updateMaintenanceApproval}
          onTestInDisruptionSimulator={openInDisruptionSimulator}
        />
      )}

      {/* TAB 4: METROMIND COPILOT & MODEL VALIDATION */}
      {activeTab === 'copilot_validation' && (
        <MetroMindCopilotPanel
          exchanges={copilotExchanges}
          onAskCopilot={askCopilot}
          validation={modelValidation}
        />
      )}
    </div>
  );
};
