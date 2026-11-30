"use client";

import { ImagePlus, Plus } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import {
  addGalleryPhotoAction,
  type GalleryActionState,
} from "@/app/admin/(dashboard)/gallery/actions";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";

const initialState: GalleryActionState = {};

export function AddGalleryPhotoForm() {
  const [state, action] = useActionState(
    addGalleryPhotoAction,
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [visible, setVisible] = useState(true);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    setVisible(true);
  }, [state.ok, state.addedAt]);

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-white">
              Add a photo
            </h2>
            <p className="mt-0.5 text-[10px] text-white/30">
              Paste an image URL or a path under /public.
            </p>
          </div>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/20">
          Frame
        </span>
      </div>

      <form ref={formRef} action={action} className="mt-4 space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Field
            label="Image URL"
            htmlFor="gallery-image"
            error={errors.imageUrl}
            meta="https:// or /path"
          >
            <Input
              id="gallery-image"
              name="imageUrl"
              placeholder="https://images.example.com/photo.jpg"
              autoComplete="off"
            />
          </Field>

          <Field
            label="Caption"
            htmlFor="gallery-caption"
            error={errors.caption}
            optional
          >
            <Input
              id="gallery-caption"
              name="caption"
              placeholder="Late walk, November"
              maxLength={120}
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <Field
            label="Alt text"
            htmlFor="gallery-alt"
            error={errors.alt}
            optional
            className="min-w-[220px] flex-1"
          >
            <Input
              id="gallery-alt"
              name="alt"
              placeholder="Describe the image for screen readers"
              maxLength={160}
            />
          </Field>

          <div className="flex h-11 items-center rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5">
            <Switch
              name="visible"
              label="Visible"
              checked={visible}
              onCheckedChange={setVisible}
              className="gap-3 text-[11px]"
            />
          </div>

          <SubmitButton size="md" pendingText="Adding" className="h-11">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add photo
          </SubmitButton>
        </div>

        {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
        {state.ok ? (
          <FormMessage tone="success">Photo added.</FormMessage>
        ) : null}
      </form>
    </section>
  );
}
