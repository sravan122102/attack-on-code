import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected runtime error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Attack on Code ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0E0B1E] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-[#F43F8E]/40 bg-[#171230] p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#F43F8E]">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h1 className="font-arcade text-lg">Arena Interrupted</h1>
            </div>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              Something went wrong while syncing with the Attack on Code server. You can reload to
              resume your session.
            </p>
            <div className="p-3 rounded-lg bg-[#0E0B1E] border border-[#2D2452] font-mono text-xs text-[#FDA4AF] break-words max-h-36 overflow-y-auto">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-[#F43F8E] to-[#8B5CF6] text-white text-xs font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Arena</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
