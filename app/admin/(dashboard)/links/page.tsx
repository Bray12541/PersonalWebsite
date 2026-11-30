import { ArrowUpRight, Link2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AddLinkForm } from "@/components/admin/AddLinkForm";
import { LinkRow } from "@/components/admin/LinkRow";
import { MissingProfile } from "@/components/admin/MissingProfile";
import { PageHeader } from "@/components/admin/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/session";
import { getOwnerProfile } from "@/lib/profile";
import { getBrandPath } from "@/lib/social";

export const metadata: Metadata = { title: "Links" };

export default async function AdminLinksPage() {
  const { owner } = await requireOwner();
  const profile = await getOwnerProfile(owner.id);

  if (!profile) {
    return (
      <>
        <PageHeader
          eyebrow="Content"
          title="Links"
          description="Clicks are tracked through a server redirect."
        />
        <MissingProfile />
      </>
    );
  }

  const links = profile.links;

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Links"
        description={`${links.length} total · clicks are tracked through a server redirect.`}
        actions={
          <Link
            href="/"
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            View profile
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <AddLinkForm />

      {links.length > 0 ? (
        <div className="mt-4 space-y-3">
          {links.map((link, index) => (
            <LinkRow
              key={link.id}
              link={{
                id: link.id,
                platform: link.platform,
                label: link.label,
                url: link.url,
                visible: link.visible,
                clicks: link.clicks,
              }}
              iconPath={getBrandPath(link.platform)}
              canMoveUp={index > 0}
              canMoveDown={index < links.length - 1}
            />
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
          <Link2 className="h-5 w-5 text-white/20" aria-hidden="true" />
          <p className="text-[13px] text-white/45">No links yet</p>
          <p className="max-w-xs text-[11px] text-white/25">
            Add the first one above; it appears on the public profile as soon as
            it is visible.
          </p>
        </div>
      )}
    </>
  );
}
