"use client";

import { useActionState, useEffect, useRef } from "react";

import {
  setSisPasswordAction,
  type SisPasswordState,
} from "@/app/admin/(dashboard)/movies/actions";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

const initialState: SisPasswordState = {};

/** Admin → Movies: the password for the locked Sis Movies tab. */
export function SisPasswordForm({ configured }: { configured: boolean }) {
  const [state, action] = useActionState(setSisPasswordAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok, state.savedAt]);

  return (
    <section className="panel mt-4 p-5">
      <h2 className="text-[13px] font-medium text-white/80">Sis Movies password</h2>
      <p className="mt-1 text-[12px] leading-relaxed text-white/45">
        {configured
          ? "The Sis Movies tab is locked with a password. Changing it signs out everyone who unlocked it."
          : "No password yet, so the Sis Movies tab can't be opened. Turn on “Sis Movies only” on a video to put it there."}
      </p>
      <form ref={formRef} action={action} className="mt-4 flex flex-wrap items-end gap-2">
        <Field
          label={configured ? "New password" : "Password"}
          htmlFor="sis-password"
          error={errors.password}
          className="min-w-[220px] flex-1"
        >
          <Input
            id="sis-password"
            name="password"
            type="password"
            autoComplete="new-password"
            maxLength={128}
          />
        </Field>
        <SubmitButton size="sm" pendingText="Saving" name="intent" value="set">
          {configured ? "Change password" : "Set password"}
        </SubmitButton>
        {configured ? (
          <SubmitButton
            size="sm"
            variant="ghost"
            pendingText="Removing"
            name="intent"
            value="clear"
            formNoValidate
          >
            Remove password
          </SubmitButton>
        ) : null}
      </form>
      {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
      {state.ok ? (
        <FormMessage tone="success">
          {state.cleared ? "Password removed; the tab is locked for everyone." : "Password saved."}
        </FormMessage>
      ) : null}
    </section>
  );
}
