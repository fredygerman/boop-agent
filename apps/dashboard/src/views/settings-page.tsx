"use client";

import { useEffect, useState } from "react";
import { useDashboardTheme } from "../components/dashboard-theme";
import { fetchApi } from "../lib/api";

export function SettingsPage() {
  const { isDark } = useDashboardTheme();
  const [settings, setSettings] = useState<any>({ model: "", timezone: "", toggles: {} });

  async function refresh() {
    setSettings(await fetchApi("/api/settings"));
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <section className={isDark ? "border border-slate-800 rounded p-3 max-w-2xl" : "border border-slate-200 rounded p-3 max-w-2xl"}>
      <h2 className="font-medium mb-3">Settings</h2>
      <div className="space-y-2">
        <label className="text-sm block">Model<input className="w-full border rounded px-2 py-1 bg-transparent" value={settings.model ?? ""} onChange={(e) => setSettings((s: any) => ({ ...s, model: e.target.value }))} /></label>
        <label className="text-sm block">Timezone<input className="w-full border rounded px-2 py-1 bg-transparent" value={settings.timezone ?? ""} onChange={(e) => setSettings((s: any) => ({ ...s, timezone: e.target.value }))} /></label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={settings.toggles?.automationsEnabled !== false} onChange={(e) => setSettings((s: any) => ({ ...s, toggles: { ...s.toggles, automationsEnabled: e.target.checked } }))} />Automations enabled</label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={settings.toggles?.memoryWriteEnabled !== false} onChange={(e) => setSettings((s: any) => ({ ...s, toggles: { ...s.toggles, memoryWriteEnabled: e.target.checked } }))} />Memory writes enabled</label>
        <button className="px-3 py-1 border rounded" onClick={async () => { await fetchApi("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) }); await refresh(); }}>Save Settings</button>
      </div>
    </section>
  );
}
