"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import {
  createPostAction,
  type PostState,
} from "@/app/admin/(dashboard)/posts/actions";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

const initialState: PostState = {};
const MAX = 500;

/** Admin → Log: write a short status post. */
export function PostComposer() {
  const [state, action] = useActionState(createPostAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setLength(0);
    }
  }, [state.ok, state.savedAt]);

  return (
    <form ref={formRef} action={action} className="panel space-y-3 p-5">
      <Field
        label="New post"
        htmlFor="post-body"
        meta={`${length}/${MAX}`}
        error={errors.body}
      >
        <textarea
          id="post-body"
          name="body"
          rows={3}
          maxLength={MAX}
          required
          placeholder="finally beat the boss"
          onChange={(event) => setLength(event.target.value.length)}
          className="w-full resize-y rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[13px] text-white/85 outline-none transition placeholder:text-white/25 focus:border-violet-400/40"
        />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
          {state.ok ? <FormMessage tone="success">Posted.</FormMessage> : null}
        </div>
        <SubmitButton size="sm" pendingText="Posting">
          Post
        </SubmitButton>
      </div>
    </form>
  );
}
