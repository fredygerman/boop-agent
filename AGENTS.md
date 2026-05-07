This project is Postgres-native.

When working on persistence, use the Drizzle schema and repositories in:

- `packages/db`
- `apps/api/server/store.ts`

Runtime services should fail fast through the shared env contract in `packages/config`.
Do not add another database/backend runtime unless the project explicitly plans it.
