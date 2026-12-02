"use client";

/* eslint-disable @next/next/no-img-element */

import { ImagePlus, Link2, Loader2, Plus, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import {
  addGalleryPhotoAction,
  uploadGalleryPhotoAction,
  type GalleryActionState,
} from "@/app/admin/(dashboard)/gallery/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** Longest edge after resizing; plenty for the photo wall and the viewer. */
const MAX_EDGE = 2560;
const MAX_BYTES = 8 * 1024 * 1024;
/** Photos prepared and sent at the same time; low enough for a phone's memory. */
const UPLOAD_CONCURRENCY = 2;
/** Thumbnails drawn while choosing; drawing hundreds of full photos can crash a phone tab. */
const PREVIEW_LIMIT = 24;
const PASSTHROUGH_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

type Picked = { id: string; file: File; preview: string };

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, quality),
  );
}

/**
 * Resize a camera photo in the browser and re-encode it. Re-encoding also
 * drops EXIF metadata such as GPS location, and applies the photo's rotation.
 */
async function preparePhoto(file: File): Promise<Blob> {
  // Keep GIFs as they are so animation survives.
  if (file.type === "image/gif" && file.size <= MAX_BYTES) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (PASSTHROUGH_TYPES.has(file.type) && file.size <= MAX_BYTES) return file;
    throw new Error(
      `${file.name || "That photo"} can't be read here. Save it as JPEG and try again.`,
    );
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't prepare photos.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  if (file.type === "image/png") {
    const png = await canvasBlob(canvas, "image/png");
    if (png && png.size <= MAX_BYTES) return png;
  }

  const jpeg = await canvasBlob(canvas, "image/jpeg", 0.86);
  if (!jpeg) throw new Error("This browser can't prepare photos.");
  return jpeg;
}

