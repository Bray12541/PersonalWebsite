import { ArrowUpRight, Images } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AddGalleryPhotoForm } from "@/components/admin/AddGalleryPhotoForm";
import { GalleryPhotoRow } from "@/components/admin/GalleryPhotoRow";
import { MissingProfile } from "@/components/admin/MissingProfile";
import { PageHeader } from "@/components/admin/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/session";
import { getOwnerProfile } from "@/lib/profile";

export const metadata: Metadata = { title: "Gallery" };

export default async function AdminGalleryPage() {
  const { owner } = await requireOwner();
  const profile = await getOwnerProfile(owner.id);

  if (!profile) {
    return (
      <>
        <PageHeader
          eyebrow="Content"
          title="Gallery"
          description="The photo wall on the public page."
        />
        <MissingProfile />
      </>
    );
  }

  const photos = profile.galleryPhotos;

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Gallery"
        description={`${photos.length} ${photos.length === 1 ? "photo" : "photos"} · the first visible photo becomes the large frame.`}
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

      <AddGalleryPhotoForm />

      {photos.length > 0 ? (
        <div className="mt-4 space-y-3">
          {photos.map((photo, index) => (
            <GalleryPhotoRow
              key={photo.id}
              photo={{
                id: photo.id,
                imageUrl: photo.imageUrl,
                caption: photo.caption,
                alt: photo.alt,
                visible: photo.visible,
              }}
              canMoveUp={index > 0}
              canMoveDown={index < photos.length - 1}
            />
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
          <Images className="h-5 w-5 text-white/20" aria-hidden="true" />
          <p className="text-[13px] text-white/45">No photos yet</p>
          <p className="max-w-xs text-[11px] leading-relaxed text-white/25">
            Add an image above and it will appear on the photo wall as soon as
            it is visible.
          </p>
        </div>
      )}
    </>
  );
}
