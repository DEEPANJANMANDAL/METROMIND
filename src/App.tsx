import React, { Suspense, lazy, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ConfirmModal } from './components/ConfirmModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { SparkleBackdrop } from './components/SparkleBackdrop';
import { ToastViewport } from './components/ToastViewport';
import { TopBar } from './components/TopBar';
import { MetroProvider, useMetro } from './context/MetroContext';
import { UiFeedbackProvider } from './context/UiFeedbackContext';
import { NavigationModule } from './types/metro';

const ExecutiveDashboard = lazy(() =>
  import('./components/modules/ExecutiveDashboard').then((m) => ({
    default: m.ExecutiveDashboard,
  }))
);
const NetworkDigitalTwin = lazy(() =>
  import('./components/modules/NetworkDigitalTwin').then((m) => ({
    default: m.NetworkDigitalTwin,
  }))
);
const PredictiveIntelligence = lazy(() =>
  import('./components/modules/PredictiveIntelligence').then((m) => ({
    default: m.PredictiveIntelligence,
  }))
);
const PassengerFlowView = lazy(() =>
  import('./components/modules/PassengerFlowView').then((m) => ({
    default: m.PassengerFlowView,
  }))
);
const DisruptionSimulatorView = lazy(() =>
  import('./components/modules/DisruptionSimulatorView').then((m) => ({
    default: m.DisruptionSimulatorView,
  }))
);
const OptimizationView = lazy(() =>
  import('./components/modules/OptimizationView').then((m) => ({
    default: m.OptimizationView,
  }))
);
const AiAssistantView = lazy(() =>
  import('./components/modules/AiAssistantView').then((m) => ({
    default: m.AiAssistantView,
  }))
);
const AnalyticsView = lazy(() =>
  import('./components/modules/AnalyticsView').then((m) => ({
    default: m.AnalyticsView,
  }))
);
const ReportsScenariosView = lazy(() =>
  import('./components/modules/ReportsScenariosView').then((m) => ({
    default: m.ReportsScenariosView,
  }))
);
const DemoPresentationView = lazy(() =>
  import('./components/modules/DemoPresentationView').then((m) => ({
    default: m.DemoPresentationView,
  }))
);

const ModuleLoadingFallback: React.FC = () => (
  <div
    role="status"
    aria-label="Loading module"
    className="min-h-[360px] rounded-2xl border border-slate-800/80 bg-[#0F1729]/70 flex items-center justify-center"
  >
    <div className="flex items-center gap-3 text-xs text-slate-400">
      <span className="w-4 h-4 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
      <span>Loading operations view...</span>
    </div>
  </div>
);

const CommandWorkspace: React.FC = () => {
  const { activeModule, setActiveModule } = useMetro();
  const [showLanding, setShowLanding] = useState(true);

  const handleEnterConsole = (targetModule: NavigationModule) => {
    setActiveModule(targetModule);
    setShowLanding(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="relative min-h-screen bg-[#070614]">
      <SparkleBackdrop />
      <AnimatePresence mode="wait">
        {showLanding ? (
          <motion.div
            key="landing"
            className="relative z-10"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <LandingPage onEnterConsole={handleEnterConsole} />
          </motion.div>
        ) : (
          <motion.div
            key="console"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 min-h-screen text-violet-50 flex"
          >
            <Sidebar onOpenLanding={() => setShowLanding(true)} />
            <div className="flex-1 min-w-0 flex flex-col">
              <TopBar />
              <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto overflow-x-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeModule}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <Suspense fallback={<ModuleLoadingFallback />}>
                      {activeModule === 'overview' && <ExecutiveDashboard />}
                      {activeModule === 'twin' && <NetworkDigitalTwin />}
                      {activeModule === 'predictive' && <PredictiveIntelligence />}
                      {activeModule === 'passengers' && <PassengerFlowView />}
                      {activeModule === 'disruptions' && <DisruptionSimulatorView />}
                      {activeModule === 'optimization' && <OptimizationView />}
                      {activeModule === 'assistant' && <AiAssistantView />}
                      {activeModule === 'analytics' && <AnalyticsView />}
                      {activeModule === 'reports' && <ReportsScenariosView />}
                      {activeModule === 'demo' && <DemoPresentationView />}
                    </Suspense>
                  </motion.div>
                </AnimatePresence>
              </main>
            </div>
            <NotificationDrawer />
            <SettingsModal />
            <ConfirmModal />
            <ToastViewport />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <UiFeedbackProvider>
          <MetroProvider>
            <CommandWorkspace />
          </MetroProvider>
        </UiFeedbackProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
