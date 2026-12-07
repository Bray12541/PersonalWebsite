"use client";

import { useActionState } from "react";

import { unlockSisMoviesAction, type SisUnlockState } from "@/app/movies/actions";

const initialState: SisUnlockState = {};

/** Password prompt for the locked Sis Movies tab. */
export function SisUnlockForm() {
  const [state, action, pending] = useActionState(unlockSisMoviesAction, initialState);

  return (
    <form action={action} className="mt-5 space-y-2.5">
      <label htmlFor="sis-password" className="sr-only">
        Password
      </label>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <input
          id="sis-password"
          name="password"
          type="password"
          required
          maxLength={128}
          autoComplete="current-password"
          placeholder="password"
          aria-invalid={Boolean(state.error)}
          className="term-input w-full sm:max-w-xs"
        />
        <button type="submit" className="term-button shrink-0" disabled={pending}>
          <span aria-hidden="true" className="t-hacker">&gt;</span>
          {pending ? "checking…" : "unlock"}
        </button>
      </div>
      <p
        key={state.attemptedAt}
        role="status"
        className="font-mono text-[10px] text-[color:var(--term-muted)]"
      >
        {pending ? (
          "verifying…"
        ) : state.error ? (
          <span className="text-red-300/90">{state.error}</span>
        ) : (
          "stays unlocked on this device for 30 days"
        )}
      </p>
    </form>
  );
}
