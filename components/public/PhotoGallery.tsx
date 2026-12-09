/* eslint-disable @next/next/no-img-element */

import { ArrowUpRight, Camera, Images, Maximize2, X } from "lucide-react";

import { uploadSrc } from "@/lib/image-source";
import { SoftText, ThemeText } from "@/components/public/ThemeText";

type GalleryPhoto = {
  id: string;
  imageUrl: string;
  caption: string | null;
  alt: string | null;
};

type PhotoGalleryProps = {
  photos: GalleryPhoto[];
};

type ViewerProps = {
  photos: GalleryPhoto[];
};

function CloseButton({ id, label }: { id: string; label: string }) {
  return (
    <button
      type="button"
      autoFocus
      popoverTarget={id}
      popoverTargetAction="hide"
      aria-label={label}
      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[color:var(--term-line)] bg-[color:var(--term-bg)]/60 text-[color:var(--term-muted)] transition hover:border-[color:var(--term-line)] hover:bg-[color:var(--accent)]/10 hover:text-[color:var(--term-bright)]"
    >
      <X className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

export function PhotoGallery({ photos }: PhotoGalleryProps) {
  const featured = photos.slice(0, 4);

  return (
    <section
      id="photos"
      className="dashboard-card dashboard-gallery motion-lift scroll-reveal flex min-h-[360px] flex-col overflow-hidden p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="term-card-icon">
            <Images className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="photo_gallery" bunny="📷 Photos" />
            </h2>
            <p className="term-label mt-1"><ThemeText hacker="// collected_frames" bunny="little snapshots" /></p>
          </div>
        </div>

        {photos.length > 4 ? (
          <button
            type="button"
            popoverTarget="photo-viewer-all"
            className="term-button group shrink-0 cursor-pointer"
          >
            <ThemeText hacker="view_all" bunny="See all" />
            <ArrowUpRight
              className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </button>
        ) : (
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
            {photos.length.toString().padStart(2, "0")}_frames
          </span>
        )}
      </div>

      {featured.length > 0 ? (
        <div
          className="gallery-mosaic mt-5 flex-1"
          data-count={featured.length}
        >
          {featured.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              popoverTarget={`photo-${photo.id}`}
              className="gallery-tile group relative min-h-[110px] cursor-pointer overflow-hidden border border-[color:var(--term-line-soft)] bg-[#010402] p-0 text-left"
              aria-label={
                photo.caption?.trim()
                  ? `View ${photo.caption.trim()} fullscreen`
                  : `View photo ${index + 1} fullscreen`
              }
            >
              <img
                src={uploadSrc(photo.imageUrl)}
                alt={photo.alt?.trim() || photo.caption?.trim() || "Photo"}
                loading={index < 2 ? "eager" : "lazy"}
                decoding="async"
                className="dashboard-gallery-thumb h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#010402]/85 via-[#010402]/10 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-95" />
              <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[var(--accent)]/20" />
              <span className="pointer-events-none absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-[2px] border border-[color:var(--term-line)] bg-black/45 text-[color:var(--term-muted)] opacity-0 backdrop-blur-md transition-opacity duration-300 group-hover:opacity-100">
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
              </span>
              {photo.caption?.trim() ? (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 line-clamp-2 px-3 pb-2.5 font-mono text-[9px] leading-snug tracking-[0.02em] text-[color:var(--term-text)]">
                  <span aria-hidden="true" className="term-accent">
                    &gt;{" "}
                  </span>
                  {photo.caption.trim()}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <Camera
            className="h-5 w-5 text-[var(--accent)]/25"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="mt-2 font-mono text-[10px] text-[color:var(--term-muted)]">
            <ThemeText hacker="no_frames_captured" bunny="No photos yet" />
          </p>
        </div>
      )}
    </section>
  );
}

export function PhotoViewers({ photos }: ViewerProps) {
  if (photos.length === 0) return null;

  return (
    <>
      {photos.map((photo) => {
        const dialogId = `photo-${photo.id}`;
        const title = photo.caption?.trim() || "Photo";

        return (
          <div
            key={photo.id}
            id={dialogId}
            popover="auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${dialogId}-title`}
            className="photo-lightbox"
          >
            <button
              type="button"
              tabIndex={-1}
              popoverTarget={dialogId}
              popoverTargetAction="hide"
              aria-label="Close photo"
              className="absolute inset-0 z-0 cursor-default"
            />

            <div className="relative z-10 flex max-h-[92dvh] w-full max-w-6xl items-center justify-center">
              <figure className="photo-lightbox-frame relative flex max-h-[92dvh] w-full flex-col overflow-hidden">
                <div className="flex items-center justify-between gap-4 border-b border-[color:var(--term-line-soft)] px-4 py-2.5 sm:px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className="terminal-dots">
                      <span className="terminal-dot" />
                      <span className="terminal-dot" />
                      <span className="terminal-dot" />
                    </span>
                    <div className="min-w-0">
                      <p
                        id={`${dialogId}-title`}
                        className="truncate font-mono text-[12px] font-medium text-[color:var(--term-bright)]"
                      >
                        {title}
                      </p>
                      <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
                        <ThemeText hacker="[ fullscreen_frame ]" bunny="photo" />
                      </p>
                    </div>
                  </div>
                  <CloseButton id={dialogId} label="Close photo" />
                </div>

                <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black/50 p-3 sm:p-4">
                  <img
                    src={uploadSrc(photo.imageUrl)}
                    alt={photo.alt?.trim() || title}
                    className="max-h-[68dvh] w-auto max-w-full rounded-[2px] object-contain"
                  />
                </div>

                <figcaption className="flex items-center justify-between gap-4 border-t border-[color:var(--term-line-soft)] px-4 py-2.5 sm:px-5">
                  <p className="truncate font-mono text-[9px] text-[color:var(--term-muted)]">
                    {photo.alt?.trim() || <SoftText text="// a collected frame" />}
                  </p>
                  <a
                    href={photo.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)] transition hover:text-[color:var(--term-bright)]"
                  >
                    <ThemeText hacker="open_file" bunny="Open full size" />
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                </figcaption>
              </figure>
            </div>
          </div>
        );
      })}

      {photos.length > 4 ? (
        <div
          id="photo-viewer-all"
          popover="auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-viewer-all-title"
          className="photo-lightbox"
        >
          <button
            type="button"
            tabIndex={-1}
            popoverTarget="photo-viewer-all"
            popoverTargetAction="hide"
            aria-label="Close all photos"
            className="absolute inset-0 z-0 cursor-default"
          />

          <div className="photo-lightbox-frame relative z-10 flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-[color:var(--term-line-soft)] px-4 py-2.5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <Images
                  className="h-4 w-4 text-[var(--accent)]/70"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <h2
                  id="photo-viewer-all-title"
                  className="font-mono text-[12px] font-semibold tracking-[0.12em] text-[color:var(--term-bright)]"
                >
                  <span aria-hidden="true" className="term-accent">
                    $
                  </span>{" "}
                  <ThemeText hacker="photo_wall" bunny="📷 All photos" />
                </h2>
                <span className="font-mono text-[9px] text-[color:var(--term-muted)]">
                  {photos.length.toString().padStart(2, "0")}
                </span>
              </div>
              <CloseButton id="photo-viewer-all" label="Close all photos" />
            </div>

            <div className="grid min-h-0 grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3 sm:p-4">
              {photos.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  popoverTarget={`photo-${photo.id}`}
                  className={`group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-[2px] border border-[color:var(--term-line-soft)] bg-[#010402] text-left transition hover:border-[color:var(--term-line)] ${
                    index === photos.length - 1 && photos.length % 2 === 1
                      ? "col-span-2 sm:col-span-1"
                      : ""
                  }`}
                  aria-label={`Open photo ${index + 1} fullscreen`}
                >
                  <img
                    src={uploadSrc(photo.imageUrl)}
                    alt={photo.alt?.trim() || photo.caption?.trim() || "Photo"}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#010402]/80 to-transparent opacity-80" />
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate px-2.5 pb-2 font-mono text-[9px] text-[color:var(--term-text)]">
                    <span aria-hidden="true" className="term-accent">
                      &gt;{" "}
                    </span>
                    {photo.caption?.trim() || `frame_${index + 1}`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
