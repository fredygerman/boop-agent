# Legacy Imports

Fresh Postgres installs do not need legacy imports.

This project can import JSON exports from an older installation if needed. The importer is optional and hidden from the normal setup path.

Input files:

```text
data/legacy-import/messages.json
data/legacy-import/memories.json
data/legacy-import/automations.json
data/legacy-import/events.json
```

Commands:

```bash
pnpm legacy:import:all -- --dry-run
pnpm legacy:import:all
pnpm legacy:import:validate
```

Reports are written to `data/migration-reports/`.

The old runtime source archive remains only for reference:

- Git tag: `convex-archive-20260507`
- Archive bundle: `docs/legacy/convex-legacy-20260507-115018.tar.gz`
