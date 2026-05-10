import { createSearchParamsCache, parseAsInteger, parseAsString } from "nuqs/server";

export const remindersSearchParamsCache = createSearchParamsCache({
  page: parseAsInteger.withDefault(1),
  pageSize: parseAsInteger.withDefault(20),
  search: parseAsString.withDefault(""),
  status: parseAsString.withDefault(""),
  approvalStatus: parseAsString.withDefault(""),
  consumed: parseAsString.withDefault(""),
  remindersSortBy: parseAsString.withDefault("createdAt"),
  remindersOrder: parseAsString.withDefault("desc"),
  approvalsSortBy: parseAsString.withDefault("createdAt"),
  approvalsOrder: parseAsString.withDefault("desc"),
});

export type RemindersSearchParams = Awaited<ReturnType<typeof remindersSearchParamsCache.parse>>;
