"use client";

import { Loader2, Music2, Trash2, Upload } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";

import {
  removeBackgroundTrackAction,
  saveBackgroundTrackAction,
  type TrackActionState,
} from "@/app/admin/(dashboard)/profile/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

type BackgroundTrackFormProps = {
  trackUrl: string | null;
  title: string;
};

const MAX_MB = 9;

/** "Wilee - Night Drive.mp3" → "Wilee - Night Drive" */
function labelFromFile(name: string) {
  return name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 80);
}

export function BackgroundTrackForm({ trackUrl, title }: BackgroundTrackFormProps) {
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [state, action] = useActionState<TrackActionState, FormData>(
    saveBackgroundTrackAction,
    {},
  );
  const [fileName, setFileName] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [removing, startRemove] = useTransition();

  // Clear the chosen file once a save succeeds.
  useEffect(() => {
    if (state.ok) {
      setFileName(null);
      const input = formRef.current?.querySelector<HTMLInputElement>("input[type=file]");
      if (input) input.value = "";
    }
  }, [state.savedAt, state.ok]);

  const errors = state.fieldErrors ?? {};
  const trackError = localError ?? errors.track;

  return (
    <section className="panel admin-rise p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
          <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">
            Background music
          </h2>
          <p className="mt-0.5 text-[10px] text-white/30">
            Loops on your profile. Browsers start it on a visitor&apos;s first click or
            tap, and visitors can mute it.
          </p>
        </div>
      </div>

      <form ref={formRef} action={action} className="mt-4 space-y-3.5" noValidate>
        {trackUrl ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
            <audio
              src={trackUrl}
              controls
              preload="none"
              className="h-9 min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={removing}
              onClick={() => startRemove(() => removeBackgroundTrackAction())}
            >
              {removing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {removing ? "Removing" : "Remove"}
            </Button>
          </div>
        ) : null}

        <div>
          <label
            htmlFor={inputId}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-4 py-3.5 transition",
              trackError
                ? "border-red-400/40 bg-red-500/[0.04]"
                : "border-white/15 bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.04]",
            )}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/60">
              <Upload className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium text-white/80">
                {fileName ?? (trackUrl ? "Replace the track" : "Choose an MP3")}
              </span>
              <span className="block text-[11px] text-white/35">
                MP3 up to {MAX_MB} MB
              </span>
            </span>
          </label>
          <input
            id={inputId}
            name="track"
            type="file"
            accept="audio/mpeg,.mp3"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              setLocalError(null);
              if (!file) {
                setFileName(null);
                return;
              }
              if (file.size > MAX_MB * 1024 * 1024) {
                setLocalError(`That track is larger than ${MAX_MB} MB.`);
                event.target.value = "";
                setFileName(null);
                return;
              }
              setFileName(file.name);
              if (titleRef.current && !titleRef.current.value) {
                titleRef.current.value = labelFromFile(file.name);
              }
            }}
          />
          {trackError ? (
            <p className="mt-1.5 text-[11px] text-rose-300" role="alert">
              {trackError}
            </p>
          ) : null}
        </div>

        <Field label="Label" htmlFor="track-title" error={errors.title} optional>
          <Input
            ref={titleRef}
            id="track-title"
            name="title"
            defaultValue={title}
            placeholder="Wilee - Night Drive"
            maxLength={80}
          />
        </Field>

        <div className="flex justify-end">
          <SubmitButton size="md" pendingText="Saving" disabled={Boolean(localError)}>
            Save music
          </SubmitButton>
        </div>

        {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
        {state.ok ? <FormMessage tone="success">Background music saved.</FormMessage> : null}
      </form>
    </section>
  );
}
