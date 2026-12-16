import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class StudioErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ReferenceCut AI runtime error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#0B0C10] text-[#F1F3F8] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#12141B] border border-[#262A38] p-6 space-y-4">
            <h1 className="text-lg font-bold text-white">ReferenceCut AI</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Something interrupted rendering in this view. Reload the studio to recover safely.
            </p>
            <p className="text-xs font-mono text-amber-300 bg-[#0B0C10] border border-[#262A38] rounded-lg p-3 break-words">
              {this.state.error.message || 'Unexpected application error'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StudioErrorBoundary>
    <App />
  </StudioErrorBoundary>,
);
