import React from 'react';
import { AlertCircle, AlertTriangle, Ban, CheckCircle2, ShieldAlert } from 'lucide-react';
import { AssetStatus } from '../types/metro';

export const StatusLabel: React.FC<{
  status: AssetStatus;
  compact?: boolean;
  context?: 'operational' | 'risk';
}> = ({ status, compact = false, context = 'operational' }) => {
  const operationalLabels: Record<AssetStatus, string> = {
    nominal: 'Normal',
    elevated: 'Elevated',
    high: 'High Congestion',
    critical: 'Major Disruption',
    unavailable: 'Unavailable',
  };

  const riskLabels: Record<AssetStatus, string> = {
    nominal: 'Low Risk',
    elevated: 'Elevated Risk',
    high: 'High Risk',
    critical: 'Critical Risk',
    unavailable: 'Unavailable',
  };

  const config: Record<
    AssetStatus,
    { colorClass: string; Icon: React.FC<{ className?: string }> }
  > = {
    nominal: {
      colorClass: 'text-emerald-400',
      Icon: CheckCircle2,
    },
    elevated: {
      colorClass: 'text-yellow-400',
      Icon: AlertCircle,
    },
    high: {
      colorClass: 'text-orange-400',
      Icon: AlertTriangle,
    },
    critical: {
      colorClass: 'text-rose-400',
      Icon: ShieldAlert,
    },
    unavailable: {
      colorClass: 'text-slate-400',
      Icon: Ban,
    },
  };

  const { colorClass, Icon } = config[status] ?? config.nominal;
  const label = context === 'risk' ? riskLabels[status] : operationalLabels[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {!compact && <span>{label}</span>}
    </span>
  );
};

export function formatSpeed(kmh: number, unit: 'km/h' | 'mph'): string {
  if (unit === 'mph') {
    return `${Math.round(kmh * 0.621371)} mph`;
  }
  return `${Math.round(kmh)} km/h`;
}
