"use client";

import { KeyRound } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";

import {
  changePasswordAction,
  type PasswordActionState,
} from "@/app/admin/(dashboard)/account/actions";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

const initialState: PasswordActionState = {};

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
  }, [state.ok, state.changedAt]);

  const errors = state.fieldErrors ?? {};

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[14px] font-semibold text-white">
            Change password
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-white/35">
            A new password signs out every other session immediately.
          </p>
        </div>
      </div>

      <form ref={formRef} action={action} className="mt-5 space-y-4">
        <Field
          label="Current password"
          htmlFor="currentPassword"
          error={errors.currentPassword}
        >
          <Input
            id="currentPassword"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="New password"
            htmlFor="newPassword"
            error={errors.newPassword}
            meta="10+ characters"
          >
            <Input
              id="newPassword"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
            />
          </Field>

          <Field
            label="Repeat new password"
            htmlFor="confirmPassword"
            error={errors.confirmPassword}
          >
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
            />
          </Field>
        </div>

        {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
        {state.ok ? (
          <FormMessage tone="success">
            Password changed. Other sessions were signed out.
          </FormMessage>
        ) : null}

        <div className="flex justify-end">
          <SubmitButton pendingText="Updating">Update password</SubmitButton>
        </div>
      </form>
    </section>
  );
}
