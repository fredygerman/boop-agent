import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { EventsPage } from "../../../src/views/events-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading events" />}>
      <EventsPage />
    </Suspense>
  );
}
