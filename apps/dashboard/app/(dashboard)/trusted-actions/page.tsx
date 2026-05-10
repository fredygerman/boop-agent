import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { trustedActionsSearchParamsCache } from "../../../src/lib/search-params/trusted-actions";
import { fetchServerApi } from "../../../src/lib/server-api";
import { TrustedActionsPage } from "../../../src/views/trusted-actions-page";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: PageProps) {
  const filters = await trustedActionsSearchParamsCache.parse(await searchParams);
  const data = await fetchServerApi<unknown>("/api/trusted-actions", {
    page: filters.trustedPage,
    pageSize: filters.trustedPageSize,
    search: filters.trustedSearch,
    actionType: filters.trustedActionType,
    order: filters.trustedOrder,
  });

  return (
    <Suspense fallback={<RouteLoading label="Loading trusted actions" />}>
      <TrustedActionsPage initialData={data as any} initialFilters={filters} />
    </Suspense>
  );
}
