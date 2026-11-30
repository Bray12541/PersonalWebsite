"use client";

import { ArrowRight } from "lucide-react";
import { useActionState, useState } from "react";

import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { signInAction, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm() {
  const [state, action] = useActionState(signInAction, initialState);
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="mt-6 space-y-5">
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="owner@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          autoFocus
        />
      </Field>

      <Field label="Password" htmlFor="password">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••••"
          required
        />
      </Field>

      <FormMessage>{state.error}</FormMessage>

      <SubmitButton
        size="lg"
        className="w-full"
        pendingText="Signing in"
      >
        Sign in
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </SubmitButton>
    </form>
  );
}
