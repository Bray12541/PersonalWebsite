"use client";

import { useEffect } from "react";

const DIALOG_SELECTOR = ".photo-lightbox";
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusableIn(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden",
  );
}

export function PhotoDialogFocus() {
  useEffect(() => {
    let returnTarget: HTMLElement | null = null;
    let activeDialog: HTMLElement | null = null;
    let pendingClose: number | null = null;

    function onDocumentClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const trigger = target.closest<HTMLElement>("[popovertarget]");
      if (!trigger) return;

      // If a dialog is already open, keep the original opener as the place to
      // return focus when the whole stack closes.
      if (!document.querySelector(`${DIALOG_SELECTOR}:popover-open`)) {
        returnTarget = trigger;
      }
    }

    function onToggle(event: Event) {
      const dialog = event.target;
      if (!(dialog instanceof HTMLElement) || !dialog.matches(DIALOG_SELECTOR)) {
        return;
      }

      if ((event as Event & { newState?: string }).newState === "open") {
        if (pendingClose !== null) {
          window.clearTimeout(pendingClose);
          pendingClose = null;
        }
        activeDialog = dialog;

        queueMicrotask(() => {
          if (!dialog.matches(":popover-open")) return;
          const preferred = dialog.querySelector<HTMLElement>("[autofocus]");
          (preferred ?? focusableIn(dialog)[0])?.focus();
        });
        return;
      }

      // The browser may close one auto popover as the next one opens.
      if (pendingClose !== null) window.clearTimeout(pendingClose);
      pendingClose = window.setTimeout(() => {
        pendingClose = null;
        if (document.querySelector(`${DIALOG_SELECTOR}:popover-open`)) return;

        activeDialog = null;
        const target = returnTarget;
        returnTarget = null;
        if (target?.isConnected) target.focus();
      }, 0);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab" || !activeDialog) return;

      const focusable = focusableIn(activeDialog);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;

      if (!first || !last) return;

      if (!(current instanceof HTMLElement) || !activeDialog.contains(current)) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    }

    const dialogs = [
      ...document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR),
    ];
    for (const dialog of dialogs) {
      dialog.addEventListener("toggle", onToggle);
    }
    document.addEventListener("click", onDocumentClick, true);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      if (pendingClose !== null) window.clearTimeout(pendingClose);
      for (const dialog of dialogs) {
        dialog.removeEventListener("toggle", onToggle);
      }
      document.removeEventListener("click", onDocumentClick, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return null;
}
