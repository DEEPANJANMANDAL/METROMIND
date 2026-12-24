import React, { useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Cpu,
  FastForward,
  MessageSquare,
  Network,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Users,
  Zap,
} from 'lucide-react';
import heroMetroArrival from '../assets/images/hero_metro_arrival_1798099617607.jpg';
import metroTunnelCorridor from '../assets/images/metro_tunnel_corridor_1798099619793.jpg';
import metroControlCenter from '../assets/images/metro_control_center_1798099620984.jpg';
import metroConcoursePlatform from '../assets/images/metro_concourse_platform_1798099619298.jpg';
import { useMetro } from '../context/MetroContext';
import { computeLinePerformanceBreakdown } from '../engine/analyticsEngine';
import { NavigationModule } from '../types/metro';
import { AnimatedCounter } from './AnimatedCounter';
import { AppReviewSection } from './AppReviewSection';
import { LiveCorridorPulseBars, LiveMovingTelemetryChart } from './DynamicLiveCharts';

interface LandingPageProps {
  onEnterConsole: (module: NavigationModule) => void;
}

const CAPABILITY_ITEMS: {
  title: string;
  tagline: string;
  module: NavigationModule;
  accent: string;
  border: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    title: 'Digital Twin',
    tagline: '13 stations · live trains · route planner',
    module: 'twin',
    accent: 'text-teal-300',
    border: 'border-teal-400/25 hover:border-teal-300/60',
    Icon: Network,
  },
  {
    title: 'Predictive Risk',
    tagline: 'Asset wear & fault warnings',
    module: 'predictive',
    accent: 'text-amber-300',
    border: 'border-amber-400/25 hover:border-amber-300/60',
    Icon: Cpu,
  },
  {
    title: 'Crowd Flow',
    tagline: 'Peak queues & transfer load',
    module: 'passengers',
    accent: 'text-violet-300',
    border: 'border-violet-400/25 hover:border-violet-300/60',
    Icon: Users,
  },
  {
    title: 'Disruption Replay',
    tagline: 'Cascading faults & recovery',
    module: 'disruptions',
    accent: 'text-rose-300',
    border: 'border-rose-400/25 hover:border-rose-300/60',
    Icon: Zap,
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterConsole }) => {
  const {
    metrics,
    stations,
    lines,
    trains,
    isRunning,
    setIsRunning,
    advanceByInterval,
    modelValidation,
  } = useMetro();
  const prefersReduced = useReducedMotion();
  const [sequenceKey, setSequenceKey] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const heroRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 26, restDelta: 0.001 });

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroBgY = useTransform(heroScroll, [0, 1], ['0%', '18%']);
  const heroTextY = useTransform(heroScroll, [0, 1], ['0%', '10%']);

  const markImageFailed = (id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const lineBreakdown = useMemo(
    () => computeLinePerformanceBreakdown(lines, stations, trains),
    [lines, stations, trains]
  );

  const totalPax = metrics.totalPassengersWaiting + metrics.totalPassengersOnboard;
  const easeOutExpo: [number, number, number, number] = [0.16, 1, 0.3, 1];

  return (
    <div className="relative min-h-screen text-violet-50 overflow-x-clip">
      {/* Scroll progress ribbon */}
      <motion.div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[3px] z-50 origin-left bg-gradient-to-r from-teal-400 via-violet-400 to-amber-400"
        style={{ scaleX }}
      />

      {/* Minimal Top Bar */}
      <header className="fixed top-0 inset-x-0 z-40 h-16 px-5 sm:px-8 lg:px-12 bg-[#070614]/80 backdrop-blur-md border-b border-violet-500/20 flex items-center justify-between gap-6">
        <a
          href="#hero"
          className="font-display text-base font-bold tracking-tight text-aurora-title whitespace-nowrap shrink-0 flex items-center gap-2"
        >
          <Activity className="w-4 h-4 text-amber-300 shrink-0" />
          <span>MetroMind AI</span>
        </a>

        <nav
          aria-label="Landing Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-violet-200/85"
        >
          <a href="#live-dashboard" className="hover:text-teal-300 transition-colors whitespace-nowrap">
            Live Dashboard
          </a>
          <a href="#showcase" className="hover:text-amber-300 transition-colors whitespace-nowrap">
            Showcase
          </a>
          <a href="#capabilities" className="hover:text-violet-300 transition-colors whitespace-nowrap">
            Modules
          </a>
          <a href="#reviews" className="hover:text-rose-300 transition-colors whitespace-nowrap">
            Reviews
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => onEnterConsole('overview')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 hover:from-amber-300 hover:to-rose-300 text-[#090717] text-xs font-semibold transition-all whitespace-nowrap shrink-0 shadow-lg shadow-amber-500/15"
          >
            Full Workspace
          </button>
        </div>
      </header>

      {/* CINEMATIC PARALLAX HERO */}
      <section
        id="hero"
        ref={heroRef}
        key={sequenceKey}
        className="relative min-h-[92svh] flex items-center pt-16 overflow-hidden"
      >
        <motion.div
          className="absolute inset-0 z-0"
          style={prefersReduced ? undefined : { y: heroBgY }}
          initial={prefersReduced ? { opacity: 1, scale: 1 } : { opacity: 0.12, scale: 1.08 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: prefersReduced ? 0 : 1.7, ease: easeOutExpo }}
        >
          {failedImages.hero ? (
            <div className="w-full h-full bg-gradient-to-br from-[#140F33] via-[#0B1730] to-[#070614]" />
          ) : (
            <img
              src={heroMetroArrival}
              alt="Blue and white commuter metro train arriving at a modern underground platform"
              referrerPolicy="no-referrer"
              onError={() => markImageFailed('hero')}
              className="w-full h-full object-cover object-center"
            />
          )}
        </motion.div>

        {/* Warm + Teal atmospheric shimmer */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[68%] z-[2] mix-blend-screen"
            style={{
              background:
                'linear-gradient(105deg, transparent 0%, rgba(167,139,250,0.08) 34%, rgba(45,212,191,0.28) 54%, rgba(251,191,36,0.22) 62%, transparent 80%)',
              filter: 'blur(20px)',
            }}
            initial={{ x: '-95%', opacity: 0.9 }}
            animate={{ x: '135%', opacity: [0.2, 0.95, 0.4, 0] }}
            transition={{ duration: 2.3, delay: 0.3, ease: [0.18, 0.86, 0.26, 1] }}
          />
        )}

        {/* Scrims blending hero into midnight-plum sparkle canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-r from-[#070614]/94 via-[#0B0920]/70 to-[#070614]/28"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-[#070614] via-transparent to-[#070614]/50"
        />

        {/* Crisp, decluttered Hero Content */}
        <motion.div
          style={prefersReduced ? undefined : { y: heroTextY }}
          className="relative z-10 w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24"
        >
          <div className="max-w-2xl space-y-6">
            <motion.h1
              className="font-display font-bold tracking-tight leading-[1.05] uppercase text-slate-50"
              style={{ fontSize: 'clamp(2.5rem, 5.4vw, 4.6rem)' }}
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.25, ease: easeOutExpo }}
            >
              Smarter <span className="text-aurora-title">Metro</span> Operations.
            </motion.h1>

            <motion.p
              className="text-base sm:text-xl text-teal-100/85 max-w-lg font-medium"
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.45, ease: easeOutExpo }}
            >
              Live digital twin, moving analytics, and predictive alerts.
            </motion.p>

            <motion.div
              className="flex flex-wrap items-center gap-3 pt-1"
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.6, ease: easeOutExpo }}
            >
              <a
                href="#live-dashboard"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 hover:from-amber-300 hover:to-rose-300 text-[#090717] text-sm font-semibold transition-all whitespace-nowrap shadow-lg shadow-amber-500/20"
              >
                <span>View Live Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => onEnterConsole('twin')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-violet-600/25 hover:bg-violet-500/35 border border-violet-400/45 text-violet-100 text-sm font-medium backdrop-blur-sm transition-colors whitespace-nowrap"
              >
                <Network className="w-4 h-4 text-teal-300" />
                <span>Explore Map</span>
              </button>
              <button
                type="button"
                onClick={() => setSequenceKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-3 text-xs font-medium text-amber-200/85 hover:text-amber-200 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* EMBEDDED LIVE DASHBOARD ON THE LAUNCH PAGE */}
      <section
        id="live-dashboard"
        className="relative z-10 scroll-mt-20 max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-14 lg:py-20"
      >
        <motion.div
          initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.65, ease: easeOutExpo }}
          className="space-y-6"
        >
          {/* Section Header + Live Sim Controls */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-teal-300">Live Operations Preview</div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-slate-50 tracking-tight">
                Real-Time <span className="text-aurora-teal-violet">Dashboard</span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsRunning(!isRunning)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap ${
                  isRunning
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 hover:bg-rose-500/30'
                    : 'bg-teal-400/20 border-teal-300/50 text-teal-200 hover:bg-teal-400/30'
                }`}
              >
                {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isRunning ? 'Pause' : 'Start Live'}</span>
              </button>
              <button
                type="button"
                onClick={() => advanceByInterval(2)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600/25 hover:bg-violet-500/35 border border-violet-400/40 text-violet-100 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <FastForward className="w-3.5 h-3.5 text-amber-300" />
                <span>+2m</span>
              </button>
              <button
                type="button"
                onClick={() => onEnterConsole('overview')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-rose-400 text-[#090717] text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap"
              >
                <span>Open Full Console</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 4 Vibrant KPI Boxes */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#12102B]/90 border border-teal-400/25 rounded-2xl p-5 backdrop-blur-md">
              <div className="text-xs font-medium text-teal-300">Stations</div>
              <div className="font-mono tabular-nums text-3xl font-bold text-slate-50 mt-1">
                <AnimatedCounter value={stations.length} duration={600} />
              </div>
              <div className="text-xs text-teal-200/70 mt-1">{lines.length} active lines</div>
            </div>

            <div className="bg-[#12102B]/90 border border-amber-400/25 rounded-2xl p-5 backdrop-blur-md">
              <div className="text-xs font-medium text-amber-300">Active Trains</div>
              <div className="font-mono tabular-nums text-3xl font-bold text-amber-200 mt-1">
                <AnimatedCounter value={metrics.activeTrains} duration={600} />
              </div>
              <div className="text-xs text-amber-200/70 mt-1">
                {metrics.onTimePerformancePct.toFixed(0)}% on time
              </div>
            </div>

            <div className="bg-[#12102B]/90 border border-violet-400/25 rounded-2xl p-5 backdrop-blur-md">
              <div className="text-xs font-medium text-violet-300">Passengers</div>
              <div className="font-mono tabular-nums text-3xl font-bold text-violet-100 mt-1">
                <AnimatedCounter value={totalPax} duration={700} />
              </div>
              <div className="text-xs text-violet-200/70 mt-1">
                Avg wait {metrics.avgWaitTimeMin.toFixed(1)}m
              </div>
            </div>

            <div className="bg-[#12102B]/90 border border-rose-400/25 rounded-2xl p-5 backdrop-blur-md">
              <div className="text-xs font-medium text-rose-300">Availability</div>
              <div className="font-mono tabular-nums text-3xl font-bold text-emerald-300 mt-1">
                <AnimatedCounter value={metrics.networkAvailabilityPct} decimals={1} suffix="%" duration={600} />
              </div>
              <div className="text-xs text-rose-200/70 mt-1">
                F1 {(modelValidation.f1Score * 100).toFixed(0)}%
              </div>
            </div>
          </div>

          {/* Dynamic Moving Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-8">
              <LiveMovingTelemetryChart
                baseLoadPct={metrics.networkLoadPct}
                baseWaitMin={metrics.avgWaitTimeMin}
                throughputPerHour={metrics.throughputPerHour}
                height={230}
                title="Live Moving Load, Flow & Wait Stream"
              />
            </div>
            <div className="lg:col-span-4">
              <LiveCorridorPulseBars lines={lineBreakdown} title="Corridor Pulse" />
            </div>
          </div>
        </motion.div>
      </section>

      {/* VISUAL SHOWCASE (Minimal Text) */}
      <section
        id="showcase"
        className="relative z-10 scroll-mt-20 max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, ease: easeOutExpo }}
            className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-violet-400/25 min-h-[250px] bg-[#12102B] group"
          >
            {failedImages.control ? (
              <div className="w-full h-full bg-gradient-to-br from-[#1C1442] to-[#070614]" />
            ) : (
              <img
                src={metroControlCenter}
                alt="Metro operations control room"
                referrerPolicy="no-referrer"
                onError={() => markImageFailed('control')}
                className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070614]/92 via-[#070614]/25 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-amber-200">Control Center</h3>
              <button
                type="button"
                onClick={() => onEnterConsole('overview')}
                className="text-xs font-medium text-teal-300 hover:text-teal-200 inline-flex items-center gap-1"
              >
                Open <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: 0.08, ease: easeOutExpo }}
            className="lg:col-span-4 relative rounded-2xl overflow-hidden border border-teal-400/25 min-h-[250px] bg-[#12102B] group"
          >
            {failedImages.tunnel ? (
              <div className="w-full h-full bg-gradient-to-br from-[#0F2C38] to-[#070614]" />
            ) : (
              <img
                src={metroTunnelCorridor}
                alt="Metro train inside illuminated underground tunnel"
                referrerPolicy="no-referrer"
                onError={() => markImageFailed('tunnel')}
                className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070614]/92 via-[#070614]/25 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-teal-200">Disruption Lab</h3>
              <button
                type="button"
                onClick={() => onEnterConsole('disruptions')}
                className="text-xs font-medium text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
              >
                Simulate <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: 0.16, ease: easeOutExpo }}
            className="lg:col-span-3 relative rounded-2xl overflow-hidden border border-rose-400/25 min-h-[250px] bg-[#12102B] group"
          >
            {failedImages.concourse ? (
              <div className="w-full h-full bg-gradient-to-br from-[#30132C] to-[#070614]" />
            ) : (
              <img
                src={metroConcoursePlatform}
                alt="Modern underground metro platform"
                referrerPolicy="no-referrer"
                onError={() => markImageFailed('concourse')}
                className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070614]/92 via-[#070614]/25 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-rose-200">Crowd Flow</h3>
              <button
                type="button"
                onClick={() => onEnterConsole('passengers')}
                className="text-xs font-medium text-violet-200 hover:text-white inline-flex items-center gap-1"
              >
                Inspect <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* COMPACT MODULE LAUNCHER */}
      <section
        id="capabilities"
        className="relative z-10 scroll-mt-20 max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-16 border-t border-violet-500/20"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">
            Core <span className="text-aurora-title">Modules</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onEnterConsole('assistant')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600/25 hover:bg-violet-500/35 border border-violet-400/40 text-xs font-medium text-violet-100 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-teal-300" />
              <span>AI Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => onEnterConsole('optimization')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-400/20 hover:bg-teal-400/30 border border-teal-300/45 text-xs font-semibold text-teal-200 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Optimizer</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CAPABILITY_ITEMS.map(({ title, tagline, module, accent, border, Icon }, idx) => (
            <motion.button
              key={title}
              type="button"
              onClick={() => onEnterConsole(module)}
              initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: idx * 0.06 }}
              className={`group text-left bg-[#12102B]/90 border ${border} rounded-2xl p-5 space-y-3 backdrop-blur-md transition-all`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#0B0A1D] border border-violet-500/25 flex items-center justify-center">
                <Icon className={`w-5 h-5 ${accent}`} />
              </div>
              <div className="space-y-1">
                <h3 className={`font-display text-base font-bold ${accent} group-hover:text-white transition-colors`}>
                  {title}
                </h3>
                <p className="text-xs text-violet-200/75">{tagline}</p>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* INTERACTIVE APP REVIEW SECTION */}
      <AppReviewSection />

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-violet-500/20 py-8 px-5 sm:px-8 lg:px-12">
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-violet-300/75">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-aurora-title text-sm">MetroMind AI</span>
            <span>· Simulated urban rail model</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onEnterConsole('overview')} className="hover:text-teal-300 transition-colors">
              Dashboard
            </button>
            <button type="button" onClick={() => onEnterConsole('twin')} className="hover:text-amber-300 transition-colors">
              Map
            </button>
            <button type="button" onClick={() => onEnterConsole('analytics')} className="hover:text-violet-200 transition-colors">
              Analytics
            </button>
            <button type="button" onClick={() => onEnterConsole('assistant')} className="hover:text-rose-300 transition-colors">
              AI Assistant
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
