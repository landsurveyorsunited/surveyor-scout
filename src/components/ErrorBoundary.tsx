import React, { Component, ErrorInfo, ReactNode } from 'react';
import { reportError } from '../services/errorReport.ts';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    reportError(error, errorInfo?.componentStack || '');
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-brand-primary text-white p-6">
          <div className="max-w-md w-full text-center space-y-4">
            <h1 className="text-3xl font-bold text-brand-accent">App Crashed</h1>
            <p className="text-gray-400">Something went wrong, and we've been told about it. Try again.</p>
            <div className="p-4 bg-brand-secondary rounded-lg border border-white/10 text-left overflow-auto max-h-40">
              <code className="text-xs text-red-400">{this.state.error?.toString()}</code>
            </div>
            <button 
              onClick={() => { window.location.hash = '#/'; this.setState({ hasError: false, error: null }); }}
              className="px-6 py-2 bg-brand-accent text-black font-bold rounded-lg hover:bg-opacity-90 transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
