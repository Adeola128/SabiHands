import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { pageName } from '../lib/help';
import { report } from '../lib/net';
import './Stuck.css';

interface Props {
  children?: ReactNode;
  fallback?: ReactNode;
  /** Keeps the menu: only the page is replaced */
  inside?: boolean;
  /** Moving to another page clears the crash */
  at?: string;
}

/** Catches a crash, tells HQ, and gives people a way on. */
class ErrorBoundary extends Component<Props, { hasError: boolean }> {
  public state = { hasError: false };

  public static getDerivedStateFromError() {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught error:', error, info);
    const where = info.componentStack?.match(/at ([A-Z]\w+)/)?.[1];
    report('crash', `${error.name}: ${error.message}${where ? ` in ${where}` : ''}`);
  }

  public componentDidUpdate(before: Props) {
    if (this.state.hasError && before.at !== this.props.at) this.setState({ hasError: false });
  }

  public render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;
    return (
      <div className={`stuck${this.props.inside ? '' : ' whole'}`} role="alert">
        <div className="stuck-door" aria-hidden="true"><i /></div>
        <h1>This door is stuck</h1>
        <p>Something broke on our side. Refresh the page to carry on.</p>
        <button type="button" onClick={() => window.location.reload()}>Refresh</button>
        {this.props.inside && window.location.pathname.startsWith('/dashboard') ? <a href={`/dashboard/help?write=broken&on=${encodeURIComponent(pageName(window.location.pathname))}`}>Keeps happening? Tell us</a> : <a href="/">Go home</a>}
      </div>
    );
  }
}

export default ErrorBoundary;
