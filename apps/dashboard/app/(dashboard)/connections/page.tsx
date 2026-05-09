import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { ConnectionsPage } from "../../../src/views/connections-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading connections" />}>
      <ConnectionsPage />
    </Suspense>
  );
}
