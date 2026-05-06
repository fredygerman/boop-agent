import { Outlet, useLocation, Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useSocket } from "../lib/useSocket.js";

type Tab = {
  label: string;
  to: string;
};

const tabs: Tab[] = [
  { label: "overview", to: "/" },
  { label: "finance", to: "/finance" },
  { label: "reports", to: "/reports" },
  { label: "reminders", to: "/reminders" },
  { label: "automations", to: "/automations" },
  { label: "events", to: "/events" },
  { label: "settings", to: "/settings" },
  { label: "memory", to: "/memory" },
  { label: "connections", to: "/connections" },
];

export function DashboardLayout() {
  const location = useLocation();
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const { connected } = useSocket();

  useEffect(() => {
    const stored = (localStorage.getItem("boop-debug-theme") as "dark" | "light") || "dark";
    setTheme(stored);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.classList.toggle("light", theme === "light");
    localStorage.setItem("boop-debug-theme", theme);
  }, [theme]);

  const isDark = theme === "dark";
  const activePath = useMemo(() => location.pathname, [location.pathname]);

  return (
    <div className={isDark ? "min-h-screen bg-slate-950 text-slate-100" : "min-h-screen bg-slate-50 text-slate-900"}>
      <header className={isDark ? "border-b border-slate-800 p-4 flex flex-wrap justify-between gap-3" : "border-b border-slate-200 p-4 flex flex-wrap justify-between gap-3"}>
        <div>
          <h1 className="text-lg font-semibold">Boop Ops</h1>
          <p className={isDark ? "text-xs text-slate-400" : "text-xs text-slate-500"}>Postgres Runtime Dashboard</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className={connected ? "text-emerald-400" : "text-rose-400"}>{connected ? "Live" : "Disconnected"}</span>
          <button onClick={() => setTheme(isDark ? "light" : "dark")} className="px-2 py-1 border rounded">
            {isDark ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      <nav className={isDark ? "border-b border-slate-800 p-2 flex flex-wrap gap-2" : "border-b border-slate-200 p-2 flex flex-wrap gap-2"}>
        {tabs.map((tab) => {
          const active = tab.to === "/" ? activePath === "/" : activePath.startsWith(tab.to);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`px-3 py-1 rounded border text-sm ${active ? "border-sky-500 text-sky-500" : isDark ? "border-slate-700" : "border-slate-300"}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <main className="p-4">
        <Outlet context={{ isDark }} />
      </main>
    </div>
  );
}
