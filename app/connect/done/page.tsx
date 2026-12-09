import type { Metadata } from "next";

import { ThemeText } from "@/components/public/ThemeText";
import { TerminalPage } from "@/components/public/TerminalPage";

// Where the Spotify and Discord sign-ins started from Personal Control end up.

export const metadata: Metadata = { title: "Connect", robots: { index: false } };

type Props = { searchParams: Promise<{ service?: string; result?: string }> };

const MESSAGES: Record<string, string> = {
  connected: "Connected. You can close this tab and go back to Personal Control.",
  expired: "This link has expired or was already used. Click Connect in Personal Control again.",
  denied: "You cancelled the sign-in. Nothing was changed.",
  state: "The sign-in didn't match. Click Connect in Personal Control again.",
  empty: "Your Discord account has no avatar or banner to copy.",
  error: "Something went wrong. Check the client ID and secret in .env, then try again.",
};

export default async function ConnectDonePage({ searchParams }: Props) {
  const { service, result } = await searchParams;
  const name = service === "discord" ? "discord" : "spotify";
  const message = MESSAGES[result ?? ""] ?? MESSAGES.error;

  return (
    <TerminalPage>
      <p className="term-prompt">
        <ThemeText hacker={`personal@localhost:~$ ./connect ${name}`} bunny="🐾 Personal Control" />
      </p>
      <h1 className="terminal-title mt-4 text-[26px] font-bold leading-tight sm:text-[32px]">
        <ThemeText
          hacker={result === "connected" ? `${name}_connected` : `${name}_not_connected`}
          bunny={`${name === "discord" ? "Discord" : "Spotify"} ${result === "connected" ? "connected 🎉" : "not connected"}`}
        />
      </h1>
      <p className="mt-4 max-w-md text-[12px] leading-[1.9] text-[color:var(--term-body)]">
        {message}
      </p>
    </TerminalPage>
  );
}
