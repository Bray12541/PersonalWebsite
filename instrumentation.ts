/**
 * Runs once when the server starts. Keeps game detection sampling in the
 * background so Recently Played records sessions even when nobody is viewing
 * the site.
 */
export async function register() {
  // Keep the import inside this exact check: Next compiles this file for the
  // edge runtime too, and only drops Node-only imports from a block guarded
  // like this.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NODE_ENV !== "production") return;
    // A second copy of the site (for testing) must not sample games twice.
    if (process.env.PERSONAL_NO_BACKGROUND === "1") return;

    const { startGameSampler } = await import("@/lib/game-activity");
    startGameSampler();

    // Finish any video conversion a restart interrupted.
    const { resumeVideoProcessing } = await import("@/lib/videos");
    void resumeVideoProcessing().catch(() => {});
  }
}
