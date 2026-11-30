/* eslint-disable @next/next/no-img-element */

import { ArrowUpRight, Camera, Images, Maximize2, X } from "lucide-react";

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
      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-black/25 text-white/65 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
    >
      <X className="h-4 w-4" aria-hidden="true" />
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
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="dashboard-card-icon">
            <Images className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="truncate font-display text-[17px] font-semibold tracking-[-0.02em] text-white">
              Photo Gallery
            </h2>
            <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-white/25">
              Collected frames
            </p>
          </div>
        </div>

        {photos.length > 4 ? (
          <button
            type="button"
            popoverTarget="photo-viewer-all"
            className="group inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.08] px-3 py-1.5 text-[10px] font-medium text-white/55 transition hover:border-white/20 hover:text-white"
          >
            View all
            <ArrowUpRight
              className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </button>
        ) : (
          <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-white/25">
            {photos.length.toString().padStart(2, "0")} frames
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
              className="gallery-tile group relative min-h-[110px] cursor-pointer overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02] p-0 text-left"
              aria-label={
                photo.caption?.trim()
                  ? `View ${photo.caption.trim()} fullscreen`
                  : `View photo ${index + 1} fullscreen`
              }
            >
              <img
                src={photo.imageUrl}
                alt={photo.alt?.trim() || photo.caption?.trim() || "Photo"}
                loading={index < 2 ? "eager" : "lazy"}
                decoding="async"
                className="dashboard-gallery-thumb h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05040a]/75 via-[#05040a]/5 to-transparent opacity-70 transition-opacity duration-300 group-hover:opacity-95" />
              <span className="pointer-events-none absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-black/30 text-white/60 opacity-0 backdrop-blur-md transition-opacity duration-300 group-hover:opacity-100">
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
              </span>
              {photo.caption?.trim() ? (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 line-clamp-2 px-3 pb-3 text-[10px] font-medium leading-snug text-white/85">
                  {photo.caption.trim()}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <Camera
            className="h-5 w-5 text-white/18"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="mt-2 text-[11px] text-white/35">
            The photo wall is empty for now.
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
              <figure className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#08070d]/90 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]">
                <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <p
                      id={`${dialogId}-title`}
                      className="truncate font-display text-[13px] font-medium text-white/85"
                    >
                      {title}
                    </p>
                    <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-white/25">
                      Fullscreen frame
                    </p>
                  </div>
                  <CloseButton id={dialogId} label="Close photo" />
                </div>

                <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black/35 p-3 sm:p-4">
                  <img
                    src={photo.imageUrl}
                    alt={photo.alt?.trim() || title}
                    className="max-h-[68dvh] w-auto max-w-full rounded-lg object-contain"
                  />
                </div>

                <figcaption className="flex items-center justify-between gap-4 border-t border-white/[0.07] px-4 py-3 sm:px-5">
                  <p className="truncate text-[10px] text-white/35">
                    {photo.alt?.trim() || "A collected frame."}
                  </p>
                  <a
                    href={photo.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-white/35 transition hover:text-white/75"
                  >
                    Open full size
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

          <div className="relative z-10 flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#08070d]/92 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] px-4 py-3.5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <Images
                  className="h-4 w-4 text-white/45"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <h2
                  id="photo-viewer-all-title"
                  className="font-display text-[15px] font-semibold tracking-[-0.02em] text-white/90"
                >
                  The photo wall
                </h2>
                <span className="font-mono text-[8px] text-white/25">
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
                  className={`group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-lg border border-white/[0.07] bg-white/[0.02] text-left ${
                    index === photos.length - 1 && photos.length % 2 === 1
                      ? "col-span-2 sm:col-span-1"
                      : ""
                  }`}
                  aria-label={`Open photo ${index + 1} fullscreen`}
                >
                  <img
                    src={photo.imageUrl}
                    alt={photo.alt?.trim() || photo.caption?.trim() || "Photo"}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05040a]/65 to-transparent opacity-70" />
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate px-2.5 pb-2 text-[9px] text-white/70">
                    {photo.caption?.trim() || `Frame ${index + 1}`}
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
