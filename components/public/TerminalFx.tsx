"use client";

import { X } from "lucide-react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { ThemeText } from "@/components/public/ThemeText";
import { terminalUser } from "@/lib/boot";
import { startMatrixRain } from "@/lib/matrix-rain";
import { startNightSky } from "@/lib/night-sky";
import { prefersReducedMotion, useBootDone } from "@/lib/use-boot-done";

type TerminalFxProps = {
  name: string;
};

type Line = { id: number; text: string; kind: "cmd" | "out" | "ok" | "err" };

const SCRAMBLE = "!<>-_\\/[]{}=+*^?#$%&01".split("");
const DECODE_TARGETS =
  ".dashboard-card .term-heading, .dashboard-card .term-label, .terminal-title > span:first-child, .dashboard-hero .term-prompt";
const TRIGGER_WORDS = ["help", "matrix", "sudo", "hack", "whoami"];
const KONAMI = [
  "arrowup",
  "arrowup",
  "arrowdown",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "arrowleft",
  "arrowright",
  "b",
  "a",
];
const IDLE_MS = 60_000;
const MATRIX_MS = 6_000;
const BREACH_MS = 2_200;

function randomGlyph() {
  return SCRAMBLE[Math.floor(Math.random() * SCRAMBLE.length)] ?? "#";
}

function isEditable(target: EventTarget | null) {
  return Boolean(
    (target as Element | null)?.closest?.(
      'input, textarea, select, [contenteditable="true"]',
    ),
  );
}

/**
 * Scrambles an element's text and lets it settle into the real characters.
 * Works on the existing text nodes and backs off from any node React changes
 * in the meantime, so it never fights a live component.
 */
function decodeText(element: Element, duration = 750) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; text: string; written: string; reveal: number[] }[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const text = node.nodeValue ?? "";
    if (!text.trim()) continue;
    nodes.push({
      node,
      text,
      written: text,
      reveal: Array.from(text, (char) => (char.trim() ? 0.15 + Math.random() * 0.85 : 0)),
    });
  }
  if (nodes.length === 0) return () => {};

  const start = performance.now();
  let timer = 0;
  const finish = () => {
    for (const entry of nodes) {
      if (entry.node.nodeValue === entry.written) entry.node.nodeValue = entry.text;
    }
  };
  const tick = () => {
    const progress = (performance.now() - start) / duration;
    for (const entry of nodes) {
      // React rewrote this node: leave it alone from now on.
      if (entry.node.nodeValue !== entry.written) {
        entry.written = "\u0000";
        continue;
      }
      const next =
        progress >= 1
          ? entry.text
          : Array.from(entry.text)
              .map((char, index) =>
                char.trim() && progress < (entry.reveal[index] ?? 0) ? randomGlyph() : char,
              )
              .join("");
      entry.node.nodeValue = next;
      entry.written = next;
    }
    if (progress < 1) timer = window.setTimeout(tick, 45);
  };
  tick();

  return () => {
    window.clearTimeout(timer);
    finish();
  };
}

/**
 * The public profile's interactive layer: cursor spotlight, panel tilt,
 * decoding headings, click ripples, hidden terminal commands, the Konami
 * "breach", the `matrix` flood and the idle screensaver. Everything here is
 * decoration; the page works the same without JavaScript.
 */
/** What /api/terminal returns: only what the public page already shows. */
type TermData = {
  name: string;
  bio: string;
  interests: string[];
  links: { label: string; target: string; href: string | null }[];
  nowPlaying: { status: string; title: string; artist: string } | null;
  playing: string | null;
  games: { title: string; lastPlayedAt: number; weekMinutes: number }[];
  log: { body: string; at: number }[];
  guestbook: { name: string; message: string; at: number }[];
  movies: { count: number; latest: string[] };
  photos: number;
  visitorsThisWeek: number;
  serverNow: number;
};

const DATA_TTL_MS = 30_000;

const FORTUNES = [
  "it works on my machine.",
  "there are 10 kinds of people: those who read binary and those who don't.",
  "you will find a bug in production. today.",
  "a clean desk is a sign of an unplugged pc.",
  "touch grass --force",
  "the cake is a lie.",
  "git push --force is a personality.",
  "you have mail. (you don't.)",
  "sleep is just a long loading screen.",
  "one more game. surely.",
];

