import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { fetchServerApi } from "../../../src/lib/server-api";
import { homeAssistantSearchParamsCache } from "../../../src/lib/search-params/home-assistant";
import { HomeAssistantPage } from "../../../src/views/home-assistant-page";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: PageProps) {
  const filters = await homeAssistantSearchParamsCache.parse(await searchParams);
  let data: unknown;
  let initialError: string | null = null;
  try {
    data = await fetchServerApi<unknown>("/api/home-assistant/overview", filters as unknown as Record<string, string | number | undefined>);
  } catch (error) {
    initialError = error instanceof Error ? error.message : "Home Assistant overview failed";
    data = {
      settings: {
        userId: "user_owner",
        baseUrl: "",
        tokenConfigured: false,
        enabled: false,
        lastCheckAt: null,
        lastCheckOk: null,
        lastCheckMessage: null,
      },
      rooms: [],
      entities: { data: [], meta: { page: 1, pageSize: filters.pageSize, total: 0, totalPages: 1 } },
      scenes: { data: [], meta: { page: 1, pageSize: filters.scenesPageSize, total: 0, totalPages: 1 } },
    };
  }

  return (
    <Suspense fallback={<RouteLoading label="Loading Home Assistant" />}>
      <HomeAssistantPage initialData={data as any} initialFilters={filters} initialError={initialError} />
    </Suspense>
  );
}
