import * as React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[ErrorBoundary] ${error.name}: ${error.message}`, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div className="flex items-center justify-center min-h-[200px] p-6">
          <div className="text-center space-y-3 max-w-sm">
            <div className="mx-auto size-10 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center">
              <AlertTriangle className="size-5 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
                This section crashed
              </p>
              <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-1 font-mono">
                {this.state.error?.message || 'Unknown error'}
              </p>
            </div>
            <button
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all"
            >
              <RefreshCw className="size-3" /> Try Again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}