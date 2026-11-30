"use client";

/* eslint-disable @next/next/no-img-element */

import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Trash2,
} from "lucide-react";
import { useActionState, useEffect, useState } from "react";

import {
  deleteGalleryPhotoAction,
  moveGalleryPhotoAction,
  toggleGalleryPhotoAction,
  updateGalleryPhotoAction,
  type GalleryActionState,
} from "@/app/admin/(dashboard)/gallery/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

type GalleryPhotoRowProps = {
  photo: {
    id: string;
    imageUrl: string;
    caption: string | null;
    alt: string | null;
    visible: boolean;
  };
  canMoveUp: boolean;
  canMoveDown: boolean;
};

const initialState: GalleryActionState = {};

export function GalleryPhotoRow({
  photo,
  canMoveUp,
  canMoveDown,
}: GalleryPhotoRowProps) {
  const [state, action] = useActionState(
    updateGalleryPhotoAction,
    initialState,
  );
  const [imageUrl, setImageUrl] = useState(photo.imageUrl);
  const [caption, setCaption] = useState(photo.caption ?? "");
  const [alt, setAlt] = useState(photo.alt ?? "");

  useEffect(() => {
    setImageUrl(photo.imageUrl);
    setCaption(photo.caption ?? "");
    setAlt(photo.alt ?? "");
  }, [photo.imageUrl, photo.caption, photo.alt]);

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.03]">
          <img
            src={photo.imageUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        </span>

        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-white/80">
          {photo.caption?.trim() || "Untitled frame"}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]",
            photo.visible
              ? "border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300"
              : "border-white/10 bg-white/[0.03] text-white/35",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-1 w-1 rounded-full",
              photo.visible ? "bg-emerald-300" : "bg-white/30",
            )}
          />
          {photo.visible ? "Visible" : "Hidden"}
        </span>

        {state.ok ? (
          <span className="text-[10px] text-emerald-300" role="status">
            Saved
          </span>
        ) : null}
      </div>

      <form action={action} className="mt-4">
        <input type="hidden" name="id" value={photo.id} />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_auto] lg:items-end">
          <Field
            label="Image URL"
            htmlFor={`gallery-image-${photo.id}`}
            error={state.fieldErrors?.imageUrl}
          >
            <Input
              id={`gallery-image-${photo.id}`}
              name="imageUrl"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              autoComplete="off"
            />
          </Field>

          <Field
            label="Caption"
            htmlFor={`gallery-caption-${photo.id}`}
            error={state.fieldErrors?.caption}
            optional
          >
            <Input
              id={`gallery-caption-${photo.id}`}
              name="caption"
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={120}
            />
          </Field>

          <Field
            label="Alt text"
            htmlFor={`gallery-alt-${photo.id}`}
            error={state.fieldErrors?.alt}
            optional
          >
            <Input
              id={`gallery-alt-${photo.id}`}
              name="alt"
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              maxLength={160}
            />
          </Field>

          <SubmitButton size="md" pendingText="Saving" className="h-11">
            Save
          </SubmitButton>
        </div>

        {state.formError ? (
          <FormMessage className="mt-3">{state.formError}</FormMessage>
        ) : null}
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
        <div className="flex items-center gap-1">
          <form action={moveGalleryPhotoAction}>
            <input type="hidden" name="id" value={photo.id} />
            <input type="hidden" name="direction" value="up" />
            <SubmitButton
              variant="ghost"
              size="icon"
              aria-label="Move photo up"
              title="Move up"
              disabled={!canMoveUp}
              pendingText=""
              className="h-7 w-7 text-white/30 hover:text-white/70"
            >
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            </SubmitButton>
          </form>

          <form action={moveGalleryPhotoAction}>
            <input type="hidden" name="id" value={photo.id} />
            <input type="hidden" name="direction" value="down" />
            <SubmitButton
              variant="ghost"
              size="icon"
              aria-label="Move photo down"
              title="Move down"
              disabled={!canMoveDown}
              pendingText=""
              className="h-7 w-7 text-white/30 hover:text-white/70"
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </SubmitButton>
          </form>
        </div>

        <div className="flex items-center gap-2">
          <form action={toggleGalleryPhotoAction}>
            <input type="hidden" name="id" value={photo.id} />
            <SubmitButton
              variant="ghost"
              size="sm"
              pendingText="Updating"
              className="h-7 gap-1.5 px-2 text-[11px] text-white/40 hover:text-white/75"
            >
              {photo.visible ? (
                <EyeOff className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Eye className="h-3 w-3" aria-hidden="true" />
              )}
              {photo.visible ? "Hide" : "Show"}
            </SubmitButton>
          </form>

          <form action={deleteGalleryPhotoAction}>
            <input type="hidden" name="id" value={photo.id} />
            <ConfirmSubmit
              message="Delete this photo? This cannot be undone."
              variant="ghost"
              size="sm"
              pendingText="Deleting"
              className="h-7 gap-1.5 px-2 text-[11px] text-rose-300/60 hover:text-rose-200"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Delete
            </ConfirmSubmit>
          </form>
        </div>
      </div>
    </div>
  );
}
