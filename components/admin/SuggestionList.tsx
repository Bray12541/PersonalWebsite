import { Check, Lightbulb, RotateCcw, Trash2, X } from "lucide-react";

import {
  deleteSuggestionAction,
  setSuggestionStatusAction,
} from "@/app/admin/(dashboard)/movies/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

export type AdminSuggestion = {
  id: string;
  title: string;
  note: string | null;
  name: string | null;
  status: string;
  likes: number;
  createdAt: Date;
};

const STATUS_STYLE: Record<string, string> = {
  open: "border-violet-300/30 text-violet-200/90",
  added: "border-emerald-300/30 text-emerald-200/90",
  declined: "border-white/10 text-white/35",
};

function StatusButton({
  id,
  status,
  label,
  icon,
}: {
  id: string;
  status: string;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <form action={setSuggestionStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton size="sm" variant="secondary" pendingText="Saving">
        {icon}
        {label}
      </SubmitButton>
    </form>
  );
}

/** Visitor suggestions for Movies & more, in the admin. */
export function SuggestionList({ suggestions }: { suggestions: AdminSuggestion[] }) {
  const open = suggestions.filter((item) => item.status === "open").length;

  return (
    <section className="panel mt-4 p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
          <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">
            Suggestions
          </h2>
          <p className="mt-0.5 text-[10px] text-white/30">
            {open} open · visitors suggest on the public Suggestions tab and +1 each other.
            Mark one added once you upload it.
          </p>
        </div>
      </div>

      {suggestions.length === 0 ? (
        <p className="mt-4 text-[12px] text-white/40">No suggestions yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-white/[0.05]">
          {suggestions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start gap-3 py-3">
              <span className="w-10 shrink-0 pt-0.5 text-center font-mono text-[12px] text-white/70">
                +{item.likes}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-white/90">
                  <span className="[overflow-wrap:anywhere]">{item.title}</span>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-wider",
                      STATUS_STYLE[item.status] ?? STATUS_STYLE.open,
                    )}
                  >
                    {item.status}
                  </span>
                </p>
                {item.note ? (
                  <p className="mt-0.5 text-[12px] text-white/50 [overflow-wrap:anywhere]">
                    {item.note}
                  </p>
                ) : null}
                <p className="mt-0.5 text-[10px] text-white/30">
                  {item.name ? `${item.name} · ` : ""}
                  {item.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {item.status !== "added" ? (
                  <StatusButton
                    id={item.id}
                    status="added"
                    label="Added"
                    icon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  />
                ) : null}
                {item.status === "open" ? (
                  <StatusButton
                    id={item.id}
                    status="declined"
                    label="Decline"
                    icon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
                  />
                ) : (
                  <StatusButton
                    id={item.id}
                    status="open"
                    label="Reopen"
                    icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                  />
                )}
                <form action={deleteSuggestionAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <ConfirmSubmit
                    size="sm"
                    variant="ghost"
                    pendingText="Deleting"
                    aria-label={`Delete suggestion ${item.title}`}
                    message={`Delete the suggestion "${item.title}"?`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </ConfirmSubmit>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
