import { Suspense } from "react";
import { RouteLoading } from "../../src/components/route-loading";
import { OverviewPage } from "../../src/views/overview-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading overview" />}>
      <OverviewPage />
    </Suspense>
  );
}
