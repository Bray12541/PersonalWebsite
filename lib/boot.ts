// Client-safe. Shared between the inline startup script and BootScreen.

export const BOOT_STORAGE_KEY = "booted";

/**
 * Runs before React loads and decides whether this visit gets the boot screen
 * (once per browser tab session). Without JavaScript the attribute is never
 * set, so the screen stays hidden and the page works as before.
 */
export const BOOT_SCRIPT = `try{document.documentElement.dataset.boot=sessionStorage.getItem("${BOOT_STORAGE_KEY}")?"done":"on"}catch(e){}`;

/** The visitor-facing terminal user name, e.g. "Bray Bray" → "bray_bray". */
export function terminalUser(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_") || "user";
}
