import { createSearchParamsCache, parseAsInteger, parseAsString } from "nuqs/server";

export const homeAssistantSearchParamsCache = createSearchParamsCache({
  page: parseAsInteger.withDefault(1),
  pageSize: parseAsInteger.withDefault(25),
  search: parseAsString.withDefault(""),
  room: parseAsString.withDefault(""),
  domain: parseAsString.withDefault(""),
  state: parseAsString.withDefault(""),
  scenesPage: parseAsInteger.withDefault(1),
  scenesPageSize: parseAsInteger.withDefault(20),
});

export type HomeAssistantSearchParams = Awaited<ReturnType<typeof homeAssistantSearchParamsCache.parse>>;
