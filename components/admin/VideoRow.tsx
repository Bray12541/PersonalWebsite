"use client";

/* eslint-disable @next/next/no-img-element */

import { ExternalLink, Film, RotateCcw, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";

import {
  deleteVideoAction,
  retryVideoAction,
  updateVideoAction,
  type VideoActionState,
} from "@/app/admin/(dashboard)/movies/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export type AdminVideo = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  progress: number;
  error: string | null;
  visible: boolean;
  sisOnly: boolean;
  hasPoster: boolean;
  duration: string | null;
  size: string;
  views: number;
};

const STATUS: Record<string, { label: string; tone: string }> = {
  uploading: { label: "Uploading", tone: "border-white/15 bg-white/[0.04] text-white/50" },
  downloading: { label: "Downloading to PC", tone: "border-violet-300/20 bg-violet-400/[0.08] text-violet-200" },
  queued: { label: "Waiting to convert", tone: "border-white/10 bg-white/[0.04] text-white/55" },
  processing: { label: "Converting", tone: "border-sky-300/20 bg-sky-400/[0.08] text-sky-200" },
  ready: { label: "Ready", tone: "border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300" },
  failed: { label: "Failed", tone: "border-red-400/25 bg-red-500/[0.08] text-red-300" },
};

const initialState: VideoActionState = {};

export function VideoRow({ video }: { video: AdminVideo }) {
  const [state, action] = useActionState(updateVideoAction, initialState);
  const [visible, setVisible] = useState(video.visible);
  const errors = state.fieldErrors ?? {};
  const status = STATUS[video.status] ?? STATUS.uploading!;

  useEffect(() => setVisible(video.visible), [video.visible]);
  const [sisOnly, setSisOnly] = useState(video.sisOnly);
  useEffect(() => setSisOnly(video.sisOnly), [video.sisOnly]);

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.03]">
          {video.hasPoster && video.status === "ready" ? (
            <img
              src={`/movies/${video.id}/poster`}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <Film className="h-4 w-4 text-white/25" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-white/85">{video.title}</p>
          <p className="mt-0.5 font-mono text-[10px] text-white/35">
            {[video.duration, video.size, video.status === "ready" ? `${video.views} views` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]",
            status.tone,
          )}
        >
          {video.status === "processing" || video.status === "downloading" ? `${status.label} ${video.progress}%` : status.label}
        </span>
        {video.status === "ready" && video.visible ? (
          <a
            href={`/movies/${video.id}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${video.title}`}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition hover:bg-white/[0.06] hover:text-white/80"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : null}
      </div>

      {video.status === "processing" || video.status === "downloading" ? (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-violet-300/70 transition-[width] duration-700"
            style={{ width: `${video.progress}%` }}
          />
        </div>
      ) : null}

      {video.status === "failed" && video.error ? (
        <div className="mt-3">
          <FormMessage>{video.error}</FormMessage>
        </div>
      ) : null}

      <form action={action} className="mt-4 space-y-3">
        <input type="hidden" name="id" value={video.id} />
        <Field label="Title" htmlFor={`title-${video.id}`} error={errors.title}>
          <Input
            id={`title-${video.id}`}
            name="title"
            defaultValue={video.title}
            maxLength={120}
          />
        </Field>
        <Field
          label="Description"
          htmlFor={`description-${video.id}`}
          error={errors.description}
          optional
        >
          <Textarea
            id={`description-${video.id}`}
            name="description"
            defaultValue={video.description ?? ""}
            maxLength={1000}
            rows={2}
          />
        </Field>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex h-9 items-center rounded-xl border border-white/[0.07] bg-white/[0.02] px-3">
            <Switch
              name="visible"
              label="Visible"
              checked={visible}
              onCheckedChange={setVisible}
              className="gap-3 text-[11px]"
            />
          </div>
          <div className="mr-auto flex h-9 items-center rounded-xl border border-white/[0.07] bg-white/[0.02] px-3">
            <Switch
              name="sisOnly"
              label="Sis Movies only"
              checked={sisOnly}
              onCheckedChange={setSisOnly}
              className="gap-3 text-[11px]"
            />
          </div>
          <SubmitButton size="sm" variant="secondary" pendingText="Saving">
            Save
          </SubmitButton>
        </div>
        {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
        {state.ok ? <FormMessage tone="success">Saved.</FormMessage> : null}
      </form>

      <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-white/[0.05] pt-3">
        {video.status === "failed" ? (
          <form action={retryVideoAction}>
            <input type="hidden" name="id" value={video.id} />
            <SubmitButton size="sm" variant="secondary" pendingText="Retrying">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </SubmitButton>
          </form>
        ) : null}
        <form action={deleteVideoAction}>
          <input type="hidden" name="id" value={video.id} />
          <ConfirmSubmit
            size="sm"
            variant="secondary"
            pendingText="Deleting"
            message={`Delete "${video.title}"? The video file is removed from the D: drive and can't be recovered.`}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </ConfirmSubmit>
        </form>
      </div>
    </div>
  );
}
