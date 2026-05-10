import { Suspense } from "react";
import { remindersSearchParamsCache } from "../../../src/lib/search-params/reminders";
import { fetchServerApi } from "../../../src/lib/server-api";
import { RouteLoading } from "../../../src/components/route-loading";
import { RemindersPage, type RemindersPayload } from "../../../src/views/reminders-page";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: PageProps) {
  const filters = await remindersSearchParamsCache.parse(await searchParams);
  const data = await fetchServerApi<RemindersPayload>("/api/page/reminders", filters as unknown as Record<string, string | number | undefined>);

  return (
    <Suspense fallback={<RouteLoading label="Loading reminders" />}>
      <RemindersPage initialData={data} initialFilters={filters} />
    </Suspense>
  );
}
