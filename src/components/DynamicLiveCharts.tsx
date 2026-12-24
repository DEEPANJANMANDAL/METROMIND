import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Activity, Radio } from 'lucide-react';
import { LinePerformanceBreakdown } from '../engine/analyticsEngine';

interface StreamSample {
  id: number;
  label: string;
  load: number;
  flow: number;
  wait: number;
}

interface LiveMovingTelemetryChartProps {
  baseLoadPct: number;
  baseWaitMin: number;
  throughputPerHour: number;
  height?: number;
  title?: string;
}

const MAX_POINTS = 22;

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX.toFixed(1)} ${prev.y.toFixed(1)}, ${midX.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

export const LiveMovingTelemetryChart: React.FC<LiveMovingTelemetryChartProps> = ({
  baseLoadPct,
  baseWaitMin,
  throughputPerHour,
  height = 220,
  title = 'Live Load & Flow Stream',
}) => {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState(0);
  const [samples, setSamples] = useState<StreamSample[]>(() => {
    const list: StreamSample[] = [];
    for (let i = 0; i < MAX_POINTS; i++) {
      const waveA = Math.sin(i * 0.55) * 6 + Math.cos(i * 0.25) * 3.5;
      const waveB = Math.cos(i * 0.48) * 7 + Math.sin(i * 0.32) * 4;
      const waveC = Math.sin(i * 0.4 + 1.1) * 10;
      list.push({
        id: i,
        label: `-${(MAX_POINTS - 1 - i) * 2}s`,
        load: Math.max(15, Math.min(96, baseLoadPct + waveA)),
        flow: Math.max(20, Math.min(96, baseLoadPct * 0.9 + 6 + waveB)),
        wait: Math.max(12, Math.min(92, baseWaitMin * 16 + waveC)),
      });
    }
    return list;
  });

  useEffect(() => {
    if (prefersReduced) return;
    const timer = window.setInterval(() => {
      setPhase((prev) => {
        const next = prev + 1;
        setSamples((curr) => {
          const idx = curr[curr.length - 1].id + 1;
          const nextLoad = Math.max(
            14,
            Math.min(
              96,
              baseLoadPct + Math.sin(idx * 0.55) * 7 + Math.cos(idx * 0.27) * 4
            )
          );
          const nextFlow = Math.max(
            18,
            Math.min(
              97,
              baseLoadPct * 0.92 + 7 + Math.cos(idx * 0.48) * 8 + Math.sin(idx * 0.31) * 3.5
            )
          );
          const nextWait = Math.max(
            12,
            Math.min(92, baseWaitMin * 15.5 + Math.sin(idx * 0.44 + 0.9) * 9)
          );
          return [
            ...curr.slice(1),
            { id: idx, label: 'Now', load: nextLoad, flow: nextFlow, wait: nextWait },
          ];
        });
        return next;
      });
    }, 1150);
    return () => window.clearInterval(timer);
  }, [baseLoadPct, baseWaitMin, prefersReduced]);

  const W = 640;
  const H = 200;
  const padX = 14;
  const padY = 18;

  const { loadPath, flowPath, waitPath, loadArea, flowArea, lastLoad, lastFlow, lastWait } =
    useMemo(() => {
      const toPts = (getter: (s: StreamSample) => number) =>
        samples.map((s, i) => ({
          x: padX + (i / (MAX_POINTS - 1)) * (W - padX * 2),
          y: padY + (1 - getter(s) / 100) * (H - padY * 2),
        }));

      const lPts = toPts((s) => s.load);
      const fPts = toPts((s) => s.flow);
      const wPts = toPts((s) => s.wait);
      const lLine = buildSmoothPath(lPts);
      const fLine = buildSmoothPath(fPts);
      const wLine = buildSmoothPath(wPts);
      const baseLine = H - padY;

      return {
        loadPath: lLine,
        flowPath: fLine,
        waitPath: wLine,
        loadArea: `${lLine} L ${lPts[lPts.length - 1].x.toFixed(1)} ${baseLine} L ${lPts[0].x.toFixed(1)} ${baseLine} Z`,
        flowArea: `${fLine} L ${fPts[fPts.length - 1].x.toFixed(1)} ${baseLine} L ${fPts[0].x.toFixed(1)} ${baseLine} Z`,
        lastLoad: lPts[lPts.length - 1],
        lastFlow: fPts[fPts.length - 1],
        lastWait: wPts[wPts.length - 1],
      };
    }, [samples]);

  const currentLoadVal = Math.round(samples[samples.length - 1]?.load ?? baseLoadPct);
  const currentFlowVal = Math.round(
    throughputPerHour * (0.94 + Math.sin(phase * 0.4) * 0.05)
  );

  return (
    <div className="bg-[#12102B]/90 border border-violet-500/25 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="w-4 h-4 text-teal-300 shrink-0 animate-pulse" />
          <h3 className="font-display text-sm font-semibold text-amber-200 truncate">
            {title}
          </h3>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
          <span className="text-teal-300">{currentLoadVal}% load</span>
          <span className="text-amber-300">{currentFlowVal.toLocaleString()} pax/h</span>
        </div>
      </div>

      <div
        className="w-full bg-[#09081A]/90 border border-violet-500/20 rounded-xl overflow-hidden"
        style={{ height }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="w-full h-full block"
          role="img"
          aria-label="Live moving metro network load, passenger flow, and wait trend curves"
        >
          <defs>
            <linearGradient id="dynTealArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2DD4BF" stopOpacity={0.34} />
              <stop offset="100%" stopColor="#2DD4BF" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="dynAmberArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FBBF24" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#FBBF24" stopOpacity={0.01} />
            </linearGradient>
            <filter id="glowLine">
              <feGaussianBlur stdDeviation="2.2" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Horizontal reference grid */}
          {[0.25, 0.5, 0.75].map((pct) => (
            <line
              key={pct}
              x1={padX}
              y1={padY + pct * (H - padY * 2)}
              x2={W - padX}
              y2={padY + pct * (H - padY * 2)}
              stroke="rgba(167, 139, 250, 0.14)"
              strokeDasharray="4 6"
            />
          ))}

          {/* Areas */}
          <path d={flowArea} fill="url(#dynAmberArea)" />
          <path d={loadArea} fill="url(#dynTealArea)" />

          {/* Animated flowing lines */}
          <path
            d={waitPath}
            fill="none"
            stroke="#FB7185"
            strokeWidth={2}
            strokeDasharray="6 6"
            className="animated-dash"
            strokeLinecap="round"
            opacity={0.9}
          />
          <path
            d={flowPath}
            fill="none"
            stroke="#FBBF24"
            strokeWidth={2.4}
            strokeLinecap="round"
            filter="url(#glowLine)"
          />
          <path
            d={loadPath}
            fill="none"
            stroke="#2DD4BF"
            strokeWidth={2.8}
            strokeLinecap="round"
            filter="url(#glowLine)"
          />

          {/* Pulsing tracer heads */}
          {lastWait && (
            <circle cx={lastWait.x} cy={lastWait.y} r={3.5} fill="#FB7185" />
          )}
          {lastFlow && (
            <circle cx={lastFlow.x} cy={lastFlow.y} r={4} fill="#FBBF24" />
          )}
          {lastLoad && (
            <>
              <circle cx={lastLoad.x} cy={lastLoad.y} r={8} fill="#2DD4BF" fillOpacity={0.28} />
              <circle cx={lastLoad.x} cy={lastLoad.y} r={4.5} fill="#2DD4BF" stroke="#09081A" strokeWidth={1.5} />
            </>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-teal-300">
            <span className="w-2.5 h-0.5 rounded bg-teal-300" />
            Load
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="w-2.5 h-0.5 rounded bg-amber-300" />
            Flow
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-300">
            <span className="w-2.5 h-0.5 rounded bg-rose-300" />
            Wait
          </span>
        </div>
        <span className="text-violet-300/80 font-mono">Rolling stream</span>
      </div>
    </div>
  );
};

interface LiveCorridorPulseBarsProps {
  lines: LinePerformanceBreakdown[];
  title?: string;
}

const LINE_PALETTE = ['#2DD4BF', '#A78BFA', '#FBBF24', '#FB7185'];

export const LiveCorridorPulseBars: React.FC<LiveCorridorPulseBarsProps> = ({
  lines,
  title = 'Live Corridor Pulse',
}) => {
  const prefersReduced = useReducedMotion();
  const [pulseTick, setPulseTick] = useState(0);

  useEffect(() => {
    if (prefersReduced) return;
    const t = window.setInterval(() => setPulseTick((v) => v + 1), 1300);
    return () => window.clearInterval(t);
  }, [prefersReduced]);

  return (
    <div className="bg-[#12102B]/90 border border-amber-400/20 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-amber-300 shrink-0" />
          <h3 className="font-display text-sm font-semibold text-teal-200 truncate">
            {title}
          </h3>
        </div>
        <span className="text-[11px] font-mono text-violet-300/90">4 Lines</span>
      </div>

      <div className="space-y-3.5">
        {lines.map((line, idx) => {
          const swing = prefersReduced ? 0 : Math.sin(pulseTick * 0.9 + idx * 1.4) * 6;
          const pct = Math.max(12, Math.min(98, Math.round(line.avgTrainLoadPct + swing)));
          const color = LINE_PALETTE[idx % LINE_PALETTE.length];

          return (
            <div key={line.lineId} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-violet-100 truncate">
                  <span style={{ color }} className="font-mono font-semibold mr-1.5">
                    {line.lineCode}
                  </span>
                  {line.lineName}
                </span>
                <span className="font-mono tabular-nums text-amber-200 shrink-0">
                  {pct}%
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#09081A] rounded-full overflow-hidden border border-violet-500/15">
                <motion.div
                  className="h-full rounded-full"
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.75, ease: 'easeInOut' }}
                  style={{
                    background: `linear-gradient(90deg, ${color}, #FDE68A)`,
                    boxShadow: `0 0 10px ${color}66`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-violet-300/80 pt-1 border-t border-violet-500/15">
        <span>Avg OTP</span>
        <span className="font-mono text-emerald-300">
          {(
            lines.reduce((s, l) => s + l.onTimePct, 0) / Math.max(1, lines.length)
          ).toFixed(1)}
          %
        </span>
      </div>
    </div>
  );
};
