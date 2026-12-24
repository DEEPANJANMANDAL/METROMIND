import React, { useState } from 'react';
import {
  Bot,
  Calculator,
  CheckCircle2,
  FlaskConical,
  Info,
  Send,
  Sparkles,
} from 'lucide-react';
import { CopilotExchange, ModelValidationMetrics } from '../../../types/metro';

interface Props {
  exchanges: CopilotExchange[];
  onAskCopilot: (question: string) => Promise<void>;
  validation: ModelValidationMetrics;
}

const QUICK_PROMPTS = [
  'Which station currently has the highest congestion?',
  'Which infrastructure asset is at highest risk?',
  'Why is Station 5 experiencing delays?',
  'What happens if connection M1-03 becomes unavailable?',
  'Which stations will suffer downstream congestion?',
  'What is the best operational recommendation right now?',
];

export const MetroMindCopilotPanel: React.FC<Props> = ({
  exchanges,
  onAskCopilot,
  validation,
}) => {
  const [query, setQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setQuery('');
    try {
      await onAskCopilot(trimmed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* MetroMind Copilot Interactive Assistant */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
              <Bot className="w-4 h-4 text-indigo-400" />
              MetroMind Copilot — Grounded Operations Assistant
            </h2>
            <p className="text-xs text-slate-400">
              Separates authoritative calculated simulation results from optional Gemini AI operational narrative
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Zero-fabrication telemetry grounding
          </span>
        </div>

        {/* Quick Operational Queries */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => handleSubmit(prompt)}
              disabled={submitting}
              className="text-xs px-3 py-1.5 rounded-lg bg-[#080D1A] border border-slate-800 hover:border-indigo-500/50 text-slate-200 hover:text-white transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Query Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(query);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <label htmlFor="copilot-query-input" className="sr-only">
            Ask MetroMind Copilot an operational question
          </label>
          <input
            id="copilot-query-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about congestion, asset risk, station delays, corridor closures, or mitigation..."
            className="flex-1 h-10 px-3.5 rounded-lg bg-[#080D1A] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={!query.trim() || submitting}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Analyzing...' : 'Ask Copilot'}</span>
          </button>
        </form>

        {/* Copilot Responses */}
        {exchanges.length === 0 ? (
          <div className="bg-[#080D1A] border border-slate-800/80 rounded-xl p-6 text-center space-y-1.5">
            <div className="text-xs font-medium text-slate-200">
              Select a quick operational query above or ask a custom question.
            </div>
            <div className="text-[11px] text-slate-400">
              Every response first prints verified values calculated directly from live simulation state, followed by optional AI reasoning.
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {exchanges.map((ex) => (
              <div
                key={ex.id}
                className="bg-[#080D1A] border border-slate-800 rounded-xl p-4 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                  <div className="text-sm font-medium text-slate-100">“{ex.question}”</div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    Sim {ex.askedAtLabel}
                  </span>
                </div>

                {/* Section 1: Authoritative Calculated Facts */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Calculated Application Results (Live Engine Ground Truth)</span>
                  </div>
                  <div className="text-xs font-medium text-slate-100">{ex.calculated.headline}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {ex.calculated.facts.map((fact, idx) => (
                      <div
                        key={idx}
                        className="bg-[#0F172A] border border-slate-800 rounded-lg p-3 space-y-1"
                      >
                        <div className="text-[11px] text-slate-400">{fact.label}</div>
                        <div className="font-mono tabular-nums text-xs font-semibold text-slate-100">
                          {fact.value}
                        </div>
                        {fact.detail && (
                          <div className="text-[11px] text-slate-400 leading-snug">
                            {fact.detail}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-slate-300 bg-[#0F172A] border border-slate-800/80 rounded-lg p-3">
                    {ex.calculated.evidenceSummary}
                  </div>
                </div>

                {/* Section 2: Separated AI Explanation */}
                <div className="border-t border-slate-800/80 pt-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Gemini Operational Synthesis (Advisory Layer)</span>
                  </div>
                  {ex.aiStatus === 'loading' && (
                    <div className="text-xs text-slate-400">
                      Synthesizing operational guidance from calculated metrics...
                    </div>
                  )}
                  {ex.aiStatus === 'ready' && ex.aiExplanation && (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-200 leading-relaxed">{ex.aiExplanation}</p>
                      {ex.aiActionPlan.length > 0 && (
                        <ul className="space-y-1">
                          {ex.aiActionPlan.map((step, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-2 text-xs text-slate-300"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {(ex.aiStatus === 'unavailable' || ex.aiStatus === 'error') && (
                    <div className="flex items-start gap-2 text-xs text-slate-400 bg-slate-900/70 border border-slate-800 rounded-lg p-3">
                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        {ex.aiNotice ||
                          'AI narrative synthesis unavailable; calculated operational results above remain active and authoritative.'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Train/Test Validation & Epistemic Limitations Report */}
      <div className="bg-[#0F172A] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-sky-400" />
              Predictive Classifier Evaluation (Held-Out Synthetic Test Split)
            </h2>
            <p className="text-xs text-slate-400">{validation.modelType}</p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-300">
            Train: {validation.trainSamplesCount} · Held-Out Test: {validation.testSamplesCount}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
            <div className="text-[11px] text-slate-400">Precision</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-slate-100 mt-0.5">
              {(validation.precision * 100).toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
            <div className="text-[11px] text-slate-400">Recall</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-slate-100 mt-0.5">
              {(validation.recall * 100).toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
            <div className="text-[11px] text-slate-400">F1-Score</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-indigo-300 mt-0.5">
              {(validation.f1Score * 100).toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
            <div className="text-[11px] text-slate-400">False-Positive Rate</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-amber-300 mt-0.5">
              {(validation.falsePositiveRate * 100).toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
            <div className="text-[11px] text-slate-400">False-Negative Rate</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-rose-300 mt-0.5">
              {(validation.falseNegativeRate * 100).toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3">
            <div className="text-[11px] text-slate-400">Held-Out Confusion</div>
            <div className="font-mono tabular-nums text-xs text-slate-200 mt-1">
              TP {validation.truePositives} · FP {validation.falsePositives}
              <br />
              FN {validation.falseNegatives} · TN {validation.trueNegatives}
            </div>
          </div>
        </div>

        <div className="bg-amber-950/20 border border-amber-500/30 rounded-lg p-3 flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{validation.limitationsDisclosure}</span>
        </div>
      </div>
    </div>
  );
};
