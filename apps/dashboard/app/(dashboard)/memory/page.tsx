import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { MemoryPage } from "../../../src/views/memory-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading memory" />}>
      <MemoryPage />
    </Suspense>
  );
}
