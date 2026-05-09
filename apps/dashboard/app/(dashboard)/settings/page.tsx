import { Suspense } from "react";
import { RouteLoading } from "../../../src/components/route-loading";
import { SettingsPage } from "../../../src/views/settings-page";

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading label="Loading settings" />}>
      <SettingsPage />
    </Suspense>
  );
}
