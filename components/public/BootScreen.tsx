"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { BOOT_STORAGE_KEY, terminalUser } from "@/lib/boot";

type BootScreenProps = {
  name: string;
  hasMusic: boolean;
  /** Bunny theme: friendly wake-up lines instead of the hacker boot log. */
  bunny?: boolean;
};

function bunnyLines(name: string, hasMusic: boolean) {
  return [
    `🐰 ${name}'s burrow`,
    "[ OK ] waking up the bunnies",
    "[ OK ] fluffing the pillows",
    "[ OK ] tuning in the music",
    "[ OK ] checking who's playing",
    "[ OK ] opening the guestbook",
    "[ OK ] hanging the moon",
    ...(hasMusic ? ["[ OK ] warming up the speakers"] : []),
    "welcome in. hop around!",
  ];
}

const LINE_MS = 120;
const EXIT_MS = 650;

function bootLines(name: string, hasMusic: boolean) {
  const user = terminalUser(name);
  return [
    "BRAY-BIOS v2.6.1  //  personal terminal",
    "[ OK ] cpu0: online  //  thermal: nominal",
    `[ OK ] mounting /home/${user}`,
    "[ OK ] loading module spotify_link",
    "[ OK ] loading module game_detect",
    "[ OK ] starting guestbook.service",
    "[ OK ] decrypting profile .......... done",
    "[ OK ] establishing secure tunnel",
    ...(hasMusic ? ["[ OK ] buffering night_drive.mp3"] : []),
    `welcome to ${user}'s terminal.`,
  ];
}

/**
 * One-per-visit boot sequence over the profile: CRT power-on, typed boot log,
 * then "press any key to connect". That key press or tap also counts as the
 * interaction browsers need before the background music may play.
 */
export function BootScreen({ name, hasMusic, bunny = false }: BootScreenProps) {
  const [lines] = useState(() => (bunny ? bunnyLines(name, hasMusic) : bootLines(name, hasMusic)));
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<"boot" | "exit" | "gone">("boot");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const ready = shown >= lines.length;

  const connect = useCallback(() => {
    setPhase((current) => (current === "boot" ? "exit" : current));
  }, []);

  // Only run when the inline script chose to show the screen this visit.
  useEffect(() => {
    if (document.documentElement.dataset.boot !== "on") {
      setPhase("gone");
      return;
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setShown(lines.length);
      return;
    }

    let count = 0;
    // Wait for the CRT power-on before typing.
    let timer = window.setTimeout(function tick() {
      count += 1;
      setShown(count);
      if (count < lines.length) {
        timer = window.setTimeout(tick, LINE_MS + Math.random() * 90);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [lines.length]);

  // Any key, click or tap connects, even before the log has finished.
  useEffect(() => {
    if (phase !== "boot") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab" || event.metaKey || event.ctrlKey || event.altKey) return;
      connect();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", connect);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", connect);
    };
  }, [phase, connect]);

  useEffect(() => {
    if (ready && phase === "boot") buttonRef.current?.focus({ preventScroll: true });
  }, [ready, phase]);

  useEffect(() => {
    if (phase !== "exit") return;
    try {
      sessionStorage.setItem(BOOT_STORAGE_KEY, "1");
    } catch {
      // Private mode: the screen simply shows again next visit.
    }
    // Releases the paused page animations so they play as the screen lifts.
    document.documentElement.dataset.boot = "done";
    const timer = window.setTimeout(() => setPhase("gone"), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === "gone") return null;

  const percent = Math.round((Math.min(shown, lines.length) / lines.length) * 100);

  return (
    <div
      className="boot-screen"
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label="Loading profile"
    >
      <div className="boot-crt">
        <div className="boot-log" aria-live="polite">
          {lines.slice(0, shown).map((line, index) => (
            <p
              key={line}
              className={
                line.startsWith("[ OK ]")
                  ? "boot-line"
                  : index === 0
                    ? "boot-line boot-line-head"
                    : "boot-line boot-line-welcome"
              }
            >
              {line.startsWith("[ OK ]") ? (
                <>
                  <span className="boot-ok">{bunny ? "🥕" : "[ OK ]"}</span>
                  {line.slice(6)}
                </>
              ) : (
                line
              )}
            </p>
          ))}
        </div>

        <div className="boot-progress" aria-hidden="true">
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="boot-percent" aria-hidden="true">
          {bunny
            ? ready
              ? "100% · all awake"
              : `${percent}% · waking up`
            : ready
              ? "100% // link ready"
              : `${percent}% // booting`}
        </p>

        <button
          ref={buttonRef}
          type="button"
          className="boot-connect"
          data-ready={ready ? "true" : "false"}
          onClick={connect}
        >
          <span aria-hidden="true">{bunny ? "🐇" : ">"}</span>
          <span className="boot-connect-key">{bunny ? "press any key to hop in" : "press any key to connect"}</span>
          <span className="boot-connect-tap">{bunny ? "tap to hop in" : "tap to connect"}</span>
          <span aria-hidden="true" className="terminal-caret" />
        </button>
      </div>
    </div>
  );
}
