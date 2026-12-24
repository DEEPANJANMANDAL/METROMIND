import React from 'react';
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  MessageSquare,
  Network,
  SlidersHorizontal,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext';
import { NavigationModule } from '../types/metro';

const NAV_ITEMS: {
  id: NavigationModule;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'twin', label: 'Network Digital Twin', Icon: Network },
  { id: 'predictive', label: 'Predictive Intelligence', Icon: Cpu },
  { id: 'passengers', label: 'Passenger Flow', Icon: Users },
  { id: 'disruptions', label: 'Disruption Simulator', Icon: Zap },
  { id: 'optimization', label: 'Optimization', Icon: SlidersHorizontal },
  { id: 'assistant', label: 'AI Assistant', Icon: MessageSquare },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
  { id: 'reports', label: 'Reports & Scenarios', Icon: FileSpreadsheet },
  { id: 'demo', label: 'Demo & Architecture', Icon: Compass },
];

interface SidebarProps {
  onOpenLanding?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenLanding }) => {
  const {
    activeModule,
    setActiveModule,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    metrics,
  } = useMetro();

  const handleSelect = (id: NavigationModule) => {
    setActiveModule(id);
    setMobileNavOpen(false);
  };

  const navContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#0A1020] border-r border-slate-800/80 select-none">
      {/* Brand header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/70 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (onOpenLanding) {
              onOpenLanding();
              setMobileNavOpen(false);
            }
          }}
          className="flex items-center gap-3 min-w-0 text-left group"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/25 to-blue-600/30 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4 text-cyan-300" />
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-display font-semibold text-sm text-slate-50 tracking-tight truncate group-hover:text-cyan-300 transition-colors">
                MetroMind AI
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Rail Operations Platform
              </div>
            </div>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation items */}
      <nav aria-label="Primary Modules" className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeModule === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelect(id)}
              title={sidebarCollapsed && !isMobile ? label : undefined}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-cyan-500/18 to-blue-600/15 text-cyan-200 border border-cyan-400/35'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
              {(!sidebarCollapsed || isMobile) && (
                <span className="truncate">{label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom landing return & simulated network notice */}
      <div className="p-3 border-t border-slate-800/70 space-y-3">
        {onOpenLanding && (
          <button
            type="button"
            onClick={() => {
              onOpenLanding();
              setMobileNavOpen(false);
            }}
            title={sidebarCollapsed && !isMobile ? 'Return to Landing Experience' : undefined}
            className={`w-full flex items-center ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'gap-2.5 px-3'} py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-cyan-200 bg-[#080E1C] hover:bg-slate-800/70 border border-slate-800 transition-colors whitespace-nowrap`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
            {(!sidebarCollapsed || isMobile) && <span>Landing Experience</span>}
          </button>
        )}
        {(!sidebarCollapsed || isMobile) && (
          <div className="px-1 text-xs text-slate-400 space-y-1">
            <div className="font-medium text-slate-300">Simulated Environment</div>
            <div className="text-[11px] leading-relaxed text-slate-400">
              Meridian Urban Rail · 4 lines · 13 stations · {metrics.activeTrains} consists
            </div>
            <div className="text-[11px] text-slate-500">INVENTRA 2026 PS-04</div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            {navContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
