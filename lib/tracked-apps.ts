// Client-safe parser for the "Open apps" list edited in the admin.
// One app per line: `process.exe | Label` (the label is optional). Only apps
// on this list are ever shown publicly. Lines starting with # are comments.

export type TrackedApp = {
  /** Lower-case executable name, e.g. "discord.exe". */
  process: string;
  label: string;
};

export type TrackedAppIssue = { line: number; message: string };

export const TRACKED_APP_PROCESS = /^[\w .()+-]{1,120}\.exe$/i;

/** "spotify.exe" → "Spotify". */
export function labelFromProcess(process: string) {
  const base = process.replace(/\.exe$/i, "");
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function parseTrackedApps(value: string | null | undefined): {
  apps: TrackedApp[];
  issues: TrackedAppIssue[];
} {
  const apps: TrackedApp[] = [];
  const issues: TrackedAppIssue[] = [];
  const seen = new Set<string>();

  (value ?? "").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;

    const [processPart = "", labelPart = ""] = line
      .split("|")
      .map((part) => part.trim());
    const process = processPart.toLowerCase();

    if (!TRACKED_APP_PROCESS.test(process)) {
      issues.push({
        line: index + 1,
        message: `Line ${index + 1}: start with the app's .exe name, like discord.exe`,
      });
      return;
    }

    if (seen.has(process)) return;
    seen.add(process);
    apps.push({
      process,
      label: (labelPart || labelFromProcess(processPart)).slice(0, 40),
    });
  });

  return { apps, issues };
}
