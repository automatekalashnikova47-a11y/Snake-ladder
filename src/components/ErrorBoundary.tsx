import React from 'react';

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
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#0B0E14] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#161B22] p-6 ring-1 ring-white/15 flex flex-col gap-4">
            <h1
              className="text-2xl font-extrabold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Connection Interrupted
            </h1>
            <p className="text-sm text-slate-300 break-words">
              Something went wrong while syncing the game session. You can reload to return to the table.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-bold text-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
