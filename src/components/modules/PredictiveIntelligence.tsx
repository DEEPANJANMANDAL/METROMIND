import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMetro } from '../../context/MetroContext';
import { AssetStatus } from '../../types/metro';
import { StatusLabel } from '../StatusText';

export const PredictiveIntelligence: React.FC = () => {
  const { predictions, setSelectedAsset, setActiveModule, settings } = useMetro();
  const [typeFilter, setTypeFilter] = useState<'all' | 'station' | 'connection'>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | AssetStatus>('all');
  const [focusedId, setFocusedId] = useState<string>(predictions[0]?.assetId ?? '');

  const filtered = useMemo(() => {
    return predictions.filter((p) => {
      if (typeFilter !== 'all' && p.assetType !== typeFilter) return false;
      if (riskFilter !== 'all' && p.riskTier !== riskFilter) return false;
      return true;
    });
  }, [predictions, typeFilter, riskFilter]);

  const focusedAsset =
    predictions.find((p) => p.assetId === focusedId) ?? filtered[0] ?? predictions[0];

  const chartData = predictions.slice(0, 10).map((p) => ({
    code: p.assetCode,
    prob: p.failureProbabilityPct,
    tier: p.riskTier,
  }));

  const highCount = predictions.filter(
    (p) => p.failureProbabilityPct >= settings.riskAlertThresholdPct
  ).length;

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-400">
            Multi-factor logistic hazard model · Threshold {settings.riskAlertThresholdPct}%
          </div>
          <div className="text-sm font-medium text-slate-200 font-mono tabular-nums">
            {highCount} assets above alert threshold · {predictions.length} monitored subsystems
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#080D1A] border border-slate-800 rounded-lg p-1 gap-1">
            {(
              [
                { id: 'all', label: 'All Assets' },
                { id: 'station', label: 'Stations' },
                { id: 'connection', label: 'Corridors' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  typeFilter === t.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by risk tier"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'all' | AssetStatus)}
            className="h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-800 text-xs font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">All Risk Tiers</option>
            <option value="critical">Critical</option>
            <option value="high">High Risk</option>
            <option value="elevated">Elevated</option>
            <option value="nominal">Nominal</option>
          </select>
        </div>
      </div>

      {/* Top Chart + Focused Asset Diagnostic Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Top 10 Highest Failure Probability Assets (%)
            </h2>
            <p className="text-xs text-slate-400">
              Derived from track wear, signal block integrity, vibration mm/s, thermal load & maintenance interval
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="code"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickLine={false}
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
                <Bar dataKey="prob" name="Failure Prob (%)" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, idx) => (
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

        {/* Selected Asset Hazard Attribution */}
        {focusedAsset && (
          <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-indigo-400">
                  {focusedAsset.assetType.toUpperCase()} · {focusedAsset.assetCode}
                </span>
                <StatusLabel status={focusedAsset.riskTier} context="risk" />
              </div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                {focusedAsset.assetName}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Failure Risk</div>
                  <div className="font-mono tabular-nums text-xl font-semibold text-slate-100">
                    {focusedAsset.failureProbabilityPct}%
                  </div>
                </div>
                <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Estimated RUL</div>
                  <div className="font-mono tabular-nums text-xl font-semibold text-slate-100">
                    {focusedAsset.estimatedRulHours}h
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="text-xs font-medium text-slate-300">Hazard Factor Attribution</div>
                {focusedAsset.contributingFactors.map((cf, i) => (
                  <div key={i} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">{cf.factor}</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {cf.contributionPct}% · {cf.reading}
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500"
                        style={{ width: `${cf.contributionPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3 text-xs text-slate-300 leading-relaxed">
                <span className="font-medium text-slate-100">Recommended Action: </span>
                {focusedAsset.recommendedAction}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedAsset({ type: focusedAsset.assetType, id: focusedAsset.assetId });
                setActiveModule('twin');
              }}
              className="w-full py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
            >
              Locate Asset in Digital Twin
            </button>
          </div>
        )}
      </div>

      {/* Full Asset Telemetry Table */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Infrastructure Health & Predictive Risk Register
          </h2>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            Showing {filtered.length} assets
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B1120]">
                <th className="py-2.5 px-4">Asset</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Primary Driver</th>
                <th className="py-2.5 px-4 text-right">Failure Prob</th>
                <th className="py-2.5 px-4 text-right">Est. RUL</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filtered.map((item) => (
                <tr
                  key={item.assetId}
                  className={`hover:bg-slate-800/40 transition-colors ${
                    focusedAsset?.assetId === item.assetId ? 'bg-indigo-950/25' : ''
                  }`}
                >
                  <td className="py-2.5 px-4 font-medium text-slate-200">
                    {item.assetName}{' '}
                    <span className="font-mono text-slate-500 ml-1">{item.assetCode}</span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-400 capitalize">{item.assetType}</td>
                  <td className="py-2.5 px-4 text-slate-300">{item.primaryDriver}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-100">
                    {item.failureProbabilityPct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-300">
                    {item.estimatedRulHours}h
                  </td>
                  <td className="py-2.5 px-4">
                    <StatusLabel status={item.riskTier} context="risk" />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setFocusedId(item.assetId)}
                      className="text-indigo-400 hover:text-indigo-300 font-medium"
                    >
                      Analyze
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
