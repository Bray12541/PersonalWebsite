"use client";

import { useActionState, useEffect, useRef } from "react";

import { suggestMovieAction, type SuggestionState } from "@/app/actions";

const initialState: SuggestionState = {};

/** Public form for suggesting something to add to Movies & more. */
export function SuggestionForm() {
  const [state, action, pending] = useActionState(suggestMovieAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok, state.sentAt]);

  return (
    <form ref={formRef} action={action} className="space-y-2.5" noValidate>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)]">
        <div>
          <label htmlFor="suggest-title" className="sr-only">
            Movie, show or video
          </label>
          <input
            id="suggest-title"
            name="title"
            maxLength={120}
            required
            placeholder="movie / show / video title"
            aria-invalid={Boolean(errors.title)}
            className="term-input w-full"
          />
          {errors.title ? (
            <p className="mt-1 font-mono text-[10px] text-red-300/90">{errors.title}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="suggest-name" className="sr-only">
            Your name (optional)
          </label>
          <input
            id="suggest-name"
            name="name"
            maxLength={40}
            placeholder="your name (optional)"
            autoComplete="nickname"
            aria-invalid={Boolean(errors.name)}
            className="term-input w-full"
          />
          {errors.name ? (
            <p className="mt-1 font-mono text-[10px] text-red-300/90">{errors.name}</p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="suggest-note" className="sr-only">
          Why (optional)
        </label>
        <textarea
          id="suggest-note"
          name="note"
          maxLength={300}
          rows={2}
          placeholder="why should it be added? (optional)"
          aria-invalid={Boolean(errors.note)}
          className="term-input w-full resize-none"
        />
        {errors.note ? (
          <p className="mt-1 font-mono text-[10px] text-red-300/90">{errors.note}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p
          className="min-w-0 font-mono text-[10px] text-[color:var(--term-muted)]"
          role="status"
        >
          {pending ? (
            "sending…"
          ) : state.formError ? (
            <span className="text-red-300/90">{state.formError}</span>
          ) : state.ok ? (
            <span className="term-accent">
              {state.merged
                ? "already_suggested — your +1 was added ✓"
                : "suggestion_logged ✓"}
            </span>
          ) : (
            "one title per suggestion"
          )}
        </p>
        <button type="submit" className="term-button shrink-0" disabled={pending}>
          <span aria-hidden="true" className="t-hacker">&gt;</span>
          {pending ? "sending…" : "suggest"}
        </button>
      </div>
    </form>
  );
}
