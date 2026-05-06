import { useOutletContext } from "react-router-dom";
import { ConnectionsPanel } from "../components/ConnectionsPanel.js";

export function ConnectionsPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  return (
    <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
      <ConnectionsPanel isDark={isDark} />
    </section>
  );
}
