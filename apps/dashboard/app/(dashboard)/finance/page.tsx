import { Suspense } from "react";
import { financeSearchParamsCache } from "../../../src/lib/search-params/finance";
import { fetchServerApi } from "../../../src/lib/server-api";
import { RouteLoading } from "../../../src/components/route-loading";
import { FinancePage } from "../../../src/views/finance-page";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: PageProps) {
  const filters = await financeSearchParamsCache.parse(await searchParams);
  const data = await fetchServerApi<unknown>("/api/page/finance-simple", filters as unknown as Record<string, string | number | undefined>);

  return (
    <Suspense fallback={<RouteLoading label="Loading finance" />}>
      <FinancePage initialData={data as any} initialFilters={filters} />
    </Suspense>
  );
}
