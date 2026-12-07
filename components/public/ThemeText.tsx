import type { ReactNode } from "react";

/**
 * Wording for both site themes. CSS shows the one that matches the page's
 * `data-theme` (bunny unless it is "hacker"), so server and client
 * components can switch text without knowing the theme.
 */
export function ThemeText({ hacker, bunny }: { hacker: ReactNode; bunny: ReactNode }) {
  return (
    <>
      <span className="t-hacker">{hacker}</span>
      <span className="t-bunny">{bunny}</span>
    </>
  );
}

/** "// last_played · 40m_ago" → "last played · 40m ago" for the bunny theme. */
export function bunnyWords(text: string) {
  return text
    .replace(/^\s*(\/\/|\$)\s*/, "")
    .replace(/_/g, " ")
    // "sample.live" → "sample live", but numbers like 1.9 stay as they are.
    .replace(/(?<=[a-z])\.(?=[a-z])/gi, " ")
    .trim();
}

/** A terminal-style label that reads as plain words in the bunny theme. */
export function SoftText({ text }: { text: string }) {
  return <ThemeText hacker={text} bunny={bunnyWords(text)} />;
}
