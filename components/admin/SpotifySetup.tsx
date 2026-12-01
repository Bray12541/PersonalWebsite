"use client";

import { Loader2, Radio } from "lucide-react";
import { useTransition } from "react";

import { disconnectSpotifyAction } from "@/app/admin/(dashboard)/profile/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";

type SpotifySetupProps = {
  configured: boolean;
  connectedAt: string | null;
  redirectUri: string | null;
};

const stepNumber =
  "mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-white/10 font-mono text-[9px] text-white/35";
const code = "font-mono text-[10px] text-white/65";

function formatConnected(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function DisconnectButton() {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(() => disconnectSpotifyAction())}
    >
      {pending ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Disconnecting
        </>
      ) : (
        "Disconnect"
      )}
    </Button>
  );
}

export function SpotifySetup({
  configured,
  connectedAt,
  redirectUri,
}: SpotifySetupProps) {
  const connectedLabel = connectedAt ? formatConnected(connectedAt) : null;

  if (configured) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/55">
              <Radio className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="flex items-center gap-2 text-[13px] font-medium text-white/80">
                Live from Spotify
                {connectedAt ? (
                  <span className="rounded-full border border-emerald-300/25 bg-emerald-400/[0.08] px-2 py-px font-mono text-[9px] uppercase tracking-[0.12em] text-emerald-200/80">
                    Connected
                  </span>
                ) : null}
              </p>
              <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-white/35">
                {connectedAt
                  ? `Showing what you play on Spotify, with artwork and progress${
                      connectedLabel ? ` (linked ${connectedLabel})` : ""
                    }. The fields below show when nothing has played recently or Spotify can't be reached.`
                  : "Show your current Spotify track with artwork and a live progress bar. The fields below stay as the fallback."}
              </p>
            </div>
          </div>
          {connectedAt ? (
            <DisconnectButton />
          ) : redirectUri ? (
            <a
              href="/admin/spotify/start"
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              Connect Spotify
            </a>
          ) : null}
        </div>

        {redirectUri || connectedAt ? null : (
          <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-200/80">
            Set <code className="font-mono text-[10px]">APP_URL</code> in{" "}
            <code className="font-mono text-[10px]">.env</code> to the origin you
            open the admin on, then restart. The redirect URL is required before
            Spotify can be connected.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
      <span className="label-mono">Live from Spotify</span>
      <p className="mt-1.5 text-[11px] leading-relaxed text-white/35">
        A one-time setup shows your current Spotify track, artwork and progress
        on the public page.
      </p>

      <ol className="mt-3.5 space-y-2.5 text-[11px] leading-relaxed text-white/45">
        <li className="flex gap-2.5">
          <span className={stepNumber}>1</span>
          <span>
            Create an app at{" "}
            <a
              href="https://developer.spotify.com/dashboard"
              target="_blank"
              rel="noreferrer"
              className="text-white/70 underline decoration-white/25 underline-offset-2 transition hover:text-white"
            >
              developer.spotify.com/dashboard
            </a>{" "}
            and tick <span className="text-white/70">Web API</span>.
          </span>
        </li>
        <li className="flex gap-2.5">
          <span className={stepNumber}>2</span>
          <span>
            Add this exact URL under{" "}
            <span className="text-white/70">Redirect URIs</span>.
          </span>
        </li>
        <li className="flex gap-2.5">
          <span className={stepNumber}>3</span>
          <span>
            Copy the client id and secret into{" "}
            <code className={code}>SPOTIFY_CLIENT_ID</code> and{" "}
            <code className={code}>SPOTIFY_CLIENT_SECRET</code> in{" "}
            <code className={code}>.env</code>, restart the server, then click
            Connect Spotify here.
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
          Set <code className="font-mono text-[10px]">APP_URL</code> in{" "}
          <code className="font-mono text-[10px]">.env</code> to the origin you
          open the admin on, then restart to generate your redirect URL.
        </p>
      )}

      <p className="mt-3 border-t border-white/[0.05] pt-3 text-[10px] leading-relaxed text-white/40">
        Spotify only accepts https redirects, or http on{" "}
        <code className="font-mono text-[10px]">127.0.0.1</code> for local
        testing (not <code className="font-mono text-[10px]">localhost</code>).
      </p>
    </div>
  );
}
