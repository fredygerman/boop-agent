import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { FinancePage } from "../../../src/views/finance-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading finance" />}>
      <FinancePage />
    </Suspense>
  );
}
