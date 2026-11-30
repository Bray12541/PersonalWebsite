"use client";

import { usePathname } from "next/navigation";

export function AdminPageTransition({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="admin-enter">
      {children}
    </div>
  );
}
