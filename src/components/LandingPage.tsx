import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Cpu,
  MessageSquare,
  Network,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Zap,
} from 'lucide-react';
import heroMetroArrival from '../assets/images/hero_metro_arrival_1798099617607.jpg';
import metroTunnelCorridor from '../assets/images/metro_tunnel_corridor_1798099619793.jpg';
import metroControlCenter from '../assets/images/metro_control_center_1798099620984.jpg';
import metroConcoursePlatform from '../assets/images/metro_concourse_platform_1798099619298.jpg';
import { useMetro } from '../context/MetroContext';
import { NavigationModule } from '../types/metro';

interface LandingPageProps {
  onEnterConsole: (module: NavigationModule) => void;
}

const CAPABILITY_ITEMS: {
  index: string;
  title: string;
  description: string;
  module: NavigationModule;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    index: '01',
    title: 'Interactive Digital Twin',
    description:
      'Inspect all 13 stations, 7 interchanges, 4 rail corridors, and live consist movement with closed-track turnbacks.',
    module: 'twin',
    Icon: Network,
  },
  {
    index: '02',
    title: 'Predictive Risk & Maintenance',
    description:
      'Monitor subsystem wear, abnormal sensor drift, missing-reading uncertainty margins, and human-approved inspections.',
    module: 'predictive',
    Icon: Cpu,
  },
  {
    index: '03',
    title: 'Crowd & Flow Forecasting',
    description:
      'Track arrivals, boarding clearance, cross-line transfers, and congestion tiers across adjustable demand windows.',
    module: 'passengers',
    Icon: Users,
  },
  {
    index: '04',
    title: 'Cascading Incident Replay',
    description:
      'Simulate single or simultaneous faults, trace multi-hop delay ripples, and replay root-cause recovery timelines.',
    module: 'disruptions',
    Icon: Zap,
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterConsole }) => {
  const { metrics, stations, lines, whatIfResult, modelValidation } = useMetro();
  const prefersReduced = useReducedMotion();
  const [sequenceKey, setSequenceKey] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const markImageFailed = (id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const totalPax = metrics.totalPassengersWaiting + metrics.totalPassengersOnboard;
  const interchangeCount = stations.filter((s) => s.isInterchange).length;
  const easeOutExpo: [number, number, number, number] = [0.16, 1, 0.3, 1];

  return (
    <div className="min-h-screen bg-[#040914] text-slate-100 overflow-x-clip">
      {/* Clean 3-Zone Top Bar */}
      <header className="fixed top-0 inset-x-0 z-40 h-16 px-5 sm:px-8 lg:px-12 bg-[#040914]/75 backdrop-blur-md border-b border-slate-800/60 flex items-center justify-between gap-8">
        <a
          href="#hero"
          className="font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
        >
          MetroMind AI
        </a>

        <nav
          aria-label="Landing Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
        >
          <a
            href="#control-center"
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Control Center
          </a>
          <a
            href="#network-intelligence"
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Network
          </a>
          <a
            href="#capabilities"
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Capabilities
          </a>
          <button
            type="button"
            onClick={() => onEnterConsole('assistant')}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            AI Assistant
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => onEnterConsole('overview')}
            className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-[#040914] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Launch Dashboard
          </button>
        </div>
      </header>

      {/* CINEMATIC HERO WITH PROGRESSIVE STATION ILLUMINATION & TRAIN APPROACH */}
      <section
        id="hero"
        key={sequenceKey}
        className="relative min-h-[100svh] flex items-center pt-16 overflow-hidden bg-[#02060F]"
      >
        {/* Layer 1: Dark screen reveal -> Underground metro station & blue/white arriving train */}
        <motion.div
          className="absolute inset-0 z-0"
          initial={prefersReduced ? { opacity: 1, scale: 1 } : { opacity: 0.08, scale: 1.09 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: prefersReduced ? 0 : 2.1, ease: easeOutExpo }}
        >
          {failedImages.hero ? (
            <div
              aria-hidden="true"
              className="w-full h-full bg-gradient-to-br from-[#061224] via-[#0B1D36] to-[#040914]"
            />
          ) : (
            <img
              src={heroMetroArrival}
              alt="Blue and white commuter metro train arriving at a cyan-lit underground station platform"
              referrerPolicy="no-referrer"
              onError={() => markImageFailed('hero')}
              className="w-full h-full object-cover object-center"
            />
          )}
        </motion.div>

        {/* Layer 2: Progressive station overhead light illumination pulse */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              background:
                'radial-gradient(ellipse 75% 45% at 55% 18%, rgba(34,211,238,0.28), rgba(59,130,246,0.12) 45%, transparent 78%)',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.35, 0.15, 0.85, 0.6] }}
            transition={{ duration: 1.85, times: [0, 0.25, 0.4, 0.72, 1], ease: 'easeOut' }}
          />
        )}

        {/* Layer 3: Simulated train headlight & motion-blur reflection sweep decelerating near platform */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[68%] z-[2] mix-blend-screen"
            style={{
              background:
                'linear-gradient(105deg, transparent 0%, rgba(56,189,248,0.06) 35%, rgba(34,211,238,0.28) 54%, rgba(255,255,255,0.22) 60%, transparent 78%)',
              filter: 'blur(18px)',
            }}
            initial={{ x: '-95%', opacity: 0.9 }}
            animate={{ x: '135%', opacity: [0.2, 0.95, 0.55, 0] }}
            transition={{ duration: 2.35, delay: 0.35, ease: [0.18, 0.86, 0.26, 1] }}
          />
        )}

        {/* Layer 4: Subtle dark navy horizontal motion-streak lines mimicking platform speed */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[22%] left-0 right-0 h-px z-[2] bg-gradient-to-r from-transparent via-cyan-300/65 to-transparent"
            initial={{ scaleX: 0.2, x: '-35%', opacity: 0 }}
            animate={{ scaleX: 1, x: '25%', opacity: [0, 0.85, 0] }}
            transition={{ duration: 1.9, delay: 0.45, ease: easeOutExpo }}
          />
        )}

        {/* Measured readability scrim (>=4.5:1 contrast across hero copy) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-r from-[#040914]/95 via-[#040914]/72 to-[#040914]/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-[#040914] via-transparent to-[#040914]/55"
        />

        {/* Hero Typography & Actions */}
        <div className="relative z-10 w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24">
          <div className="max-w-2xl space-y-6">
            <motion.div
              className="flex items-center gap-3 text-xs font-medium text-cyan-300 tracking-wide"
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.65, delay: prefersReduced ? 0 : 0.85, ease: easeOutExpo }}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>MetroMind AI</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-300">Simulated Meridian Urban Rail</span>
            </motion.div>

            <motion.h1
              className="font-display font-bold tracking-tight text-slate-50 leading-[1.06] uppercase"
              style={{ fontSize: 'clamp(2.35rem, 5vw, 4.4rem)' }}
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.78, delay: prefersReduced ? 0 : 1.05, ease: easeOutExpo }}
            >
              Intelligence Behind Every Journey.
            </motion.h1>

            <motion.p
              className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl"
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.72, delay: prefersReduced ? 0 : 1.25, ease: easeOutExpo }}
            >
              An intelligent transportation ecosystem powered by predictive analytics, real-time insights and AI-driven metro operations.
            </motion.p>

            <motion.div
              className="flex flex-wrap items-center gap-3 pt-2"
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.65, delay: prefersReduced ? 0 : 1.45, ease: easeOutExpo }}
            >
              <button
                type="button"
                onClick={() => onEnterConsole('overview')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#040914] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>Launch Live Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onEnterConsole('twin')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-900/70 hover:bg-slate-800/80 border border-slate-600/80 text-slate-100 text-sm font-medium backdrop-blur-sm transition-colors whitespace-nowrap"
              >
                <Network className="w-4 h-4 text-cyan-300" />
                <span>Explore Metro Network</span>
              </button>
              <button
                type="button"
                onClick={() => setSequenceKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-3 text-xs font-medium text-slate-300 hover:text-cyan-300 transition-colors whitespace-nowrap"
                title="Replay cinematic train arrival sequence"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Arrival</span>
              </button>
            </motion.div>

            {/* Quiet simulated live summary metrics anchored below hero actions */}
            <motion.div
              className="pt-8 grid grid-cols-2 sm:grid-cols-4 gap-6 border-t border-slate-800/80"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: prefersReduced ? 0 : 0.7, delay: prefersReduced ? 0 : 1.65 }}
            >
              <div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-slate-50">
                  {stations.length}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Stations · {interchangeCount} hubs
                </div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-cyan-300">
                  {metrics.activeTrains}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Active consists ({lines.length} lines)
                </div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-slate-50">
                  {totalPax.toLocaleString()}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Simulated passengers
                </div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-emerald-400">
                  {metrics.networkAvailabilityPct.toFixed(1)}%
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Corridor availability
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 01: OPERATIONS CONTROL CENTER */}
      <section
        id="control-center"
        className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 lg:py-28 border-t border-slate-800/70"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <motion.div
            className="lg:col-span-5 flex flex-col justify-between space-y-6"
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, ease: easeOutExpo }}
          >
            <div className="space-y-4">
              <div className="text-xs font-medium text-cyan-400">01. Operations Control Center</div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-slate-50 tracking-tight leading-tight">
                Real-time visibility across every station, signal block, and train consist.
              </h2>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                MetroMind AI models a self-contained urban rail network using deterministic simulation ticks. Controllers monitor passenger buildup, evaluate cascading faults before they spread, and test adaptive dispatch plans side-by-side against fixed timetables.
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-800/80 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-400">Current avg passenger wait</span>
                <span className="font-mono tabular-nums font-semibold text-slate-100">
                  {metrics.avgWaitTimeMin.toFixed(2)} min
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-400">Synthetic classifier F1 (held-out)</span>
                <span className="font-mono tabular-nums font-semibold text-cyan-300">
                  {(modelValidation.f1Score * 100).toFixed(1)}%
                </span>
              </div>
              {whatIfResult && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400">Adaptive wait delta (multi-disruption)</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-400">
                    {whatIfResult.improvements.waitTimeChangePct > 0
                      ? `−${whatIfResult.improvements.waitTimeChangePct}%`
                      : `${whatIfResult.improvements.waitTimeChangePct}%`}
                  </span>
                </div>
              )}
              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => onEnterConsole('overview')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <span>Open Operations Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-slate-800/90 min-h-[300px] bg-[#080E1C]"
            initial={prefersReduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.98 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.7, ease: easeOutExpo }}
          >
            {failedImages.control ? (
              <div
                aria-hidden="true"
                className="w-full h-full min-h-[300px] bg-gradient-to-br from-[#0B1B33] via-[#081224] to-[#040914]"
              />
            ) : (
              <img
                src={metroControlCenter}
                alt="Modern underground rail operations control center displaying abstract transit corridors"
                referrerPolicy="no-referrer"
                onError={() => markImageFailed('control')}
                className="w-full h-full object-cover object-center"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#040914]/85 via-transparent to-transparent"
            />
            <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>Meridian Urban Rail Control Environment</span>
              <span className="font-mono text-slate-400">Simulated Telemetry Model</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 02: ASYMMETRIC PHOTOGRAPHY SHOWCASE */}
      <section
        id="network-intelligence"
        className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 pb-20 lg:pb-28"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-slate-800/90 min-h-[280px] bg-[#080E1C] group">
            {failedImages.tunnel ? (
              <div
                aria-hidden="true"
                className="w-full h-full min-h-[280px] bg-gradient-to-br from-[#0A1F33] via-[#071326] to-[#040914]"
              />
            ) : (
              <img
                src={metroTunnelCorridor}
                alt="Modern electric metro train moving through a cyan-lit curved underground tunnel"
                referrerPolicy="no-referrer"
                onError={() => markImageFailed('tunnel')}
                className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#040914]/90 via-[#040914]/30 to-transparent"
            />
            <div className="absolute bottom-5 left-5 right-5 space-y-2">
              <div className="text-xs font-medium text-cyan-300">02. Corridor Safety & Disruption Physics</div>
              <h3 className="font-display text-xl sm:text-2xl font-semibold text-slate-50">
                Multi-hop delay propagation with closed-track protection
              </h3>
              <button
                type="button"
                onClick={() => onEnterConsole('disruptions')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-cyan-300 transition-colors"
              >
                <span>Open Disruption Simulator</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-800/90 min-h-[280px] bg-[#080E1C] group">
            {failedImages.concourse ? (
              <div
                aria-hidden="true"
                className="w-full h-full min-h-[280px] bg-gradient-to-br from-[#0D1E35] via-[#081224] to-[#040914]"
              />
            ) : (
              <img
                src={metroConcoursePlatform}
                alt="Minimalist modern underground metro station platform with glass screen doors and cyan lighting"
                referrerPolicy="no-referrer"
                onError={() => markImageFailed('concourse')}
                className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#040914]/90 via-[#040914]/35 to-transparent"
            />
            <div className="absolute bottom-5 left-5 right-5 space-y-2">
              <div className="text-xs font-medium text-cyan-300">03. Passenger Flow Experience</div>
              <h3 className="font-display text-xl font-semibold text-slate-50">
                Platform crowding, metering & interchange transfer balance
              </h3>
              <button
                type="button"
                onClick={() => onEnterConsole('passengers')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-cyan-300 transition-colors"
              >
                <span>Inspect Crowd Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 03: NUMBERED CORE CAPABILITIES */}
      <section
        id="capabilities"
        className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 border-t border-slate-800/70"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-medium text-cyan-400">Platform Architecture</div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
              Built for predictive transit decisions from end to end.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onEnterConsole('assistant')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 hover:border-cyan-500/60 text-xs font-medium text-slate-200 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Ask AI Metro Assistant</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8 border-t border-slate-800/80 pt-8">
          {CAPABILITY_ITEMS.map(({ index, title, description, module, Icon }) => (
            <button
              key={index}
              type="button"
              onClick={() => onEnterConsole(module)}
              className="group text-left flex items-start gap-5 pb-8 border-b border-slate-800/70 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-[#0B1325] border border-slate-800 group-hover:border-cyan-500/50 flex items-center justify-center shrink-0 transition-colors">
                <Icon className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-500">{index}.</span>
                  <h3 className="font-display text-base font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors">
                    {title}
                  </h3>
                </div>
                <p className="text-sm text-slate-400 leading-relaxed">{description}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Optimization Action Banner */}
        <div className="mt-14 bg-[#0B1325] border border-slate-800/90 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Decision-support simulation only</span>
              <span aria-hidden="true">·</span>
              <span>Human controller approval required</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-50">
              Compare Fixed Timetables Against Adaptive Dispatch Plans
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Run reproducible multi-disruption stress tests with identical seeds and demand to measure waiting time, platform crowding, throughput, and honest operational trade-offs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onEnterConsole('optimization')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#040914] text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Open Optimization Lab</span>
            </button>
            <button
              type="button"
              onClick={() => onEnterConsole('demo')}
              className="px-4 py-2.5 rounded-xl border border-slate-700 hover:border-slate-500 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              Guided Demo
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-800/80 py-10 px-5 sm:px-8 lg:px-12">
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="space-y-1">
            <div className="font-display text-sm font-semibold text-slate-200">MetroMind AI</div>
            <p>
              Simulated Meridian Urban Rail environment · Not connected to live railway sensors or operational hardware.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onEnterConsole('overview')} className="hover:text-slate-200 transition-colors">
              Dashboard
            </button>
            <button type="button" onClick={() => onEnterConsole('twin')} className="hover:text-slate-200 transition-colors">
              Network Map
            </button>
            <button type="button" onClick={() => onEnterConsole('analytics')} className="hover:text-slate-200 transition-colors">
              Analytics
            </button>
            <button type="button" onClick={() => onEnterConsole('assistant')} className="hover:text-slate-200 transition-colors">
              AI Assistant
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
