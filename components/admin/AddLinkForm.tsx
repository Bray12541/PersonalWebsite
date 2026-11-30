"use client";

import { Plus } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import {
  addLinkAction,
  type LinkActionState,
} from "@/app/admin/(dashboard)/links/actions";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";
import { PLATFORMS, platformMeta } from "@/lib/platforms";

const initialState: LinkActionState = {};

export function AddLinkForm() {
  const [state, action] = useActionState(addLinkAction, initialState);
  const [platform, setPlatform] = useState("x");
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    setPlatform("x");
    setUrl("");
    setLabel("");
  }, [state.ok, state.addedAt]);

  const errors = state.fieldErrors ?? {};
  const meta = platformMeta(platform);

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold tracking-tight text-white">
          Add a link
        </h2>
        <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/25">
          {PLATFORMS.length} platforms
        </span>
      </div>

      <form ref={formRef} action={action} className="mt-4 space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
          <Field
            label="Platform"
            htmlFor="platform"
            error={errors.platform}
          >
            <Select
              id="platform"
              name="platform"
              value={platform}
              onChange={(event) => setPlatform(event.target.value)}
            >
              {PLATFORMS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="URL"
            htmlFor="add-url"
            error={errors.url}
          >
            <Input
              id="add-url"
              name="url"
              placeholder={meta.placeholder}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              inputMode={platform === "email" ? "email" : "url"}
              autoComplete="off"
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <Field
            label="Label"
            htmlFor="add-label"
            error={errors.label}
            optional
            className="min-w-[160px] flex-1"
          >
            <Input
              id="add-label"
              name="label"
              placeholder={meta.label}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={40}
            />
          </Field>

          <div className="flex h-11 items-center rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5">
            <Switch
              name="visible"
              label="Visible"
              defaultChecked
              className="gap-3 text-[11px]"
            />
          </div>

          <SubmitButton size="md" pendingText="Adding" className="h-11">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add link
          </SubmitButton>
        </div>

        {state.formError ? <FormMessage>{state.formError}</FormMessage> : null}
        {state.ok ? (
          <FormMessage tone="success">Link added.</FormMessage>
        ) : null}
      </form>
    </section>
  );
}
