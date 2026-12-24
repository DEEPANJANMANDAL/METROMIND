import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  MessageSquare,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { useMetro } from '../../context/MetroContext';

const SUGGESTED_QUESTIONS = [
  'Which stations have the highest congestion?',
  'Are there any active service disruptions?',
  'Which routes are experiencing delays?',
  'What are the predicted peak hours?',
  'What happens if connection M1-03 becomes unavailable?',
  'Which station should receive adaptive metering first?',
];

export const AiAssistantView: React.FC = () => {
  const {
    copilotExchanges,
    askCopilot,
    clearCopilotHistory,
    metrics,
    disruptions,
    setActiveModule,
  } = useMetro();
  const [input, setInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeDisruptionsCount = disruptions.filter((d) => d.active).length;

  const handleSubmit = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || submitting) return;
    setInput('');
    setSubmitting(true);
    try {
      await askCopilot(trimmed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Main Conversation Stream */}
      <div className="xl:col-span-8 bg-[#0F1729] border border-slate-800/90 rounded-2xl flex flex-col min-h-[600px] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
                AI Metro Operations & Passenger Assistant
              </h2>
              <p className="text-xs text-slate-400">
                Grounded in live simulated telemetry · Optional AI synthesis with verified local facts fallback
              </p>
            </div>
          </div>

          {copilotExchanges.length > 0 && (
            <button
              type="button"
              onClick={clearCopilotHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700/80 hover:border-slate-500 text-xs font-medium text-slate-300 hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>

        {/* Message List */}
        <div className="flex-1 p-5 space-y-5 overflow-y-auto max-h-[520px]">
          {copilotExchanges.length === 0 ? (
            <div className="py-10 max-w-xl mx-auto text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#080E1C] border border-slate-800 flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-base font-semibold text-slate-100">
                  Ask about routes, congestion, disruptions, or peak demand
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every answer displays verified calculations straight from the active simulation engine before appending optional AI narrative synthesis.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {SUGGESTED_QUESTIONS.slice(0, 4).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSubmit(q)}
                    className="px-3 py-2 rounded-lg bg-[#080E1C] hover:bg-slate-800/80 border border-slate-700/80 text-xs text-slate-200 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            [...copilotExchanges].reverse().map((ex) => (
              <motion.div
                key={ex.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-3"
              >
                {/* User Message */}
                <div className="flex items-start justify-end gap-2.5">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-600/25 border border-indigo-500/35 px-4 py-2.5 text-sm text-slate-100">
                    <div>{ex.question}</div>
                    <div className="text-[11px] font-mono text-indigo-300/80 mt-1 text-right">
                      {ex.askedAtLabel}
                    </div>
                  </div>
                  <div className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5 text-slate-300" />
                  </div>
                </div>

                {/* Assistant Response */}
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5 text-cyan-300" />
                  </div>
                  <div className="flex-1 min-w-0 max-w-[92%] rounded-2xl rounded-tl-sm bg-[#080E1C] border border-slate-800 p-4 space-y-3">
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-cyan-400">
                        Calculated Simulation Findings
                      </div>
                      <div className="text-sm font-semibold text-slate-100">
                        {ex.calculated.headline}
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {ex.calculated.evidenceSummary}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {ex.calculated.facts.map((f, idx) => (
                        <div
                          key={idx}
                          className="bg-[#0F1729] border border-slate-800/90 rounded-lg px-3 py-2"
                        >
                          <div className="text-[11px] text-slate-400">{f.label}</div>
                          <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                            {f.value}
                          </div>
                          {f.detail && (
                            <div className="text-[11px] text-slate-500 mt-0.5">{f.detail}</div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Optional AI Synthesis / Demonstration Mode Notice */}
                    <div className="pt-2 border-t border-slate-800/80 text-xs">
                      {ex.aiStatus === 'loading' && (
                        <div className="flex items-center gap-2 text-slate-400">
                          <span className="inline-flex gap-1" aria-label="Assistant typing">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce" />
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:120ms]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:240ms]" />
                          </span>
                          <span>Synthesizing operational guidance from calculated metrics...</span>
                        </div>
                      )}

                      {ex.aiStatus === 'ready' && ex.aiExplanation && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>AI Narrative Synthesis</span>
                          </div>
                          <p className="text-slate-200 leading-relaxed">{ex.aiExplanation}</p>
                          {ex.aiActionPlan.length > 0 && (
                            <ul className="space-y-1 text-slate-300 list-disc pl-4">
                              {ex.aiActionPlan.map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {(ex.aiStatus === 'unavailable' || ex.aiStatus === 'error') && (
                        <div className="flex items-start gap-2 text-amber-300/90">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Demonstration Mode: {ex.aiNotice || 'External AI synthesis is unavailable right now; verified calculated simulation metrics are shown above.'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(input);
          }}
          className="p-4 border-t border-slate-800/80 bg-[#0A1020] flex items-center gap-2.5"
        >
          <label htmlFor="assistant-chat-input" className="sr-only">
            Ask MetroMind AI Assistant
          </label>
          <input
            id="assistant-chat-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about congestion, delays, routes, disruptions, or peak hours..."
            className="flex-1 h-10 px-3.5 rounded-xl bg-[#080E1C] border border-slate-700/90 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
          <button
            type="submit"
            disabled={!input.trim() || submitting}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-[#040914] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>

      {/* Right Context & Suggested Prompts Rail */}
      <aside className="xl:col-span-4 space-y-5">
        <div className="bg-[#0F1729] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Suggested Questions
          </h3>
          <div className="space-y-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(q)}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#080E1C] hover:bg-slate-800/70 border border-slate-800 hover:border-cyan-500/40 text-xs text-slate-200 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#0F1729] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Active Simulation Snapshot
          </h3>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Sim Clock</span>
              <span className="font-mono tabular-nums text-slate-200">{metrics.timeLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Avg Wait Time</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {metrics.avgWaitTimeMin.toFixed(2)} min
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Active Disruptions</span>
              <span
                className={`font-mono tabular-nums ${
                  activeDisruptionsCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {activeDisruptionsCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">On-Time Performance</span>
              <span className="font-mono tabular-nums text-slate-200">
                {metrics.onTimePerformancePct.toFixed(1)}%
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800/80 flex gap-2">
            <button
              type="button"
              onClick={() => setActiveModule('twin')}
              className="flex-1 py-2 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors"
            >
              Network Map
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('disruptions')}
              className="flex-1 py-2 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors"
            >
              Disruptions
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
