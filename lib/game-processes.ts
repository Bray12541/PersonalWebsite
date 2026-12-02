// Client-safe parser for the "Game detection" list edited in the admin.
// One game per line: `process.exe | Title | cover image` (title and cover are
// optional). Lines starting with # are comments.

export type GameProcess = {
  /** Lower-case executable name, e.g. "eldenring.exe". */
  process: string;
  title: string;
  coverUrl: string | null;
};

export type GameProcessIssue = { line: number; message: string };

const PROCESS_PATTERN = /^[\w .()+-]{1,120}\.exe$/i;

function titleFromProcess(process: string) {
  return process.replace(/\.exe$/i, "");
}

export function parseGameProcesses(value: string | null | undefined): {
  games: GameProcess[];
  issues: GameProcessIssue[];
} {
  const games: GameProcess[] = [];
  const issues: GameProcessIssue[] = [];
  const seen = new Set<string>();

  (value ?? "").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;

    const [processPart = "", titlePart = "", coverPart = ""] = line
      .split("|")
      .map((part) => part.trim());
    const process = processPart.toLowerCase();

    if (!PROCESS_PATTERN.test(process)) {
      issues.push({
        line: index + 1,
        message: `Line ${index + 1}: start with the game's .exe name, like eldenring.exe`,
      });
      return;
    }

    if (
      coverPart &&
      !coverPart.startsWith("/") &&
      !/^https?:\/\/[^\s]+$/i.test(coverPart)
    ) {
      issues.push({
        line: index + 1,
        message: `Line ${index + 1}: the cover must be an https:// link or a path starting with /`,
      });
      return;
    }

    if (seen.has(process)) return;
    seen.add(process);

    games.push({
      process,
      title: (titlePart || titleFromProcess(processPart)).slice(0, 80),
      coverUrl: coverPart || null,
    });
  });

  return { games, issues };
}
