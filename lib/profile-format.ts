export function parseInterests(value: string) {
  return value
    .split(",")
    .map((interest) => interest.trim())
    .filter(Boolean);
}

export function parseSetup(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((line, index) => {
      const separator = line.indexOf(":");
      if (separator <= 0) {
        return { id: index, label: "", value: line };
      }
      return {
        id: index,
        label: line.slice(0, separator).trim(),
        value: line.slice(separator + 1).trim(),
      };
    });
}

export function parseLoads(value: string) {
  const fallback = [42, 58, 61];
  const values = value.split(",").map((part) => Number(part.trim()));

  return fallback.map((defaultValue, index) => {
    const parsed = values[index] ?? Number.NaN;
    if (!Number.isFinite(parsed)) return defaultValue;
    return Math.min(100, Math.max(0, Math.round(parsed)));
  });
}

export function parseGame(value: string | null) {
  const line = value
    ?.split(/\r?\n/)
    .map((part) => part.trim())
    .find(Boolean);

  if (!line) return null;

  const [title = "", detail] = line.split(/\s+[—–-]\s+/);
  return {
    title: title.trim(),
    detail: detail?.trim() || "Playing now",
  };
}