export function AddGalleryPhotoForm() {
  const router = useRouter();
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [picked, setPicked] = useState<Picked[]>([]);
  const [useLink, setUseLink] = useState(false);
  const [visible, setVisible] = useState(true);
  const [state, setState] = useState<GalleryActionState>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [added, setAdded] = useState(0);
  const [pending, startTransition] = useTransition();

  const errors = state.fieldErrors ?? {};

  // Release preview URLs if the page is left with photos still selected.
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  useEffect(
    () => () =>
      pickedRef.current.forEach((item) => URL.revokeObjectURL(item.preview)),
    [],
  );

  function choose(files: FileList | null) {
    if (!files?.length) return;
    const next = Array.from(files)
      .filter((file) => file.type.startsWith("image/") || file.type === "")
      .map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        preview: URL.createObjectURL(file),
      }));
    setPicked((current) => [...current, ...next]);
    setState({});
    setAdded(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function remove(id: string) {
    setPicked((current) => {
      current
        .filter((item) => item.id === id)
        .forEach((item) => URL.revokeObjectURL(item.preview));
      return current.filter((item) => item.id !== id);
    });
  }

  function reset() {
    formRef.current?.reset();
    pickedRef.current.forEach((item) => URL.revokeObjectURL(item.preview));
    setPicked([]);
    setVisible(true);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    startTransition(async () => {
      setState({});
      setAdded(0);

      if (useLink) {
        const result = await addGalleryPhotoAction({}, form);
        setState(result);
        if (result.ok) {
          setAdded(1);
          reset();
          router.refresh();
        }
        return;
      }

      if (picked.length === 0) {
        setState({ fieldErrors: { photo: "Choose at least one photo." } });
        return;
      }

      const caption = String(form.get("caption") ?? "");
      const alt = String(form.get("alt") ?? "");
      const total = picked.length;
      const queue = [...picked];
      const failed: { item: Picked; message: string }[] = [];
      let done = 0;
      let finished = 0;

      const report = () =>
        setProgress(
          total > 1
            ? `Uploading ${Math.min(finished + 1, total)} of ${total}`
            : "Uploading",
        );
      report();

      async function uploadOne(item: Picked) {
        let blob: Blob;
        try {
          blob = await preparePhoto(item.file);
        } catch (error) {
          return error instanceof Error ? error.message : "That photo can't be read.";
        }

        const body = new FormData();
        body.set("photo", blob, item.file.name || "photo");
        body.set("caption", caption);
        body.set("alt", alt);
        if (visible) body.set("visible", "on");

        try {
          const result = await uploadGalleryPhotoAction({}, body);
          if (result.ok) return null;
          return (
            result.fieldErrors?.photo ??
            result.formError ??
            Object.values(result.fieldErrors ?? {})[0] ??
            "The upload failed."
          );
        } catch {
          return "The upload failed. Check your connection and try again.";
        }
      }

      // A failed photo is kept for a retry; the rest of the batch carries on.
      async function worker() {
        for (let item = queue.shift(); item; item = queue.shift()) {
          const error = await uploadOne(item);
          if (error) {
            failed.push({ item, message: error });
          } else {
            done += 1;
            URL.revokeObjectURL(item.preview);
          }
          finished += 1;
          report();
        }
      }

      await Promise.all(
        Array.from({ length: Math.min(UPLOAD_CONCURRENCY, total) }, worker),
      );

      setProgress(null);
      setAdded(done);

      const first = failed[0];
      if (first) {
        setState({
          formError:
            failed.length === 1
              ? `${first.item.file.name || "One photo"}: ${first.message}`
              : `${failed.length} photos weren't uploaded and are still selected to retry. First problem — ${first.item.file.name || "a photo"}: ${first.message}`,
        });
      }

      const failedIds = new Set(failed.map(({ item }) => item.id));
      setPicked(picked.filter((item) => failedIds.has(item.id)));
      if (failed.length === 0) reset();
      if (done > 0) router.refresh();
    });
  }

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-white">
              Add photos
            </h2>
            <p className="mt-0.5 text-[10px] text-white/30">
              Upload from your phone or computer, or paste a link.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setUseLink((value) => !value);
            setState({});
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white/40 transition hover:bg-white/[0.04] hover:text-white/75"
        >
          {useLink ? (
            <>
              <Upload className="h-3 w-3" aria-hidden="true" />
              Upload instead
            </>
          ) : (
            <>
              <Link2 className="h-3 w-3" aria-hidden="true" />
              Use a link
            </>
          )}
        </button>
      </div>

      <form
        ref={formRef}
        onSubmit={submit}
        className="mt-4 space-y-3.5"
        noValidate
      >
        {useLink ? (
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
              inputMode="url"
            />
          </Field>
        ) : (
          <div>
            <label
              htmlFor={inputId}
              className={cn(
                "flex min-h-[132px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition",
                errors.photo
                  ? "border-red-400/40 bg-red-500/[0.04]"
                  : "border-white/15 bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.04]",
                pending && "pointer-events-none opacity-60",
              )}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                choose(event.dataTransfer.files);
              }}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/60">
                <Upload className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-[13px] font-medium text-white/80">
                {picked.length > 0 ? "Add more photos" : "Choose photos"}
              </span>
              <span className="text-[11px] text-white/35">
                Camera roll, camera or files · several at once
              </span>
            </label>
            <input
              ref={fileInputRef}
              id={inputId}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={pending}
              onChange={(event) => choose(event.target.files)}
            />
            {errors.photo ? (
              <p className="mt-1.5 text-[11px] text-red-300/90" role="alert">
                {errors.photo}
              </p>
            ) : null}

            {picked.length > 0 ? (
              <div className="mt-3 flex items-center justify-between gap-3 text-[11px] text-white/45">
                <span>
                  {picked.length === 1
                    ? "1 photo selected"
                    : `${picked.length} photos selected`}
                </span>
                <button
                  type="button"
                  onClick={reset}
                  disabled={pending}
                  className="rounded-md px-2 py-1 text-white/45 transition hover:bg-white/[0.04] hover:text-white/80 disabled:opacity-50"
                >
                  Clear all
                </button>
              </div>
            ) : null}

            {picked.length > 0 ? (
              <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {picked.slice(0, PREVIEW_LIMIT).map((item) => (
                  <li
                    key={item.id}
                    className="relative aspect-square overflow-hidden rounded-lg border border-white/10 bg-black/40"
                  >
                    <img
                      src={item.preview}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      disabled={pending}
                      aria-label={`Remove ${item.file.name || "photo"}`}
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white/80 transition hover:bg-black"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {picked.length > PREVIEW_LIMIT ? (
              <p className="mt-2 text-[10px] text-white/30">
                Showing the first {PREVIEW_LIMIT}. All {picked.length} will be
                uploaded.
              </p>
            ) : null}
          </div>
        )}

        <div className="grid gap-3.5 sm:grid-cols-2">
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

          <Field
            label="Alt text"
            htmlFor="gallery-alt"
            error={errors.alt}
            optional
          >
            <Input
              id="gallery-alt"
              name="alt"
              placeholder="Describe the image for screen readers"
              maxLength={160}
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <div className="flex h-11 items-center rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5">
            <Switch
              name="visible"
              label="Visible"
              checked={visible}
              onCheckedChange={setVisible}
              className="gap-3 text-[11px]"
            />
          </div>

          <Button
            type="submit"
            size="md"
            className="h-11 flex-1 sm:flex-none"
            disabled={pending}
          >
            {pending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                {progress ?? "Adding"}
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {useLink
                  ? "Add photo"
                  : picked.length > 1
                    ? `Add ${picked.length} photos`
                    : "Add photo"}
              </>
            )}
          </Button>
        </div>

        {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
        {added > 0 && !pending ? (
          <FormMessage tone="success">
            {added === 1 ? "Photo added." : `${added} photos added.`}
          </FormMessage>
        ) : null}
      </form>
    </section>
  );
}
