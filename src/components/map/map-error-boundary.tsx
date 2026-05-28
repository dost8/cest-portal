"use client";

import { Component, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

interface Props {
  children: ReactNode;
  t: (key: string) => string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error boundary that catches MapLibre / react-map-gl rendering errors
 * and shows a recovery UI instead of crashing the whole page.
 */
class MapErrorBoundaryInner extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    logger.error("[MapErrorBoundary]", { error, errorInfo });
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-[70vh] min-h-[500px] rounded-lg border bg-muted/30 gap-4 p-6 text-center">
          <AlertTriangle className="h-10 w-10 text-yellow-500" />
          <h3 className="text-lg font-semibold">
            {this.props.t("map.failedToLoad")}
          </h3>
          <p className="text-sm text-muted-foreground max-w-md">
            {this.props.t("map.failedToLoadDescription")}
          </p>
          {this.state.error && (
            <p className="text-xs text-muted-foreground font-mono bg-muted p-2 rounded max-w-md truncate">
              {this.state.error.message}
            </p>
          )}
          <Button onClick={this.handleRetry} variant="outline">
            <RotateCcw className="mr-2 h-4 w-4" />
            {this.props.t("map.retry")}
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}

export function MapErrorBoundary({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return <MapErrorBoundaryInner t={t}>{children}</MapErrorBoundaryInner>;
}
