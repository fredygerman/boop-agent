import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { RemindersPage } from "../../../src/views/reminders-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading reminders" />}>
      <RemindersPage />
    </Suspense>
  );
}
