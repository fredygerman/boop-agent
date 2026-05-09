import type { Metadata } from "next";
import { DashboardProviders } from "../src/components/dashboard-providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Boop Ops Dashboard",
  description: "Postgres-native runtime dashboard for Boop Agent operations.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body>
        <DashboardProviders>{children}</DashboardProviders>
      </body>
    </html>
  );
}
