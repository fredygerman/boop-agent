"use client";

import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ErrorBoundary } from "../ErrorBoundary";
import { DashboardThemeProvider } from "./dashboard-theme";

export function DashboardProviders({ children }: { children: React.ReactNode }) {
  return (
    <NuqsAdapter>
      <DashboardThemeProvider>
        <ErrorBoundary>{children}</ErrorBoundary>
      </DashboardThemeProvider>
    </NuqsAdapter>
  );
}
