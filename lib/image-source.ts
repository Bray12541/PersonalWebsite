// Client-safe. Upload responses are cached for a year (browser and
// Cloudflare). Bump this when their headers change so every visitor fetches a
// fresh copy: v2 dropped a CSP `sandbox` header that stopped iPhone Safari from
// drawing the images.
const UPLOAD_VERSION = "2";

/** Add the cache version to a local /uploads/ URL; anything else is unchanged. */
export function uploadSrc(url: string): string;
export function uploadSrc(url: string | null | undefined): string | null | undefined;
export function uploadSrc(url: string | null | undefined) {
  if (!url || !url.startsWith("/uploads/") || url.includes("?")) return url;
  return `${url}?v=${UPLOAD_VERSION}`;
}

export function safeImage(
  value: string | null | undefined,
  fallback: string,
) {
  const candidate = value?.trim();
  if (!candidate) return fallback;
  if (candidate.startsWith("/") || /^https?:\/\//i.test(candidate)) {
    return uploadSrc(candidate);
  }
  return fallback;
}
