import type React from "react";

const RAIN_GLYPHS = "0123456789ABCDEF{}[]<>/\\|=+*#$%&:;".split("");

function pseudoRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function rainColumn(seed: number, length: number) {
  const random = pseudoRandom(seed);
  let text = "";

  for (let index = 0; index < length; index += 1) {
    text += RAIN_GLYPHS[Math.floor(random() * RAIN_GLYPHS.length)];
    if (index < length - 1) text += "\n";
  }

  return text;
}

const COLUMNS = Array.from({ length: 18 }, (_, index) => {
  const random = pseudoRandom(index * 977 + 13);

  return {
    id: index,
    left: `${(index / 18) * 100 + random() * 2}%`,
    text: rainColumn(index * 7919 + 101, 46 + Math.floor(random() * 34)),
    duration: `${18 + random() * 26}s`,
    delay: `${-random() * 44}s`,
    opacity: 0.2 + random() * 0.55,
  };
});

// Bunny theme sky: fixed seeds so the server and browser render the same.
const FIREFLIES = Array.from({ length: 16 }, (_, index) => {
  const random = pseudoRandom(index * 4219 + 7);
  return {
    id: index,
    left: `${random() * 100}%`,
    size: `${3 + random() * 4}px`,
    duration: `${16 + random() * 18}s`,
    delay: `${-random() * 34}s`,
    drift: `${(random() - 0.5) * 120}px`,
  };
});

const SHOOTING_STARS = [
  { id: 0, top: "8%", left: "62%", duration: "11s", delay: "2s" },
  { id: 1, top: "22%", left: "88%", duration: "17s", delay: "7s" },
  { id: 2, top: "4%", left: "30%", duration: "23s", delay: "13s" },
];

const CLOUDS = [
  { id: 0, top: "18%", scale: 1, duration: "140s", delay: "-30s" },
  { id: 1, top: "46%", scale: 0.7, duration: "190s", delay: "-120s" },
  { id: 2, top: "72%", scale: 1.25, duration: "230s", delay: "-60s" },
];

export function TerminalBackdrop() {
  return (
    <>
      <div
        aria-hidden="true"
        className="terminal-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="terminal-grid-layer" />
        <div className="terminal-rain">
          {COLUMNS.map((column) => (
            <span
              key={column.id}
              className="terminal-rain-column"
              style={{
                left: column.left,
                opacity: column.opacity,
                animationDuration: column.duration,
                animationDelay: column.delay,
              }}
            >
              {column.text}
            </span>
          ))}
        </div>
        <div className="terminal-ambient" />
        {/* Bunny theme: night sky, moon and a bunny hopping along the bottom. */}
        <div className="bunny-aurora">
          <span />
          <span />
        </div>
        <div className="bunny-sky" />
        <div className="bunny-moon" />
        <div className="bunny-clouds">
          {CLOUDS.map((cloud) => (
            <span
              key={cloud.id}
              style={{
                top: cloud.top,
                scale: String(cloud.scale),
                animationDuration: cloud.duration,
                animationDelay: cloud.delay,
              }}
            />
          ))}
        </div>
        <div className="bunny-shooting">
          {SHOOTING_STARS.map((star) => (
            <span
              key={star.id}
              style={{
                top: star.top,
                left: star.left,
                animationDuration: star.duration,
                animationDelay: star.delay,
              }}
            />
          ))}
        </div>
        <span className="bunny-hop">🐇</span>
      </div>

      {/* Fireflies float over the page (clicks pass through). */}
      <div aria-hidden="true" className="bunny-fireflies-layer pointer-events-none fixed inset-0 z-[60]">
          <div className="bunny-fireflies">
            {FIREFLIES.map((fly) => (
              <span
                key={fly.id}
                style={
                  {
                    left: fly.left,
                    width: fly.size,
                    height: fly.size,
                    animationDuration: fly.duration,
                    animationDelay: fly.delay,
                    "--drift": fly.drift,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
      </div>

      <div
        aria-hidden="true"
        className="terminal-crt pointer-events-none fixed inset-0 z-[70]"
      >
        <div className="terminal-sweep" />
        <div className="terminal-scanlines" />
        <div className="terminal-vignette" />
      </div>
    </>
  );
}
