import { createSearchParamsCache, parseAsInteger, parseAsString } from "nuqs/server";

export const trustedActionsSearchParamsCache = createSearchParamsCache({
  trustedPage: parseAsInteger.withDefault(1),
  trustedPageSize: parseAsInteger.withDefault(20),
  trustedSearch: parseAsString.withDefault(""),
  trustedActionType: parseAsString.withDefault(""),
  trustedOrder: parseAsString.withDefault("desc"),
});

export type TrustedActionsSearchParams = Awaited<ReturnType<typeof trustedActionsSearchParamsCache.parse>>;
