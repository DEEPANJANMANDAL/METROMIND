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
    <div className="flex flex-col h-full bg-[#0C0A1E]/92 backdrop-blur-md border-r border-violet-500/20 select-none">
      {/* Brand header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-violet-500/20 shrink-0">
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
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400/25 via-rose-400/20 to-teal-400/25 border border-amber-400/45 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4 text-amber-300" />
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-aurora-title tracking-tight truncate">
                MetroMind AI
              </div>
              <div className="text-[11px] text-violet-300/75 truncate">
                Transit Command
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
                  ? 'bg-gradient-to-r from-amber-400/20 via-violet-500/20 to-teal-400/15 text-amber-200 border border-amber-400/40'
                  : 'text-violet-200/75 hover:text-teal-200 hover:bg-violet-500/15 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-violet-300/70'}`} />
              {(!sidebarCollapsed || isMobile) && (
                <span className="truncate">{label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom landing return */}
      <div className="p-3 border-t border-violet-500/20 space-y-2.5">
        {onOpenLanding && (
          <button
            type="button"
            onClick={() => {
              onOpenLanding();
              setMobileNavOpen(false);
            }}
            title={sidebarCollapsed && !isMobile ? 'Return to Launch Page' : undefined}
            className={`w-full flex items-center ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'gap-2.5 px-3'} py-2 rounded-lg text-xs font-medium text-teal-200 hover:text-amber-200 bg-[#141133] hover:bg-violet-500/20 border border-teal-400/30 transition-colors whitespace-nowrap`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0 text-teal-300" />
            {(!sidebarCollapsed || isMobile) && <span>Launch Page</span>}
          </button>
        )}
        {(!sidebarCollapsed || isMobile) && (
          <div className="px-1 text-[11px] text-violet-300/70 font-mono whitespace-nowrap">
            4 lines · 13 stn · {metrics.activeTrains} trains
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
