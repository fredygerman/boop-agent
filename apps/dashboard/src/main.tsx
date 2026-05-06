import React from "react";
import ReactDOM from "react-dom/client";
import { NuqsAdapter } from "nuqs/adapters/react";
import { ErrorBoundary } from "./ErrorBoundary.js";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import { DashboardLayout } from "./layouts/dashboard-layout.js";
import { OverviewPage } from "./pages/overview-page.js";
import { FinancePage } from "./pages/finance-page.js";
import { RemindersPage } from "./pages/reminders-page.js";
import { AutomationsPage } from "./pages/automations-page.js";
import { EventsPage } from "./pages/events-page.js";
import { SettingsPage } from "./pages/settings-page.js";
import { ConnectionsPage } from "./pages/connections-page.js";
import "./styles.css";
const ReportsPage = lazy(() => import("./pages/reports-page.js").then((m) => ({ default: m.ReportsPage })));
const MemoryPage = lazy(() => import("./pages/memory-page.js").then((m) => ({ default: m.MemoryPage })));

const storedTheme = (() => {
  try {
    return localStorage.getItem("boop-debug-theme");
  } catch {
    return null;
  }
})();
document.documentElement.classList.add(storedTheme === "light" ? "light" : "dark");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <NuqsAdapter>
      <ErrorBoundary>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<DashboardLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="finance" element={<FinancePage />} />
              <Route path="reminders" element={<RemindersPage />} />
              <Route path="automations" element={<AutomationsPage />} />
              <Route path="events" element={<EventsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="connections" element={<ConnectionsPage />} />
              <Route path="reports" element={<Suspense fallback={<div className="p-4 text-sm opacity-70">Loading reports…</div>}><ReportsPage /></Suspense>} />
              <Route path="memory" element={<Suspense fallback={<div className="p-4 text-sm opacity-70">Loading memory…</div>}><MemoryPage /></Suspense>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ErrorBoundary>
    </NuqsAdapter>
  </React.StrictMode>,
);
