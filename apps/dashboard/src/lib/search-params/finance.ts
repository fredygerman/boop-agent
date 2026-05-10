import { createSearchParamsCache, parseAsInteger, parseAsString } from "nuqs/server";

export const financeSearchParamsCache = createSearchParamsCache({
  page: parseAsInteger.withDefault(1),
  pageSize: parseAsInteger.withDefault(20),
  search: parseAsString.withDefault(""),
  range: parseAsString.withDefault("today"),
  date: parseAsString.withDefault(""),
  from: parseAsString.withDefault(""),
  to: parseAsString.withDefault(""),
  category: parseAsString.withDefault(""),
  paymentMethod: parseAsString.withDefault(""),
  sortBy: parseAsString.withDefault("occurredAt"),
  order: parseAsString.withDefault("desc"),
});

export type FinanceSearchParams = Awaited<ReturnType<typeof financeSearchParamsCache.parse>>;
