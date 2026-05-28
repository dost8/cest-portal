"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";

interface FallbackProps {
  error: any;
  resetErrorBoundary: (...args: any[]) => void;
}

interface DashboardErrorProps extends FallbackProps {
  title?: string;
  message?: string;
}

export function DashboardError({
  error,
  resetErrorBoundary,
  title,
  message,
}: DashboardErrorProps) {
  const { t } = useTranslation();
  const resolvedTitle = title || t("dashboard.error.title");
  const resolvedMessage = message || t("dashboard.error.message");

  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4">
            <AlertTriangle className="h-12 w-12 text-destructive" />
          </div>
          <CardTitle className="text-destructive">{resolvedTitle}</CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-4">
          <p className="text-muted-foreground">{resolvedMessage}</p>

          {error && (
            <details className="text-left text-sm text-muted-foreground bg-muted p-3 rounded">
              <summary className="cursor-pointer font-medium">
                {t("dashboard.error.details")}
              </summary>
              <pre className="mt-2 whitespace-pre-wrap">{error.message}</pre>
            </details>
          )}

          {resetErrorBoundary && (
            <Button
              onClick={resetErrorBoundary}
              className="flex items-center gap-2 mx-auto"
            >
              <RefreshCw className="h-4 w-4" />
              {t("dashboard.error.tryAgain")}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ChartError({ resetErrorBoundary }: FallbackProps) {
  const { t } = useTranslation();
  return (
    <Card>
      <CardContent className="flex items-center justify-center h-[300px]">
        <div className="text-center">
          <AlertTriangle className="h-8 w-8 text-destructive mx-auto mb-2" />
          <p className="text-sm text-muted-foreground mb-2">
            {t("dashboard.error.chartFailed")}
          </p>
          {resetErrorBoundary && (
            <Button variant="outline" size="sm" onClick={resetErrorBoundary}>
              {t("dashboard.error.retry")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
