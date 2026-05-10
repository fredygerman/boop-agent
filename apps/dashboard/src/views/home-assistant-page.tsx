"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { DataTable, type TableMeta } from "../components/data-table/data-table";
import { TableFilters } from "../components/data-table/table-filters";
import { fetchApi } from "../lib/api";
import type { HomeAssistantSearchParams } from "../lib/search-params/home-assistant";

type Settings = {
  userId: string;
  baseUrl: string;
  tokenConfigured: boolean;
  enabled: boolean;
  lastCheckAt?: string | null;
  lastCheckOk?: boolean | null;
  lastCheckMessage?: string | null;
};

type Room = { id: string; name: string; entityCount: number };

type Entity = {
  entityId: string;
  domain: string;
  name: string;
  room: string;
  state: string;
  available: boolean;
  attributes: Record<string, unknown>;
};

type Scene = {
  entityId: string;
  name: string;
  room: string;
  state: string;
};

type OverviewPayload = {
  settings: Settings;
  rooms: Room[];
  entities: { data: Entity[]; meta: TableMeta };
  scenes: { data: Scene[]; meta: TableMeta };
};

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function HomeAssistantPage({ initialData, initialFilters, initialError }: { initialData: OverviewPayload; initialFilters: HomeAssistantSearchParams; initialError?: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [query, setQuery] = useQueryStates({
    page: parseAsInteger.withDefault(initialFilters.page),
    pageSize: parseAsInteger.withDefault(initialFilters.pageSize),
    search: parseAsString.withDefault(initialFilters.search),
    room: parseAsString.withDefault(initialFilters.room),
    domain: parseAsString.withDefault(initialFilters.domain),
    state: parseAsString.withDefault(initialFilters.state),
    scenesPage: parseAsInteger.withDefault(initialFilters.scenesPage),
    scenesPageSize: parseAsInteger.withDefault(initialFilters.scenesPageSize),
  }, { history: "push", shallow: false });

  const [form, setForm] = useState({
    baseUrl: initialData.settings.baseUrl || "",
    accessToken: "",
    enabled: initialData.settings.enabled,
  });

  const entityColumns = useMemo<ColumnDef<Entity>[]>(() => [
    {
      header: "Entity",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold">{row.original.name}</p>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{row.original.entityId}</p>
        </div>
      ),
    },
    { header: "Room", cell: ({ row }) => row.original.room },
    { header: "Domain", cell: ({ row }) => row.original.domain },
    { header: "State", cell: ({ row }) => row.original.state },
    {
      header: "Action",
      cell: ({ row }) => (
        <button
          type="button"
          className="px-2 py-1 border rounded text-xs"
          disabled={running === row.original.entityId}
          onClick={() => void toggleEntity(row.original)}
        >
          {running === row.original.entityId ? "Running" : defaultActionLabel(row.original)}
        </button>
      ),
    },
  ], [running]);

  const sceneColumns = useMemo<ColumnDef<Scene>[]>(() => [
    {
      header: "Scene",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold">{row.original.name}</p>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{row.original.entityId}</p>
        </div>
      ),
    },
    { header: "Room", cell: ({ row }) => row.original.room },
    { header: "State", cell: ({ row }) => row.original.state },
    {
      header: "",
      cell: ({ row }) => (
        <button type="button" className="px-2 py-1 border rounded text-xs" onClick={() => void activateScene(row.original.entityId)}>
          Activate
        </button>
      ),
    },
  ], []);

  function defaultActionLabel(entity: Entity) {
    if (["light", "switch", "input_boolean"].includes(entity.domain)) {
      return entity.state === "on" ? "Turn off" : "Turn on";
    }
    if (entity.domain === "lock") {
      return entity.state === "locked" ? "Unlock" : "Lock";
    }
    return "Run action";
  }

  function defaultServiceForEntity(entity: Entity) {
    if (["light", "switch", "input_boolean"].includes(entity.domain)) {
      return entity.state === "on" ? "turn_off" : "turn_on";
    }
    if (entity.domain === "lock") {
      return entity.state === "locked" ? "unlock" : "lock";
    }
    if (entity.domain === "scene") return "turn_on";
    return "turn_on";
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await fetchApi("/api/home-assistant/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: form.baseUrl,
          accessToken: form.accessToken || undefined,
          enabled: form.enabled,
        }),
      });
      setForm((current) => ({ ...current, accessToken: "" }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save Home Assistant settings");
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    setTesting(true);
    setError(null);
    try {
      await fetchApi("/api/home-assistant/test-connection", { method: "POST" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setTesting(false);
    }
  }

  async function toggleEntity(entity: Entity) {
    setRunning(entity.entityId);
    setError(null);
    try {
      const result = await fetchApi<{ executed: boolean; proposalId?: string }>("/api/home-assistant/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: entity.domain,
          service: defaultServiceForEntity(entity),
          entityId: entity.entityId,
        }),
      });
      if (!result.executed && result.proposalId) {
        setError("Action requires confirmation. Check chat proposal cards to approve it.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setRunning(null);
    }
  }

  async function activateScene(sceneId: string) {
    setError(null);
    try {
      const result = await fetchApi<{ executed: boolean; proposalId?: string }>(`/api/home-assistant/scenes/${encodeURIComponent(sceneId)}/activate`, {
        method: "POST",
      });
      if (!result.executed && result.proposalId) {
        setError("Scene activation requires confirmation. Check chat proposal cards to approve it.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not activate scene");
    }
  }

  const roomOptions = useMemo(() => [{ label: "All rooms", value: "" }, ...initialData.rooms.map((room) => ({ label: `${room.name} (${room.entityCount})`, value: room.name }))], [initialData.rooms]);

  return (
    <div className="space-y-5">
      <section className="ops-panel">
        <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-muted)]">Home Assistant</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Connection, inventory, and safe control</h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-[var(--color-soft)]">
          Dashboard owns Home Assistant operations. High-risk actions still require explicit confirmation in chat.
        </p>
      </section>

      <div className="grid gap-5 xl:grid-cols-[27rem_minmax(0,1fr)]">
        <section className="ops-panel">
          <h3 className="text-lg font-semibold tracking-[-0.03em]">Connection settings</h3>
          <form className="mt-4 space-y-3" onSubmit={(event) => void saveSettings(event)}>
            <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
              Base URL
              <input className="px-3 py-2" placeholder="http://homeassistant.local:8123" value={form.baseUrl} onChange={(event) => setForm((current) => ({ ...current, baseUrl: event.target.value }))} />
            </label>
            <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
              Access token
              <input className="px-3 py-2" placeholder={initialData.settings.tokenConfigured ? "Token already configured (leave blank to keep)" : "Long-lived access token"} value={form.accessToken} onChange={(event) => setForm((current) => ({ ...current, accessToken: event.target.value }))} />
            </label>
            <label className="text-sm flex items-center gap-2">
              <input type="checkbox" checked={form.enabled} onChange={(event) => setForm((current) => ({ ...current, enabled: event.target.checked }))} />
              Enabled
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={saving} className="button-like">{saving ? "Saving" : "Save settings"}</button>
              <button type="button" disabled={testing} className="px-3 py-1 border rounded" onClick={() => void testConnection()}>{testing ? "Testing" : "Test connection"}</button>
            </div>
            <p className="text-xs text-[var(--color-muted)]">Last check: {formatDateTime(initialData.settings.lastCheckAt)} · {initialData.settings.lastCheckOk === null ? "No result" : initialData.settings.lastCheckOk ? "OK" : "Failed"}</p>
            {initialData.settings.lastCheckMessage ? <p className="text-xs text-[var(--color-muted)]">{initialData.settings.lastCheckMessage}</p> : null}
            {error ? <p className="text-xs text-red-500">{error}</p> : null}
          </form>
        </section>

        <section className="ops-panel">
          <h3 className="text-lg font-semibold tracking-[-0.03em]">Entities</h3>
          <TableFilters
            search={query.search}
            onSearchChange={(value) => void setQuery({ search: value, page: 1 })}
            selects={[
              { key: "room", label: "Room", value: query.room, options: roomOptions, onChange: (value) => void setQuery({ room: value, page: 1 }) },
              { key: "domain", label: "Domain", value: query.domain, options: [{ label: "All", value: "" }, { label: "Light", value: "light" }, { label: "Switch", value: "switch" }, { label: "Lock", value: "lock" }, { label: "Climate", value: "climate" }, { label: "Scene", value: "scene" }], onChange: (value) => void setQuery({ domain: value, page: 1 }) },
              { key: "state", label: "State", value: query.state, options: [{ label: "All", value: "" }, { label: "On", value: "on" }, { label: "Off", value: "off" }, { label: "Unavailable", value: "unavailable" }], onChange: (value) => void setQuery({ state: value, page: 1 }) },
            ]}
          />
          <DataTable
            columns={entityColumns}
            data={initialData.entities.data}
            meta={initialData.entities.meta}
            onPageChange={(page) => void setQuery({ page })}
            onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
          />
        </section>
      </div>

      <section className="ops-panel">
        <h3 className="text-lg font-semibold tracking-[-0.03em]">Scenes</h3>
        <DataTable
          columns={sceneColumns}
          data={initialData.scenes.data}
          meta={initialData.scenes.meta}
          onPageChange={(scenesPage) => void setQuery({ scenesPage })}
          onPageSizeChange={(scenesPageSize) => void setQuery({ scenesPageSize, scenesPage: 1 })}
        />
      </section>
    </div>
  );
}