const FILES = ["about.txt", "links.txt", "log/", "games/", "photos/", "movies/", "guestbook/"];

function ago(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function minutesText(minutes: number) {
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function TerminalFx({ name }: TerminalFxProps) {
  const user = terminalUser(name);
  const booted = useBootDone();

  const spotRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const matrixRef = useRef<HTMLCanvasElement>(null);
  const saverCanvasRef = useRef<HTMLCanvasElement>(null);
  const timersRef = useRef<number[]>([]);
  const lineIdRef = useRef(0);

  const [termOpen, setTermOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [matrix, setMatrix] = useState<"off" | "on" | "fade">("off");
  const [breach, setBreach] = useState(false);
  const [saver, setSaver] = useState<"off" | "on" | "wake">("off");
  const [clock, setClock] = useState("");
  const [softClock, setSoftClock] = useState("");

  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const print = useCallback((text: string, kind: Line["kind"] = "out") => {
    lineIdRef.current += 1;
    const id = lineIdRef.current;
    setLines((current) => [...current.slice(-60), { id, text, kind }]);
  }, []);

  const dataRef = useRef<{ value: TermData; at: number } | null>(null);

  /** Run `use` with fresh-enough site data, fetching it if needed. */
  const withData = useCallback(
    (use: (data: TermData) => void) => {
      const cachedData = dataRef.current;
      if (cachedData && Date.now() - cachedData.at < DATA_TTL_MS) {
        use(cachedData.value);
        return;
      }
      print("…", "out");
      fetch("/api/terminal", { cache: "no-store" })
        .then((response) => {
          if (!response.ok) throw new Error(String(response.status));
          return response.json() as Promise<TermData>;
        })
        .then((value) => {
          dataRef.current = { value, at: Date.now() };
          use(value);
        })
        .catch(() => print("connection reset by peer. try again.", "err"));
    },
    [print],
  );

  const scrollTo = useCallback(
    (id: string) => {
      later(() => {
        setTermOpen(false);
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 400);
    },
    [later],
  );

  const startMatrix = useCallback(() => {
    setMatrix("on");
    later(() => setMatrix("fade"), MATRIX_MS);
    later(() => setMatrix("off"), MATRIX_MS + 900);
  }, [later]);

  const startBreach = useCallback(() => {
    setBreach(true);
    later(() => setBreach(false), BREACH_MS);
  }, [later]);

  const run = useCallback(
    (raw: string) => {
      const command = raw.trim().toLowerCase();
      if (!command) return;
      print(`$ ${command}`, "cmd");
      const [word = "", ...args] = command.split(/\s+/);
      const arg = args.join(" ").replace(/^~\//, "").replace(/^\.\//, "");

      const cat = (file: string) => {
        switch (file.replace(/\/$/, "")) {
          case "about.txt":
          case "about":
            withData((data) => {
              print(`# ${data.name}`, "ok");
              (data.bio.trim() || "(no bio yet)").split(/\r?\n/).forEach((line) => print(line));
              if (data.interests.length > 0) print(`interests: ${data.interests.join(", ")}`);
            });
            return;
          case "links.txt":
          case "links":
            withData((data) => {
              if (data.links.length === 0) return print("(no links)");
              const width = Math.max(...data.links.map((link) => link.label.length)) + 2;
              data.links.forEach((link) => print(`  ${link.label.padEnd(width)}${link.target}`));
              print("type 'open <name>' to follow one.", "ok");
            });
            return;
          case "log":
            exec("log", "");
            return;
          case "games":
            exec("games", "");
            return;
          case "guestbook":
            exec("guestbook", "");
            return;
          case "":
            print("usage: cat <file>. try 'ls'.", "err");
            return;
          default:
            print(`cat: ${file}: No such file or directory`, "err");
        }
      };

      const exec = (word: string, arg: string): void => {
        switch (word) {
          case "help":
            print("available commands:");
            print("  ls         list files");
            print("  cat <file> read a file (try about.txt)");
            print("  np         what's playing right now");
            print("  games      what's being played");
            print("  log        latest status updates");
            print("  guestbook  latest messages · 'sign' to leave one");
            print("  links      where to find me · open <name>");
            print("  movies     what's on Movies & more · cd movies");
            print("  photos     the photo wall");
            print("  stats      visitors this week");
            print("  fortune    wisdom, allegedly");
            print("  whoami     who are you, really");
            print("  matrix     follow the white rabbit");
            print("  hack       totally legit hacking");
            print("  sudo       try it");
            print("  music      play / pause the track");
            print("  date       current time");
            print("  clear      wipe the screen");
            print("  exit       close the terminal");
            print("psst: there's also a cheat code.", "ok");
            break;
          case "whoami":
            print(`guest — visiting ${user}'s terminal`);
            break;
          case "matrix":
            print("wake up, neo…", "ok");
            later(() => setTermOpen(false), 500);
            later(startMatrix, 650);
            break;
          case "sudo":
            print("[sudo] password for guest: ********");
            later(() => print("guest is not in the sudoers file. this incident will be reported.", "err"), 700);
            break;
          case "hack": {
            const steps: [string, Line["kind"]][] = [
              ["[*] scanning ports… 22 80 443 1337", "out"],
              ["[*] bypassing firewall ██████████ 100%", "out"],
              ["[*] injecting payload.exe", "out"],
              ["[*] decrypting mainframe…", "out"],
              ["[!] ACCESS GRANTED", "ok"],
              ["…jk. be nice and sign the guestbook instead :)", "out"],
            ];
            steps.forEach(([text, kind], index) => later(() => print(text, kind), 380 * (index + 1)));
            break;
          }
          case "music": {
            const toggle = document.querySelector<HTMLButtonElement>("[data-music-toggle]");
            if (toggle) {
              toggle.click();
              print("toggled the background track", "ok");
            } else {
              print("no track loaded", "err");
            }
            break;
          }
          case "ls":
          case "dir":
            print(FILES.join("   "));
            break;
          case "cat":
          case "less":
          case "more":
            cat(arg);
            break;
          case "about":
            cat("about.txt");
            break;
          case "links":
            cat("links.txt");
            break;
          case "open": {
            if (!arg) {
              print("usage: open <name>. see 'links'.", "err");
              break;
            }
            withData((data) => {
              const link = data.links.find((item) => item.label.toLowerCase().startsWith(arg));
              if (!link) return print(`open: ${arg}: not found. see 'links'.`, "err");
              if (!link.href) return print(`${link.label}: ${link.target}`);
              print(`opening ${link.label}…`, "ok");
              later(() => window.open(link.href!, "_blank", "noopener"), 300);
            });
            break;
          }
          case "np":
          case "spotify":
            withData((data) => {
              if (!data.nowPlaying) return print("nothing playing.");
              const live = data.nowPlaying.status === "playing";
              print(
                `${live ? "♫ now playing" : data.nowPlaying.status === "paused" ? "❚❚ paused" : "last played"}: ${data.nowPlaying.title} — ${data.nowPlaying.artist}`,
                live ? "ok" : "out",
              );
            });
            break;
          case "games":
          case "game":
          case "top":
          case "ps":
            withData((data) => {
              print(data.playing ? `▶ playing now: ${data.playing}` : "not playing anything right now.", data.playing ? "ok" : "out");
              if (data.games.length === 0) return;
              print("recently played:");
              data.games.forEach((item) =>
                print(
                  `  ${item.title.padEnd(24).slice(0, 24)} ${ago(data.serverNow - item.lastPlayedAt).padEnd(9)} ${
                    item.weekMinutes > 0 ? `${minutesText(item.weekMinutes)} this week` : ""
                  }`,
                ),
              );
            });
            break;
          case "log":
          case "tail":
            withData((data) => {
              if (data.log.length === 0) return print("(log is empty)");
              data.log.forEach((post) =>
                post.body.split(/\r?\n/).forEach((line, index) =>
                  print(index === 0 ? `[${ago(data.serverNow - post.at)}] ${line}` : `    ${line}`),
                ),
              );
            });
            break;
          case "movies":
            withData((data) => {
              print(`${data.movies.count} video${data.movies.count === 1 ? "" : "s"} on Movies & more.`);
              data.movies.latest.forEach((title) => print(`  ▸ ${title}`));
              print("type 'cd movies' to go there.", "ok");
            });
            break;
          case "photos":
            withData((data) => {
              if (data.photos === 0) return print("(no photos yet)");
              print(`${data.photos} photo${data.photos === 1 ? "" : "s"}. opening the wall…`, "ok");
              scrollTo("photos");
            });
            break;
          case "cd":
            if (arg === "movies" || arg === "movies/") {
              print("cd ./movies", "ok");
              later(() => window.location.assign("/movies"), 300);
            } else if (arg === "photos" || arg === "photos/") {
              exec("photos", "");
            } else if (arg === "log" || arg === "log/") {
              print("cd ./log", "ok");
              scrollTo("log");
            } else if (arg === "guestbook" || arg === "guestbook/") {
              print("cd ./guestbook", "ok");
              scrollTo("guestbook");
            } else if (arg === "" || arg === "~" || arg === "/") {
              print("already home.");
            } else {
              print(`cd: ${arg}: No such file or directory`, "err");
            }
            break;
          case "stats":
          case "uptime":
            withData((data) => print(`${data.visitorsThisWeek} visitor${data.visitorsThisWeek === 1 ? "" : "s"} this week. hi, you're one of them.`));
            break;
          case "fortune":
            print(FORTUNES[Math.floor(Math.random() * FORTUNES.length)]!, "ok");
            break;
          case "guestbook":
            withData((data) => {
              if (data.guestbook.length === 0) print("(no messages yet)");
              data.guestbook.forEach((entry) =>
                print(`<${entry.name}> ${entry.message.replace(/\s+/g, " ").slice(0, 140)}`),
              );
              print("type 'sign' to leave one.", "ok");
            });
            break;
          case "sign":
            print("opening guestbook…", "ok");
            later(() => {
              setTermOpen(false);
              document.getElementById("guestbook")?.scrollIntoView({ behavior: "smooth", block: "center" });
              document.getElementById("guestbook-name")?.focus({ preventScroll: true });
            }, 400);
            break;
          case "date":
            print(new Date().toString());
            break;
          case "clear":
            setLines([]);
            break;
          case "exit":
            setTermOpen(false);
            break;
          default:
            print(`command not found: ${word}. try 'help'`, "err");
        }
      };
      exec(word, arg);
    },
    [later, print, scrollTo, startMatrix, user, withData],
  );

  const openTerminal = useCallback(() => {
    if (lineIdRef.current === 0) {
      print(`connected to ${user}@terminal. type 'help'.`, "ok");
    }
    setTermOpen(true);
  }, [print, user]);

  // Cursor spotlight and panel tilt (mouse and pen only).
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const shell = document.querySelector<HTMLElement>(".dashboard-shell");
    const spot = spotRef.current;
    const tilt = !prefersReducedMotion();
    if (shell && tilt) shell.dataset.fx = "on";

    let frame = 0;
    let x = -1000;
    let y = -1000;
    let target: Element | null = null;
    let card: HTMLElement | null = null;

    const release = (element: HTMLElement | null) => {
      if (!element) return;
      delete element.dataset.tilt;
      element.style.removeProperty("--rx");
      element.style.removeProperty("--ry");
    };

    const update = () => {
      frame = 0;
      spot?.style.setProperty("--mx", `${x}px`);
      spot?.style.setProperty("--my", `${y}px`);

      const next = target?.closest?.<HTMLElement>(".dashboard-card") ?? null;
      if (next !== card) {
        release(card);
        card = next;
      }
      if (!card) return;
      const rect = card.getBoundingClientRect();
      const px = x - rect.left;
      const py = y - rect.top;
      card.style.setProperty("--px", `${px}px`);
      card.style.setProperty("--py", `${py}px`);
      card.dataset.tilt = "on";
      if (tilt) {
        card.style.setProperty("--rx", `${((py / rect.height - 0.5) * -4).toFixed(2)}deg`);
        card.style.setProperty("--ry", `${((px / rect.width - 0.5) * 4).toFixed(2)}deg`);
      }
    };

    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      target = event.target as Element | null;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onLeave = () => {
      x = -1000;
      y = -1000;
      target = null;
      if (!frame) frame = requestAnimationFrame(update);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      release(card);
      if (shell) delete shell.dataset.fx;
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  // Headings decode from noise as they come into view.
  useEffect(() => {
    if (!booted || prefersReducedMotion()) return;
    // The bunny theme keeps its headings readable: no hacker noise.
    if (document.querySelector('.dashboard-shell[data-theme="hacker"]') === null) return;
    const cleanups: (() => void)[] = [];
    const timers: number[] = [];
    const firstPass = performance.now();
    let queued = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          // The first screenful staggers in with the panels.
          const initial = performance.now() - firstPass < 1500;
          const delay = initial ? 450 + queued++ * 70 : 0;
          timers.push(
            window.setTimeout(() => cleanups.push(decodeText(entry.target)), delay),
          );
        }
      },
      { threshold: 0.4 },
    );
    document.querySelectorAll(DECODE_TARGETS).forEach((element) => observer.observe(element));

    return () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [booted]);

  // Click ripples with a few flying bits.
  useEffect(() => {
    const layer = rippleRef.current;
    if (!booted || !layer || prefersReducedMotion()) return;

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (layer.childElementCount > 10) return;
      const ripple = document.createElement("span");
      ripple.className = "fx-ripple";
      ripple.style.left = `${event.clientX}px`;
      ripple.style.top = `${event.clientY}px`;
      // Bunny theme: paw prints and sparkles instead of flying ones and zeros.
      const bunny = document.querySelector('.dashboard-shell[data-theme="hacker"]') === null;
      for (let index = 0; index < (bunny ? 3 : 5); index += 1) {
        const bit = document.createElement("span");
        bit.className = "fx-bit";
        bit.textContent = bunny
          ? index === 1
            ? "✨"
            : "🐾"
          : Math.random() > 0.5
            ? "1"
            : "0";
        const angle = Math.random() * Math.PI * 2;
        const distance = 22 + Math.random() * 30;
        bit.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
        bit.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
        ripple.appendChild(bit);
      }
      layer.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 900);
    };

    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onDown);
  }, [booted]);

  // Hidden commands, the backtick terminal and the Konami code.
  useEffect(() => {
    if (!booted) return;
    let buffer = "";
    let sequence: string[] = [];

    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditable(event.target)) return;
      const key = event.key.toLowerCase();

      sequence = [...sequence, key].slice(-KONAMI.length);
      if (sequence.join() === KONAMI.join()) {
        sequence = [];
        startBreach();
        return;
      }

      if (key === "`" || key === "~") {
        event.preventDefault();
        openTerminal();
        return;
      }

      if (!/^[a-z]$/.test(key)) return;
      buffer = (buffer + key).slice(-12);
      const word = TRIGGER_WORDS.find((candidate) => buffer.endsWith(candidate));
      if (word) {
        // Otherwise the last letter lands in the terminal input once it focuses.
        event.preventDefault();
        buffer = "";
        openTerminal();
        run(word);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [booted, openTerminal, run, startBreach]);

  // Buttons elsewhere on the page (the ticker hint) can open the terminal.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.("[data-open-terminal]")) {
        openTerminal();
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [openTerminal]);

  // Idle screensaver after a minute without input.
  const saverStateRef = useRef(saver);
  useEffect(() => {
    saverStateRef.current = saver;
  }, [saver]);
  useEffect(() => {
    if (!booted) return;
    let lastActive = Date.now();

    const onActivity = () => {
      lastActive = Date.now();
      if (saverStateRef.current === "on") {
        setSaver("wake");
        window.setTimeout(() => setSaver("off"), 450);
      }
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    events.forEach((name) =>
      window.addEventListener(name, onActivity, { passive: true, capture: true }),
    );
    const onVisible = () => {
      if (document.visibilityState === "visible") lastActive = Date.now();
    };
    document.addEventListener("visibilitychange", onVisible);

    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (saverStateRef.current !== "off") return;
      if (Date.now() - lastActive >= IDLE_MS) setSaver("on");
    }, 2_000);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      events.forEach((name) =>
        window.removeEventListener(name, onActivity, { capture: true }),
      );
    };
  }, [booted]);

  useEffect(() => {
    if (saver !== "on") return;
    const tick = () => {
      const now = new Date();
      setClock(now.toLocaleTimeString("en-US", { hour12: false }));
      setSoftClock(now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
    };
    tick();
    const interval = window.setInterval(tick, 1_000);
    const canvas = saverCanvasRef.current;
    // The bunny theme gets a starry night sky; the hacker theme keeps the rain.
    const bunny = document.querySelector('.dashboard-shell[data-theme="hacker"]') === null;
    const stop =
      canvas && !prefersReducedMotion()
        ? bunny
          ? startNightSky(canvas)
          : startMatrixRain(canvas, { size: 18, fade: 0.06 })
        : () => {};
    return () => {
      window.clearInterval(interval);
      stop();
    };
  }, [saver]);

  useEffect(() => {
    const canvas = matrixRef.current;
    if (matrix !== "on" || !canvas || prefersReducedMotion()) return;
    return startMatrixRain(canvas, { size: 14, fade: 0.05 });
  }, [matrix]);

  useEffect(() => {
    const html = document.documentElement;
    if (breach) html.dataset.breach = "on";
    else delete html.dataset.breach;
    return () => {
      delete html.dataset.breach;
    };
  }, [breach]);

  useEffect(() => {
    if (termOpen) inputRef.current?.focus({ preventScroll: true });
  }, [termOpen]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lines, termOpen]);

  function submit(event: FormEvent) {
    event.preventDefault();
    run(input);
    setInput("");
  }

  return (
    <>
      <div ref={spotRef} aria-hidden="true" className="fx-spotlight" />
      <div ref={rippleRef} aria-hidden="true" className="fx-ripples" />

      {termOpen ? (
        <div className="fx-term" role="dialog" aria-label="Hidden terminal">
          <div className="fx-term-bar">
            <span className="terminal-dots" aria-hidden="true">
              <span className="terminal-dot" />
              <span className="terminal-dot" />
              <span className="terminal-dot" />
            </span>
            <span className="fx-term-title">guest@{user}:~</span>
            <button
              type="button"
              className="fx-term-close"
              aria-label="Close terminal"
              onClick={() => setTermOpen(false)}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
          <div ref={logRef} className="fx-term-log" aria-live="polite">
            {lines.map((line) => (
              <p key={line.id} className="fx-term-line" data-kind={line.kind}>
                {line.text}
              </p>
            ))}
          </div>
          <form className="fx-term-input" onSubmit={submit}>
            <span aria-hidden="true">$</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setTermOpen(false);
              }}
              aria-label="Command"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={60}
            />
          </form>
        </div>
      ) : null}

      {matrix !== "off" ? (
        <canvas ref={matrixRef} aria-hidden="true" className="fx-matrix" data-phase={matrix} />
      ) : null}

      {breach ? (
        <div className="fx-breach" role="alert">
          <p className="fx-breach-title" data-text="SYSTEM BREACH">
            SYSTEM BREACH
          </p>
          <p className="fx-breach-sub">intrusion detected // tracing 127.0.0.1 …</p>
        </div>
      ) : null}

      {saver !== "off" ? (
        <div className="fx-saver" data-phase={saver} aria-hidden="true">
          <canvas ref={saverCanvasRef} className="fx-saver-rain" />
          <div className="fx-saver-moon" />
          <div className="fx-saver-hill">
            <span className="fx-saver-bunny">🐰</span>
            <span className="fx-saver-zzz">
              <span>z</span>
              <span>z</span>
              <span>z</span>
            </span>
          </div>
          <div className="fx-saver-text">
            <p className="fx-saver-user">
              <ThemeText hacker={`${user}@terminal // idle`} bunny="🌙 shh… the bunny is napping" />
            </p>
            <p className="fx-saver-clock">
              <ThemeText hacker={clock} bunny={softClock} />
            </p>
            <p className="fx-saver-hint">
              <ThemeText hacker="move to wake" bunny="wiggle your mouse to wake it up" />
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
