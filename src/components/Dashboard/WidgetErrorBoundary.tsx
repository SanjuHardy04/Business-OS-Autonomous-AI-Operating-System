import * as React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface WidgetErrorBoundaryProps {
  children: React.ReactNode;
  widgetId: string;
  widgetName: string;
}

interface WidgetErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class WidgetErrorBoundary extends React.Component<WidgetErrorBoundaryProps, WidgetErrorBoundaryState> {
  constructor(props: WidgetErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): WidgetErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[DASHBOARD] Widget "${this.props.widgetName}" (${this.props.widgetId}) crashed:`, error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/30 dark:bg-rose-950/10 p-4 text-center space-y-2">
          <AlertCircle className="size-5 text-rose-400 dark:text-rose-500 mx-auto" />
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{this.props.widgetName}</p>
          <p className="text-[10px] text-rose-500/80 dark:text-rose-400/80">Widget encountered an error</p>
          <button
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] border border-rose-200 dark:border-rose-500/30 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer"
          >
            <RefreshCw className="size-3" /> Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
