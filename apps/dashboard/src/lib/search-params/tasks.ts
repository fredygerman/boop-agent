import { createSearchParamsCache, parseAsInteger, parseAsString } from "nuqs/server";

export const tasksSearchParamsCache = createSearchParamsCache({
  page: parseAsInteger.withDefault(1),
  pageSize: parseAsInteger.withDefault(20),
  search: parseAsString.withDefault(""),
  status: parseAsString.withDefault(""),
  priority: parseAsString.withDefault(""),
  dueBucket: parseAsString.withDefault(""),
  sortBy: parseAsString.withDefault("updatedAt"),
  order: parseAsString.withDefault("desc"),
});

export type TasksSearchParams = Awaited<ReturnType<typeof tasksSearchParamsCache.parse>>;
