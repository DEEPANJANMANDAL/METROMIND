import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('MetroMind AI ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060B16] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0F1729] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-semibold">MetroMind AI Runtime Notice</h1>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              The operations console encountered an unexpected issue while updating simulation or interface state. Reload to restore a clean operational session.
            </p>
            <div className="bg-[#080E1C] border border-slate-800 rounded-lg p-3 text-xs font-mono text-slate-400 break-words">
              {this.state.errorMessage.includes('JSON') || this.state.errorMessage.includes('Firestore')
                ? 'A data synchronization or storage format issue occurred. Local session defaults will be restored on reload.'
                : this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload Operations Console</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
