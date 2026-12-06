import { useEffect, useState } from "react";

/**
 * True once the boot screen has lifted (or never showed). Client components
 * use it to hold their entrance effects until the page is actually visible.
 */
export function useBootDone() {
  const [done, setDone] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const check = () => setDone(html.dataset.boot !== "on");
    check();
    const observer = new MutationObserver(check);
    observer.observe(html, { attributes: true, attributeFilter: ["data-boot"] });
    return () => observer.disconnect();
  }, []);

  return done;
}

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
