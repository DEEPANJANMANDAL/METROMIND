import React from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  GitBranch,
  TrainFront,
  Wrench,
  XCircle,
} from 'lucide-react';
import { DisruptionInput } from '../../../engine/disruptionEngine';
import {
  AssetDisruptionForecast,
  MaintenanceApprovalStatus,
  MaintenanceRecommendation,
} from '../../../types/metro';
import { StatusLabel } from '../../StatusText';

interface Props {
  forecasts: AssetDisruptionForecast[];
  recommendations: MaintenanceRecommendation[];
  onApproveMaintenance: (recId: string, status: MaintenanceApprovalStatus) => void;
  onTestInDisruptionSimulator: (input: DisruptionInput) => void;
}

function ApprovalBadge({ status }: { status: MaintenanceApprovalStatus }) {
  switch (status) {
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 bg-emerald-950/40 border border-emerald-500/40 px-2 py-0.5 rounded whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          Approved
        </span>
      );
    case 'dispatched':
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 bg-sky-950/40 border border-sky-500/40 px-2 py-0.5 rounded whitespace-nowrap">
          <Wrench className="w-3 h-3" />
          Crew Dispatched
        </span>
      );
    case 'deferred':
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-slate-900 border border-slate-700 px-2 py-0.5 rounded whitespace-nowrap">
          <XCircle className="w-3 h-3" />
          Deferred
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 bg-amber-950/40 border border-amber-500/40 px-2 py-0.5 rounded whitespace-nowrap">
          <Clock3 className="w-3 h-3" />
          Pending Human Approval
        </span>
      );
  }
}

export const DisruptionForecastMaintenancePanel: React.FC<Props> = ({
  forecasts,
  recommendations,
  onApproveMaintenance,
  onTestInDisruptionSimulator,
}) => {
  return (
    <div className="space-y-6">
      {/* Live Simulation Disruption Forecasting */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-amber-400" />
              Disruption Forecasting (Linked to Live Simulation)
            </h2>
            <p className="text-xs text-slate-400">
              Maps flagged infrastructure assets to live active trains, waiting passengers, and graph-hop downstream spillover
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {forecasts.length} elevated-risk forecasts
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {forecasts.map((fc) => (
            <div
              key={fc.assetId}
              className="bg-[#080D1A] border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-400">
                        {fc.assetCode}
                      </span>
                      <span className="font-mono tabular-nums text-xs text-slate-300">
                        Heuristic Risk {fc.riskScorePct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-sm font-medium text-slate-100 mt-0.5">{fc.assetName}</div>
                    <div className="text-xs text-slate-400">
                      Associated Location: <span className="text-slate-200">{fc.targetName}</span>
                    </div>
                  </div>
                  <StatusLabel status={fc.riskCategory} context="risk" />
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{fc.operationalConsequence}</p>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-[#0F172A] border border-slate-800/80 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-400">Passenger Impact</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-rose-300 mt-0.5">
                      ~{fc.estimatedAffectedPassengers.toLocaleString()} pax
                    </div>
                  </div>
                  <div className="bg-[#0F172A] border border-slate-800/80 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-400">Downstream Reach</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-amber-300 mt-0.5">
                      {fc.downstreamStationCount} stations
                    </div>
                  </div>
                  <div className="bg-[#0F172A] border border-slate-800/80 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-400">Max Est. Delay</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                      +{fc.projectedMaxDelayMin.toFixed(1)} min
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 text-slate-400">
                    <TrainFront className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Potentially Affected Trains:</span>
                    <span className="font-mono text-slate-200">
                      {fc.affectedTrainCodes.length > 0
                        ? fc.affectedTrainCodes.length > 4
                          ? `${fc.affectedTrainCodes.slice(0, 4).join(', ')} (+${fc.affectedTrainCodes.length - 4} more)`
                          : fc.affectedTrainCodes.join(', ')
                        : 'No consists currently in block'}
                    </span>
                  </div>
                  {fc.downstreamStationNames.length > 0 && (
                    <div className="text-slate-400">
                      Downstream Spillover:{' '}
                      <span className="text-slate-200">{fc.downstreamStationNames.join(' → ')}</span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onTestInDisruptionSimulator({
                    targetType: fc.targetType,
                    targetId: fc.targetId,
                    failureMode: fc.suggestedFailureMode,
                    severity: fc.suggestedSeverity,
                    durationMin: fc.suggestedSeverity === 3 ? 45 : 30,
                  })
                }
                className="w-full py-2 px-3 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-xs font-medium text-indigo-200 transition-colors whitespace-nowrap"
              >
                Test Escalation in Disruption Simulator
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Predictive Maintenance Queue with Human Operator Approval */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-400" />
              Predictive Maintenance Recommendations (Human-in-the-Loop)
            </h2>
            <p className="text-xs text-slate-400">
              All automated recommendations remain advisory until explicitly approved or dispatched by a human control-center operator
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-amber-300">
            {recommendations.filter((r) => r.approvalStatus === 'pending').length} pending sign-off
          </span>
        </div>

        <div className="space-y-3">
          {recommendations.map((rec) => (
            <div
              key={rec.id}
              className="bg-[#080D1A] border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                    {rec.priority}
                  </span>
                  <span className="text-xs font-semibold text-indigo-300">{rec.actionType}</span>
                  <span className="text-xs text-slate-400 font-mono">· {rec.assetCode}</span>
                  <ApprovalBadge status={rec.approvalStatus} />
                </div>
                <div className="text-sm font-medium text-slate-100">{rec.assetName}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{rec.explanation}</p>
                <div className="text-xs text-emerald-300/90">
                  Operational Rationale: {rec.expectedOperationalBenefit}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onApproveMaintenance(rec.id, 'approved')}
                  aria-label={`Approve ${rec.actionType} for ${rec.assetCode}`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    rec.approvalStatus === 'approved'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-900/60'
                  }`}
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => onApproveMaintenance(rec.id, 'dispatched')}
                  aria-label={`Dispatch crew for ${rec.assetCode}`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    rec.approvalStatus === 'dispatched'
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-950/50 border border-sky-500/40 text-sky-200 hover:bg-sky-900/60'
                  }`}
                >
                  Dispatch Crew
                </button>
                <button
                  type="button"
                  onClick={() => onApproveMaintenance(rec.id, 'deferred')}
                  aria-label={`Defer ${rec.actionType} for ${rec.assetCode}`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    rec.approvalStatus === 'deferred'
                      ? 'bg-slate-700 text-white'
                      : 'bg-[#0F172A] border border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Defer
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
