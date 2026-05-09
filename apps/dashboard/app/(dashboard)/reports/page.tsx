import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { ReportsPage } from "../../../src/views/reports-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading reports" />}>
      <ReportsPage />
    </Suspense>
  );
}
