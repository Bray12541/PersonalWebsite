export function compactCpuName(model: string) {
  return model
    .replace(/\((?:R|TM)\)/gi, "")
    .replace(/\s+with\s+Radeon\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function compactBoardName(board: string | null) {
  if (!board) return null;

  return board
    .replace(/Micro-Star International Co\.,? Ltd\.?/i, "MSI")
    .replace(/ASUSTeK COMPUTER INC\.?/i, "ASUS")
    .replace(/Gigabyte Technology Co\.,? Ltd\.?/i, "Gigabyte")
    .replace(/\s+/g, " ")
    .trim();
}

export function compactOsName(name: string) {
  return name.replace(/^Microsoft\s+/i, "").trim();
}

export function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function describeUserAgent(userAgent: string | null) {
  if (!userAgent) return "Unknown device";

  const browser =
    /Edg\//.test(userAgent)
      ? "Edge"
      : /OPR\//.test(userAgent)
        ? "Opera"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : /Chrome\//.test(userAgent)
            ? "Chrome"
            : /Safari\//.test(userAgent)
              ? "Safari"
              : "Browser";

  const platform =
    /Windows NT/.test(userAgent)
      ? "Windows"
      : /Android/.test(userAgent)
        ? "Android"
        : /iPhone|iPad|iPod/.test(userAgent)
          ? "iOS"
          : /Mac OS X/.test(userAgent)
            ? "macOS"
            : /Linux/.test(userAgent)
              ? "Linux"
              : "";

  return platform ? `${browser} on ${platform}` : browser;
}
