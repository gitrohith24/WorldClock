import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  title?: string;
  fallbackMessage?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('WorldClock ErrorBoundary caught:', error, info);
    }
  }

  public componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      this.props.resetKey !== undefined &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  private handleGoHome = (): void => {
    this.setState({ hasError: false, error: null });
    window.location.assign('/');
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const {
      title = 'Something went wrong in this module',
      fallbackMessage = 'An unexpected rendering error occurred. You can retry loading this view or return to the Dashboard.',
      compact = false,
    } = this.props;

    return (
      <div
        role="alert"
        className={`wc-card flex flex-col items-center justify-center text-center ${
          compact ? 'min-h-[380px] p-6' : 'mx-auto my-12 max-w-xl p-8'
        }`}
        style={{ borderColor: 'var(--status-warning)' }}
      >
        <div
          className="flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: 'var(--status-warning-soft)',
            color: 'var(--status-warning)',
          }}
        >
          <AlertTriangle className="h-6 w-6" />
        </div>

        <h2
          className="mt-4 text-lg font-extrabold"
          style={{ color: 'var(--text-primary)' }}
        >
          {title}
        </h2>

        <p
          className="mt-2 max-w-md text-xs leading-relaxed sm:text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          {fallbackMessage}
        </p>

        {this.state.error?.message && (
          <pre
            className="wc-elevated mt-4 max-w-full overflow-x-auto px-3 py-2 text-left font-mono text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            {this.state.error.message}
          </pre>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={this.handleRetry}
            className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>

          {!compact && (
            <button
              type="button"
              onClick={this.handleGoHome}
              className="wc-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <Home className="h-3.5 w-3.5" />
              Back to Dashboard
            </button>
          )}
        </div>
      </div>
    );
  }
}