import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMetro } from '../../context/MetroContext';
import { computeLinePerformanceBreakdown } from '../../engine/analyticsEngine';

export const AnalyticsView: React.FC = () => {
  const { lines, stations, trains, metrics, appliedStrategyIds } = useMetro();

  const lineData = useMemo(
    () => computeLinePerformanceBreakdown(lines, stations, trains),
    [lines, stations, trains]
  );

  const waitDeltaPct =
    metrics.baselineWaitTimeMin > 0
      ? Math.round(
          ((metrics.baselineWaitTimeMin - metrics.avgWaitTimeMin) /
            metrics.baselineWaitTimeMin) *
            1000
        ) / 10
      : 0;

  return (
    <div className="space-y-6">
      {/* Before vs After Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Wait Time Reduction</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-emerald-400">
            {waitDeltaPct > 0 ? `-${waitDeltaPct}%` : '0.0%'}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {metrics.avgWaitTimeMin.toFixed(2)}m vs {metrics.baselineWaitTimeMin.toFixed(2)}m base
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Active Strategies</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-indigo-300">
            {appliedStrategyIds.length}
          </div>
          <div className="text-xs text-slate-400">Applied adaptive levers</div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Network On-Time Rate</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            {metrics.onTimePerformancePct.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-400">≤ 90s headway tolerance</div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">System Throughput</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
            {metrics.throughputPerHour.toLocaleString()}
          </div>
          <div className="text-xs text-slate-400">passengers / hour</div>
        </div>
      </div>

      {/* Line-by-Line Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Line On-Time Performance & Consist Load (%)
            </h2>
            <p className="text-xs text-slate-400">
              Comparison of schedule adherence versus onboard capacity utilization per corridor
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lineData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="lineCode" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080D1A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#E2E8F0',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="onTimePct" name="On-Time (%)" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="avgTrainLoadPct"
                  name="Train Load (%)"
                  fill="#818CF8"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Average Consist Delay by Line (seconds)
            </h2>
            <p className="text-xs text-slate-400">
              Real-time cumulative schedule drift across active rolling stock sets
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lineData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="lineCode" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080D1A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#E2E8F0',
                  }}
                />
                <Bar dataKey="avgDelaySec" name="Avg Delay (sec)" radius={[4, 4, 0, 0]}>
                  {lineData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Line Breakdown Table */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Corridor Efficiency Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B1120]">
                <th className="py-2.5 px-4">Line</th>
                <th className="py-2.5 px-4 text-right">Headway</th>
                <th className="py-2.5 px-4 text-right">Avg Delay</th>
                <th className="py-2.5 px-4 text-right">On-Time</th>
                <th className="py-2.5 px-4 text-right">Train Load</th>
                <th className="py-2.5 px-4 text-right">Platform Waiting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {lineData.map((row) => (
                <tr key={row.lineId} className="hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-medium text-slate-200 flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: row.color }}
                    />
                    <span>
                      {row.lineCode} · {row.lineName}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                    {row.headwayMin.toFixed(1)} min
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-300">
                    +{row.avgDelaySec}s
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                    {row.onTimePct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                    {row.avgTrainLoadPct}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                    {row.waitingPax.toLocaleString()} pax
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
