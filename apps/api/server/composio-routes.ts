import express from "express";
import {
  authorizeToolkit,
  ComposioNeedsAuthConfigError,
  CURATED_TOOLKITS,
  disconnectToolkit,
  displayNameFor,
  getComposio,
  listConnectedToolkits,
  listToolkitMeta,
  listToolkitSlugsWithAuthConfig,
  listToolsForToolkit,
  renameConnection,
} from "./composio.js";
import { refreshIntegrations } from "./integrations/registry.js";

export function createComposioRouter(): express.Router {
  const router = express.Router();

  router.get("/status", (_req, res) => {
    res.json({ enabled: Boolean(getComposio()) });
  });

  router.get("/toolkits", async (_req, res) => {
    try {
      const [connected, configured, meta] = await Promise.all([
        listConnectedToolkits(),
        listToolkitSlugsWithAuthConfig(),
        listToolkitMeta(),
      ]);

      const connectionsBySlug = new Map<string, typeof connected>();
      for (const c of connected) {
        const arr = connectionsBySlug.get(c.slug) ?? [];
        arr.push(c);
        connectionsBySlug.set(c.slug, arr);
      }

      const curated = CURATED_TOOLKITS.map((t) => {
        const m = meta.get(t.slug);
        const conns = connectionsBySlug.get(t.slug) ?? [];
        return {
          slug: t.slug,
          displayName: t.displayName,
          authMode: t.authMode,
          hasAuthConfig: configured.has(t.slug),
          logoUrl: m?.logo ?? null,
          description: m?.description ?? null,
          toolCount: m?.toolsCount ?? null,
          connections: conns,
        };
      });

      const extras = [...connectionsBySlug.entries()]
        .filter(([slug]) => !CURATED_TOOLKITS.some((t) => t.slug === slug))
        .map(([slug, conns]) => {
          const m = meta.get(slug);
          return {
            slug,
            displayName: m?.name ?? displayNameFor(slug),
            authMode: configured.has(slug) ? "byo" : "managed",
            hasAuthConfig: configured.has(slug),
            logoUrl: m?.logo ?? null,
            description: m?.description ?? null,
            toolCount: m?.toolsCount ?? null,
            connections: conns,
          };
        });

      res.json({ enabled: Boolean(getComposio()), toolkits: [...curated, ...extras] });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  router.get("/toolkits/:slug/tools", async (req, res) => {
    try {
      const tools = await listToolsForToolkit(req.params.slug);
      res.json({ tools });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  router.post("/toolkits/:slug/authorize", async (req, res) => {
    const slug = req.params.slug;
    const alias = typeof req.body?.alias === "string" ? req.body.alias : undefined;
    try {
      const result = await authorizeToolkit(slug, alias ? { alias } : undefined);
      res.json(result);
    } catch (err) {
      if (err instanceof ComposioNeedsAuthConfigError) {
        res.status(409).json({
          error: err.message,
          needsAuthConfig: true,
          toolkit: slug,
          setupUrl: "https://dashboard.composio.dev",
        });
        return;
      }
      res.status(500).json({ error: String(err) });
    }
  });

  router.post("/toolkits/:slug/disconnect", async (req, res) => {
    const connectionId = req.body?.connectionId as string | undefined;
    if (!connectionId) {
      res.status(400).json({ error: "connectionId required in body" });
      return;
    }
    try {
      await disconnectToolkit(connectionId);
      await refreshIntegrations();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  router.post("/connections/:id/rename", async (req, res) => {
    const alias = typeof req.body?.alias === "string" ? req.body.alias.trim() : "";
    if (!alias) {
      res.status(400).json({ error: "alias required in body" });
      return;
    }
    try {
      await renameConnection(req.params.id, alias);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  router.post("/refresh", async (_req, res) => {
    try {
      await refreshIntegrations();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  return router;
}
