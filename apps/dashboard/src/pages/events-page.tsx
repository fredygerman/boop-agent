import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

export function EventsPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [events, setEvents] = useState<any[]>([]);

  async function refresh() {
    const res = await fetch("/api/events");
    setEvents(await res.json());
  }

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
      <h2 className="font-medium mb-3">Events Timeline</h2>
      <div className="space-y-2 max-h-[600px] overflow-auto">
        {events.map((e) => (
          <div key={e.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>
            <div className="text-xs opacity-70">{e.source} · {e.at}</div>
            <div className="font-medium">{e.title}</div>
            <div>{e.detail}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
