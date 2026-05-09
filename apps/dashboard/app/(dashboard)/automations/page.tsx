import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { AutomationsPage } from "../../../src/views/automations-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading automations" />}>
      <AutomationsPage />
    </Suspense>
  );
}
