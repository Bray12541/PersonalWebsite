"use client";

import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Trash2,
} from "lucide-react";
import { useActionState, useEffect, useState } from "react";

import {
  deleteLinkAction,
  moveLinkAction,
  toggleLinkAction,
  updateLinkAction,
  type LinkActionState,
} from "@/app/admin/(dashboard)/links/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { PlatformGlyph } from "@/components/public/PlatformGlyph";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { platformMeta } from "@/lib/platforms";
import { cn } from "@/lib/utils";

type LinkRowProps = {
  link: {
    id: string;
    platform: string;
    label: string | null;
    url: string;
    visible: boolean;
    clicks: number;
  };
  iconPath: string | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
};

const initialState: LinkActionState = {};

export function LinkRow({
  link,
  iconPath,
  canMoveUp,
  canMoveDown,
}: LinkRowProps) {
  const [state, action] = useActionState(updateLinkAction, initialState);
  const [url, setUrl] = useState(link.url);
  const [label, setLabel] = useState(link.label ?? "");
  const meta = platformMeta(link.platform);
  const displayLabel = link.label?.trim() || meta.label;

  useEffect(() => {
    setUrl(link.url);
    setLabel(link.label ?? "");
  }, [link.url, link.label]);

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-white/60">
          <PlatformGlyph
            platform={link.platform}
            path={iconPath}
            className="h-3.5 w-3.5"
          />
        </span>

        <span className="text-[13px] font-medium text-white/80">
          {displayLabel}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]",
            link.visible
              ? "border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300"
              : "border-white/10 bg-white/[0.03] text-white/35",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-1 w-1 rounded-full",
              link.visible ? "bg-emerald-300" : "bg-white/30",
            )}
          />
          {link.visible ? "Active" : "Paused"}
        </span>

        <span className="font-mono text-[10px] tabular-nums text-white/35">
          {link.clicks} {link.clicks === 1 ? "click" : "clicks"}
        </span>

        {state.ok ? (
          <span className="ml-auto text-[10px] text-emerald-300" role="status">
            Saved
          </span>
        ) : null}
      </div>

      <form action={action} className="mt-4">
        <input type="hidden" name="id" value={link.id} />
        <input type="hidden" name="platform" value={link.platform} />
        <input
          type="hidden"
          name="visible"
          value={link.visible ? "on" : "off"}
        />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_auto] lg:items-end">
          <Field
            label="URL"
            htmlFor={`url-${link.id}`}
            error={state.fieldErrors?.url}
          >
            <Input
              id={`url-${link.id}`}
              name="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              autoComplete="off"
            />
          </Field>

          <Field
            label="Label"
            htmlFor={`label-${link.id}`}
            error={state.fieldErrors?.label}
            optional
          >
            <Input
              id={`label-${link.id}`}
              name="label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={40}
            />
          </Field>

          <SubmitButton size="md" pendingText="Saving" className="h-11">
            Save
          </SubmitButton>
        </div>

        {state.formError ? (
          <FormMessage className="mt-3">{state.formError}</FormMessage>
        ) : null}
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
        <div className="flex items-center gap-1">
          <form action={moveLinkAction}>
            <input type="hidden" name="id" value={link.id} />
            <input type="hidden" name="direction" value="up" />
            <SubmitButton
              variant="ghost"
              size="icon"
              aria-label={`Move ${displayLabel} up`}
              title="Move up"
              disabled={!canMoveUp}
              pendingText=""
              className="h-7 w-7 text-white/30 hover:text-white/70"
            >
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            </SubmitButton>
          </form>

          <form action={moveLinkAction}>
            <input type="hidden" name="id" value={link.id} />
            <input type="hidden" name="direction" value="down" />
            <SubmitButton
              variant="ghost"
              size="icon"
              aria-label={`Move ${displayLabel} down`}
              title="Move down"
              disabled={!canMoveDown}
              pendingText=""
              className="h-7 w-7 text-white/30 hover:text-white/70"
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </SubmitButton>
          </form>
        </div>

        <div className="flex items-center gap-2">
          <form action={toggleLinkAction}>
            <input type="hidden" name="id" value={link.id} />
            <SubmitButton
              variant="ghost"
              size="sm"
              pendingText="Updating"
              className="h-7 gap-1.5 px-2 text-[11px] text-white/40 hover:text-white/75"
            >
              {link.visible ? (
                <Pause className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Play className="h-3 w-3" aria-hidden="true" />
              )}
              {link.visible ? "Pause" : "Activate"}
            </SubmitButton>
          </form>

          <form action={deleteLinkAction}>
            <input type="hidden" name="id" value={link.id} />
            <ConfirmSubmit
              message={`Delete the ${displayLabel} link? This cannot be undone.`}
              variant="ghost"
              size="sm"
              pendingText="Deleting"
              className="h-7 gap-1.5 px-2 text-[11px] text-rose-300/60 hover:text-rose-200"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Delete
            </ConfirmSubmit>
          </form>
        </div>
      </div>
    </div>
  );
}
