"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { signGuestbookAction, type GuestbookState } from "@/app/actions";

const initialState: GuestbookState = {};

export function GuestbookForm() {
  const [state, action, pending] = useActionState(
    signGuestbookAction,
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    setLength(0);
  }, [state.ok, state.signedAt]);

  return (
    <form ref={formRef} action={action} className="space-y-2.5" noValidate>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)]">
        <div>
          <label htmlFor="guestbook-name" className="sr-only">
            Name
          </label>
          <input
            id="guestbook-name"
            name="name"
            maxLength={40}
            required
            placeholder="name"
            autoComplete="nickname"
            aria-invalid={Boolean(errors.name)}
            className="term-input w-full"
          />
          {errors.name ? (
            <p className="mt-1 font-mono text-[10px] text-red-300/90">{errors.name}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="guestbook-message" className="sr-only">
            Message
          </label>
          <textarea
            id="guestbook-message"
            name="message"
            maxLength={280}
            required
            rows={2}
            placeholder="leave a message…"
            aria-invalid={Boolean(errors.message)}
            onChange={(event) => setLength(event.target.value.length)}
            className="term-input w-full resize-none"
          />
          {errors.message ? (
            <p className="mt-1 font-mono text-[10px] text-red-300/90">
              {errors.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p
          className="min-w-0 font-mono text-[10px] text-[color:var(--term-muted)]"
          role="status"
        >
          {state.formError ? (
            <span className="text-red-300/90">{state.formError}</span>
          ) : state.ok ? (
            <span className="term-accent">message_posted ✓</span>
          ) : (
            `${length}/280`
          )}
        </p>
        <button type="submit" className="term-button shrink-0" disabled={pending}>
          <span aria-hidden="true">&gt;</span>
          {pending ? "posting…" : "sign"}
        </button>
      </div>
    </form>
  );
}
