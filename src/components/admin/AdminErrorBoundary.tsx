import * as React from "react";
import { productionMonitor } from "../../utils/productionMonitoring";

interface AdminErrorBoundaryProps {
  children: React.ReactNode;
}

interface AdminErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

export class AdminErrorBoundary extends React.Component<AdminErrorBoundaryProps, AdminErrorBoundaryState> {
  constructor(props: AdminErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("AdminTab failed to mount:", error, errorInfo);
    try {
      productionMonitor.captureReactError(error, errorInfo, "AdminErrorBoundary");
    } catch {
      // Ignore fallback failures
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: undefined });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="admin-studio min-h-[60dvh] flex flex-col items-center justify-center p-[22px] text-center bg-[#FAF9F7] text-[#111110]">
          <div className="w-14 h-14 rounded-[18px] bg-[#FBF2E1] text-[#9E6312] border-[0.75px] border-[#E8D5B0] flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 className="as-headline-sm text-[#111110]">Admin Module Loading Notice</h3>
          <p className="as-body-sm text-[#7D7C76] max-w-sm mt-1.5 mb-4">
            The Admin Panel module encountered a temporary loading issue. Click retry to reload the panel.
          </p>
          {this.state.error && (
            <p className="as-label-md text-[#B8422B] bg-[#FCEEEB] border-[0.75px] border-[#EBC8C0] px-3.5 py-2 rounded-[14px] max-w-md truncate mb-5 tabular-nums">
              {this.state.error.message || String(this.state.error)}
            </p>
          )}
          <div className="flex items-center gap-2.5">
            <button
              onClick={this.handleRetry}
              className="px-5 py-2.5 as-btn-primary rounded-full as-label-lg active:scale-[0.98] cursor-pointer"
            >
              Retry Loading
            </button>
            <button
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.href = "/";
                }
              }}
              className="px-5 py-2.5 as-btn-secondary rounded-full as-label-lg active:scale-[0.98] cursor-pointer"
            >
              Go to Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
