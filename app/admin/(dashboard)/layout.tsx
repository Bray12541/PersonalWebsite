import type { CSSProperties } from "react";

import { AdminShell } from "@/components/admin/AdminShell";
import { requireOwner } from "@/lib/auth/session";
import { DEFAULT_ACCENT } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { owner } = await requireOwner();

  return (
    <div style={{ "--accent": DEFAULT_ACCENT } as CSSProperties}>
      <AdminShell ownerEmail={owner.email}>{children}</AdminShell>
    </div>
  );
}
