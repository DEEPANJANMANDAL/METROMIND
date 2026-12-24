import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Radio, ShieldAlert, TrendingDown, WifiOff } from 'lucide-react';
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
import { ANOMALY_TYPE_LABELS } from '../../../engine/predictiveEngine';
import { AnomalyCategory, InfrastructureAnomaly } from '../../../types/metro';

interface Props {
  anomalies: InfrastructureAnomaly[];
  onInspectAsset: (assetId: string) => void;
}

const ANOMALY_FILTERS: { id: 'all' | AnomalyCategory; label: string }[] = [
  { id: 'all', label: 'All Anomalies' },
  { id: 'sudden_change', label: 'Sudden Change' },
  { id: 'gradual_deterioration', label: 'Gradual Deterioration' },
  { id: 'unusual_pattern', label: 'Unusual Pattern' },
  { id: 'missing_reading', label: 'Missing Reading' },
  { id: 'delayed_update', label: 'Delayed Update' },
];

function AnomalyIcon({ type }: { type: AnomalyCategory }) {
  switch (type) {
    case 'missing_reading':
      return <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />;
    case 'delayed_update':
      return <Clock className="w-4 h-4 text-amber-400 shrink-0" />;
    case 'sudden_change':
      return <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />;
    case 'gradual_deterioration':
      return <TrendingDown className="w-4 h-4 text-orange-400 shrink-0" />;
    case 'unusual_pattern':
      return <Radio className="w-4 h-4 text-yellow-400 shrink-0" />;
  }
}

export const AnomalyDetectionPanel: React.FC<Props> = ({ anomalies, onInspectAsset }) => {
  const [filterType, setFilterType] = useState<'all' | AnomalyCategory>('all');

  const filtered = useMemo(() => {
    if (filterType === 'all') return anomalies;
    return anomalies.filter((a) => a.anomalyType === filterType);
  }, [anomalies, filterType]);

  // Anomaly Timeline by historical reading bucket (T-11h .. Now)
  const timelineData = useMemo(() => {
    const buckets = Array.from({ length: 12 }, (_, idx) => ({
      label: idx === 11 ? 'Now' : `T-${11 - idx}h`,
      critical: 0,
      warning: 0,
      total: 0,
    }));

    for (const anom of anomalies) {
      const idx = Math.max(0, Math.min(11, anom.readingIndex));
      if (anom.severity === 'critical') buckets[idx].critical += 1;
      else buckets[idx].warning += 1;
      buckets[idx].total += 1;
    }

    return buckets;
  }, [anomalies]);

  const SHORT_TAXONOMY_LABELS: Record<AnomalyCategory, string> = {
    sudden_change: 'Sudden Change',
    gradual_deterioration: 'Gradual Drift',
    unusual_pattern: 'Unusual Pattern',
    missing_reading: 'Missing Reading',
    delayed_update: 'Delayed Update',
  };

  const categoryBreakdown = useMemo(() => {
    return (Object.keys(ANOMALY_TYPE_LABELS) as AnomalyCategory[]).map((cat) => ({
      category: cat,
      label: SHORT_TAXONOMY_LABELS[cat],
      count: anomalies.filter((a) => a.anomalyType === cat).length,
    }));
  }, [anomalies]);

  return (
    <div className="space-y-6">
      {/* Anomaly Category Summary & Timeline */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                12-Hour Telemetry Anomaly Timeline
              </h2>
              <p className="text-xs text-slate-400">
                Distribution of sudden changes, gradual drift, oscillatory patterns, missing packets, and delayed polling
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-300">
              {anomalies.length} flagged events
            </span>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timelineData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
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
                <Bar dataKey="critical" stackId="a" name="Critical Anomalies" fill="#EF4444" />
                <Bar
                  dataKey="warning"
                  stackId="a"
                  name="Warning Anomalies"
                  fill="#F59E0B"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Anomaly Taxonomy Coverage
            </h2>
            <p className="text-xs text-slate-400">
              Active detections across all 5 diagnostic categories
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={122}
                  stroke="#64748B"
                  tick={{ fill: '#CBD5E1', fontSize: 11 }}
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
                <Bar dataKey="count" name="Flagged Readings" radius={[0, 4, 4, 0]}>
                  {categoryBreakdown.map((item, idx) => (
                    <Cell
                      key={item.category}
                      fill={idx % 2 === 0 ? '#6366F1' : '#38BDF8'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filter Bar + Detailed Anomaly Cards */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Flagged Abnormal Readings & Diagnostic Explanations
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {ANOMALY_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filterType === f.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-[#080D1A] border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No anomalies detected for the selected filter category.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((anom) => (
              <div
                key={anom.id}
                className={`bg-[#080D1A] border rounded-xl p-4 space-y-3 ${
                  anom.severity === 'critical'
                    ? 'border-rose-500/40'
                    : 'border-amber-500/30'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AnomalyIcon type={anom.anomalyType} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-indigo-400">
                          {anom.assetCode}
                        </span>
                        <span className="text-xs font-semibold text-slate-100">
                          {anom.anomalyLabel}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {anom.assetName}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 uppercase tracking-wide ${
                      anom.severity === 'critical'
                        ? 'text-rose-300 border-rose-500/40 bg-rose-950/30'
                        : 'text-amber-300 border-amber-500/40 bg-amber-950/30'
                    }`}
                  >
                    {anom.severity} · {anom.detectedAtLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[#0F172A] border border-slate-800/80 rounded-lg p-3">
                  <div>
                    <div className="text-[11px] text-slate-400">Observed Abnormal Reading</div>
                    <div className="font-mono tabular-nums text-rose-300 font-medium mt-0.5">
                      {anom.abnormalValue}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Expected Baseline</div>
                    <div className="font-mono tabular-nums text-slate-300 mt-0.5">
                      {anom.baselineExpected}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{anom.explanation}</p>

                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-800/70">
                  <span className="text-[11px] text-slate-400 truncate">
                    Check: {anom.recommendedCheck}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInspectAsset(anom.assetId)}
                    className="text-xs font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap shrink-0"
                  >
                    Inspect Asset Telemetry
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
