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
        <div className="min-h-dvh w-full bg-[#F1F6FC] text-slate-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white p-6 border border-[#D7E3F4] shadow-[0_8px_0_#D7E3F4] flex flex-col gap-4">
            <h1
              className="text-2xl font-extrabold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Connection Interrupted
            </h1>
            <p className="text-sm text-slate-600 break-words">
              Something went wrong while syncing the game session. Reload to return to the arcade.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-bold text-sm shadow-[0_4px_0_#0044AA] cursor-pointer"
            >
              Reload Arcade
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
