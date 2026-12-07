"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { signGuestbookAction, type GuestbookState } from "@/app/actions";
import { prefersReducedMotion } from "@/lib/use-boot-done";

const initialState: GuestbookState = {};
/** Long enough for the "transmitting" bar to read as a transfer. */
const MIN_SEND_MS = 1_400;

/** Types the newest guestbook message into the list, once it shows up. */
function typeInNewEntry(name: string) {
  const list = document.querySelector("#guestbook ul");
  const item = list?.firstElementChild as HTMLElement | null | undefined;
  if (!item || item.dataset.typed) return false;
  const author = item.querySelector("p span")?.textContent?.trim();
  if (author !== name.trim()) return false;

  item.dataset.typed = "true";
  item.classList.add("gb-new");
  const message = item.querySelector("p:last-child");
  const node = message?.firstChild;
  if (!(node instanceof Text) || prefersReducedMotion()) return true;

  const text = node.nodeValue ?? "";
  const chars = Array.from(text);
  const stepMs = Math.max(8, Math.min(28, 1_200 / Math.max(1, chars.length)));
  let count = 0;
  let written = "";
  node.nodeValue = written;
  const timer = window.setInterval(() => {
    // Stop if React replaced the text meanwhile.
    if (node.nodeValue !== written) return window.clearInterval(timer);
    count += 1;
    written = chars.slice(0, count).join("");
    node.nodeValue = written;
    if (count >= chars.length) {
      window.clearInterval(timer);
      node.nodeValue = text;
    }
  }, stepMs);
  return true;
}

export function GuestbookForm() {
  const sentNameRef = useRef("");
  const [state, action, pending] = useActionState(
    async (previous: GuestbookState, formData: FormData) => {
      sentNameRef.current = String(formData.get("name") ?? "");
      const [result] = await Promise.all([
        signGuestbookAction(previous, formData),
        new Promise((resolve) => window.setTimeout(resolve, MIN_SEND_MS)),
      ]);
      return result;
    },
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    setLength(0);

    // The refreshed list may land with this render or just after it.
    const name = sentNameRef.current;
    if (state.held || !name || typeInNewEntry(name)) return;
    const list = document.querySelector("#guestbook .term-scroll");
    if (!list) return;
    const observer = new MutationObserver(() => {
      if (typeInNewEntry(name)) observer.disconnect();
    });
    observer.observe(list, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), 4_000);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [state.ok, state.held, state.signedAt]);

  return (
    <form ref={formRef} action={action} className="space-y-2.5" noValidate>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)]">
        <div>
          <label htmlFor="guestbook-name" className="sr-only">
            Name
          </label>
          <input
            id="guestbook-name"
            name="name"
            maxLength={40}
            required
            placeholder="name"
            autoComplete="nickname"
            aria-invalid={Boolean(errors.name)}
            className="term-input w-full"
          />
          {errors.name ? (
            <p className="mt-1 font-mono text-[10px] text-red-300/90">{errors.name}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="guestbook-message" className="sr-only">
            Message
          </label>
          <textarea
            id="guestbook-message"
            name="message"
            maxLength={280}
            required
            rows={2}
            placeholder="leave a message…"
            aria-invalid={Boolean(errors.message)}
            onChange={(event) => setLength(event.target.value.length)}
            className="term-input w-full resize-none"
          />
          {errors.message ? (
            <p className="mt-1 font-mono text-[10px] text-red-300/90">
              {errors.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p
          className="min-w-0 font-mono text-[10px] text-[color:var(--term-muted)]"
          role="status"
        >
          {pending ? (
            <span className="gb-transmit">
              <span>transmitting</span>
              <span aria-hidden="true" className="gb-transmit-bar">
                <span />
              </span>
            </span>
          ) : state.formError ? (
            <span className="text-red-300/90">{state.formError}</span>
          ) : state.ok && state.held ? (
            <span className="term-accent">packet_queued · shows up after review</span>
          ) : state.ok ? (
            <span className="term-accent">packet_delivered ✓</span>
          ) : (
            `${length}/280`
          )}
        </p>
        <button type="submit" className="term-button shrink-0" disabled={pending}>
          <span aria-hidden="true" className="t-hacker">&gt;</span>
          {pending ? "sending…" : "sign"}
        </button>
      </div>
    </form>
  );
}
