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
        <div className="bunny-sky" />
        <div className="bunny-moon" />
        <span className="bunny-hop">🐇</span>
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
