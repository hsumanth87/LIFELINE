import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('LIFELINE ErrorBoundary caught:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070D19] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0E1729] border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-semibold text-white">Application Recovery</h1>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Something interrupted the current view. If you are in an immediate emergency, dial{' '}
              <a href="tel:911" className="text-red-400 underline font-semibold">
                911
              </a>{' '}
              directly using your phone.
            </p>
            <p className="text-xs font-mono text-slate-400 bg-[#070D19] p-3 rounded-xl border border-slate-800 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload LIFELINE
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
