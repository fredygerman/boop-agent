import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { tasksSearchParamsCache } from "../../../src/lib/search-params/tasks";
import { trustedActionsSearchParamsCache } from "../../../src/lib/search-params/trusted-actions";
import { fetchServerApi } from "../../../src/lib/server-api";
import { TasksPage } from "../../../src/views/tasks-page";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: PageProps) {
  const rawParams = await searchParams;
  const [taskFilters, trustedFilters] = await Promise.all([
    tasksSearchParamsCache.parse(rawParams),
    trustedActionsSearchParamsCache.parse(rawParams),
  ]);
  const data = await fetchServerApi<unknown>("/api/page/tasks", {
    ...(taskFilters as unknown as Record<string, string | number | undefined>),
    ...(trustedFilters as unknown as Record<string, string | number | undefined>),
  });

  return (
    <Suspense fallback={<RouteLoading label="Loading tasks" />}>
      <TasksPage initialData={data as any} initialFilters={taskFilters} initialTrustedFilters={trustedFilters} />
    </Suspense>
  );
}
