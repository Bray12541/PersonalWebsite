"use client";

import { AtSign } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";

import {
  changeEmailAction,
  type EmailActionState,
} from "@/app/admin/(dashboard)/account/actions";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

const initialState: EmailActionState = {};

export function EmailForm({ email }: { email: string }) {
  const [state, action] = useActionState(changeEmailAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state.ok) return;
    const password = formRef.current?.elements.namedItem("currentPassword");
    if (password instanceof HTMLInputElement) password.value = "";
  }, [state]);

  const errors = state.fieldErrors ?? {};

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
          <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[14px] font-semibold text-white">Login email</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-white/35">
            The address you sign in with. It is never shown on the public page.
          </p>
        </div>
      </div>

      <form ref={formRef} action={action} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="ownerEmail" error={errors.email}>
            <Input
              id="ownerEmail"
              name="email"
              type="email"
              autoComplete="username"
              defaultValue={state.email ?? email}
              required
            />
          </Field>

          <Field
            label="Current password"
            htmlFor="emailCurrentPassword"
            error={errors.currentPassword}
          >
            <Input
              id="emailCurrentPassword"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>
        </div>

        {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
        {state.ok ? (
          <FormMessage tone="success">
            Login email saved. Use it the next time you sign in.
          </FormMessage>
        ) : null}

        <div className="flex justify-end">
          <SubmitButton pendingText="Saving">Update email</SubmitButton>
        </div>
      </form>
    </section>
  );
}
