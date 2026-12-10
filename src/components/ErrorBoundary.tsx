import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0a0b10] border border-white/10 rounded-2xl p-8 space-y-5">
            <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold tracking-tight">Unable to complete request</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                WORLDLY encountered a runtime or permission error while syncing with Firebase.
              </p>
              <pre className="text-xs font-mono-tabular bg-black/80 border border-white/10 rounded-xl p-3 text-slate-300 overflow-x-auto max-h-40">
                {this.state.errorMessage}
              </pre>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload WORLDLY
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
