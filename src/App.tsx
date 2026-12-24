import React from 'react';
import { ConfirmModal } from './components/ConfirmModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { ToastViewport } from './components/ToastViewport';
import { TopBar } from './components/TopBar';
import { WelcomeModal } from './components/WelcomeModal';
import { AnalyticsView } from './components/modules/AnalyticsView';
import { DemoPresentationView } from './components/modules/DemoPresentationView';
import { DisruptionSimulatorView } from './components/modules/DisruptionSimulatorView';
import { ExecutiveDashboard } from './components/modules/ExecutiveDashboard';
import { NetworkDigitalTwin } from './components/modules/NetworkDigitalTwin';
import { OptimizationView } from './components/modules/OptimizationView';
import { PassengerFlowView } from './components/modules/PassengerFlowView';
import { PredictiveIntelligence } from './components/modules/PredictiveIntelligence';
import { ReportsScenariosView } from './components/modules/ReportsScenariosView';
import { MetroProvider, useMetro } from './context/MetroContext';
import { UiFeedbackProvider } from './context/UiFeedbackContext';

const CommandWorkspace: React.FC = () => {
  const { activeModule } = useMetro();

  return (
    <div className="min-h-screen bg-[#060B16] text-slate-100 flex">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {activeModule === 'overview' && <ExecutiveDashboard />}
          {activeModule === 'twin' && <NetworkDigitalTwin />}
          {activeModule === 'predictive' && <PredictiveIntelligence />}
          {activeModule === 'passengers' && <PassengerFlowView />}
          {activeModule === 'disruptions' && <DisruptionSimulatorView />}
          {activeModule === 'optimization' && <OptimizationView />}
          {activeModule === 'analytics' && <AnalyticsView />}
          {activeModule === 'reports' && <ReportsScenariosView />}
          {activeModule === 'demo' && <DemoPresentationView />}
        </main>
      </div>
      <NotificationDrawer />
      <SettingsModal />
      <ConfirmModal />
      <ToastViewport />
      <WelcomeModal />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <UiFeedbackProvider>
        <MetroProvider>
          <CommandWorkspace />
        </MetroProvider>
      </UiFeedbackProvider>
    </ErrorBoundary>
  );
}
