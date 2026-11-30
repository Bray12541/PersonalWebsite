export function safeImage(
  value: string | null | undefined,
  fallback: string,
) {
  const candidate = value?.trim();
  if (!candidate) return fallback;
  if (candidate.startsWith("/") || /^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  return fallback;
}
