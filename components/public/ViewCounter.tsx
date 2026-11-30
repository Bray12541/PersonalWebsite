"use client";

import { useEffect } from "react";

const STORAGE_KEY = "personal:viewed";

export function ViewCounter() {
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY)) return;
      window.sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Storage can be unavailable in private modes; still count the view.
    }

    const controller = new AbortController();

    fetch("/api/views", {
      method: "POST",
      keepalive: true,
      signal: controller.signal,
    }).catch(() => {
      // A missed beacon is not worth surfacing to the visitor.
    });

    return () => controller.abort();
  }, []);

  return null;
}
