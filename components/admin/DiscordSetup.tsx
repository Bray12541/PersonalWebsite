import { MessageCircle } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";

type DiscordSetupProps = {
  configured: boolean;
  redirectUri: string | null;
};

const stepNumber =
  "mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-white/10 font-mono text-[9px] text-white/35";

export function DiscordSetup({ configured, redirectUri }: DiscordSetupProps) {
  if (configured) {
    return (
      <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/55">
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13px] font-medium text-white/80">
                Discord avatar &amp; banner
              </p>
              <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-white/35">
                Import your current Discord profile picture and banner. Only the
                CDN image URLs are stored — the access token is discarded.
              </p>
            </div>
          </div>
          {redirectUri ? (
            <a
              href="/admin/discord/start"
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              Connect Discord
            </a>
          ) : null}
        </div>

        {redirectUri ? null : (
          <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-200/80">
            Set <code className="font-mono text-[10px]">APP_URL</code> in{" "}
            <code className="font-mono text-[10px]">.env</code> to the origin you
            open the admin on, then restart. The redirect URL is required before
            Discord can be connected.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
      <div className="flex items-center gap-2">
        <span className="label-mono">Discord avatar &amp; banner</span>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-white/35">
        A one-time setup unlocks importing your Discord profile picture and
        banner.
      </p>

      <ol className="mt-3.5 space-y-2.5 text-[11px] leading-relaxed text-white/45">
        <li className="flex gap-2.5">
          <span className={stepNumber}>1</span>
          <span>
            Create an application at{" "}
            <a
              href="https://discord.com/developers/applications"
              target="_blank"
              rel="noreferrer"
              className="text-white/70 underline decoration-white/25 underline-offset-2 transition hover:text-white"
            >
              discord.com/developers/applications
            </a>
            .
          </span>
        </li>
        <li className="flex gap-2.5">
          <span className={stepNumber}>2</span>
          <span>
            Open{" "}
            <span className="text-white/70">OAuth2 → General</span> and add this
            exact redirect URL under{" "}
            <span className="text-white/70">Redirects</span>.
          </span>
        </li>
        <li className="flex gap-2.5">
          <span className={stepNumber}>3</span>
          <span>
            Copy the client id and secret into{" "}
            <code className="font-mono text-[10px] text-white/65">
              DISCORD_CLIENT_ID
            </code>{" "}
            and{" "}
            <code className="font-mono text-[10px] text-white/65">
              DISCORD_CLIENT_SECRET
            </code>{" "}
            in <code className="font-mono text-[10px] text-white/65">.env</code>,
            then restart the server.
          </span>
        </li>
      </ol>

      {redirectUri ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/40 py-1.5 pl-3 pr-1.5">
          <code className="min-w-0 flex-1 break-all font-mono text-[10px] leading-relaxed text-white/55">
            {redirectUri}
          </code>
          <CopyButton
            value={redirectUri}
            label="Copy"
            className="shrink-0 border-white/10 bg-white/[0.04] text-white/60"
          />
        </div>
      ) : (
        <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-200/80">
          Set{" "}
          <code className="font-mono text-[10px]">APP_URL</code> in{" "}
          <code className="font-mono text-[10px]">.env</code> to the origin you
          open the admin on, then restart to generate your redirect URL.
        </p>
      )}

      <p className="mt-3 border-t border-white/[0.05] pt-3 text-[10px] leading-relaxed text-white/40">
        Only need the avatar? Paste a direct image URL into Avatar URL above — no
        Discord application required. Discord banners have no public URL, so
        those need the OAuth flow.
      </p>
    </div>
  );
}
