import { requireSession } from "@/lib/session";

export default async function SettingsPage() {
  const session = await requireSession();
  return (
    <section className="panel p-4">
      <h2 className="text-lg font-semibold">Settings</h2>
      <p className="mt-2 text-sm text-ink/75">Signed in as {session.user.email}</p>
      <p className="mt-1 text-sm text-ink/75">This page is prepared for notification preferences and push subscription controls.</p>
    </section>
  );
}
