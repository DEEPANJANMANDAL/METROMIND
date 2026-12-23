import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { AssetStatus } from '../types/metro';

export const StatusLabel: React.FC<{ status: AssetStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  const config: Record<
    AssetStatus,
    { label: string; colorClass: string; Icon: React.FC<{ className?: string }> }
  > = {
    nominal: {
      label: 'Nominal',
      colorClass: 'text-emerald-400',
      Icon: CheckCircle2,
    },
    elevated: {
      label: 'Elevated',
      colorClass: 'text-sky-400',
      Icon: AlertCircle,
    },
    high: {
      label: 'High Risk',
      colorClass: 'text-amber-400',
      Icon: AlertTriangle,
    },
    critical: {
      label: 'Critical',
      colorClass: 'text-rose-400',
      Icon: ShieldAlert,
    },
  };

  const { label, colorClass, Icon } = config[status];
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
