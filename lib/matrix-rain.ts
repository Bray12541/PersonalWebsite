const GLYPHS =
  "アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEF{}[]<>/\\|=+*#$%&".split(
    "",
  );

type RainOptions = {
  /** Column width in CSS pixels; smaller means denser rain. */
  size?: number;
  /** Trail fade per frame, 0–1; lower leaves longer trails. */
  fade?: number;
  color?: string;
};

/**
 * Full-canvas falling-glyph rain for the `matrix` command and the idle
 * screensaver. Returns a function that stops it.
 */
export function startMatrixRain(canvas: HTMLCanvasElement, options: RainOptions = {}) {
  const context = canvas.getContext("2d");
  if (!context) return () => {};

  const size = options.size ?? 16;
  const fade = options.fade ?? 0.08;
  const color =
    options.color ||
    getComputedStyle(canvas).getPropertyValue("color") ||
    "#39ff88";

  let width = 0;
  let height = 0;
  let drops: number[] = [];

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const columns = Math.ceil(width / size);
    drops = Array.from({ length: columns }, (_, index) =>
      drops[index] ?? Math.floor((Math.random() * -height) / size),
    );
  };

  resize();
  window.addEventListener("resize", resize);

  let frame = 0;
  let last = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    // ~30 fps is plenty for rain and halves the work.
    if (now - last < 33) return;
    last = now;

    context.fillStyle = `rgba(1, 6, 3, ${fade})`;
    context.fillRect(0, 0, width, height);
    context.font = `${size - 2}px ui-monospace, Menlo, monospace`;

    for (let index = 0; index < drops.length; index += 1) {
      const y = (drops[index] ?? 0) * size;
      const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? "0";
      context.fillStyle = Math.random() > 0.96 ? "#eafff0" : color;
      context.fillText(glyph, index * size, y);
      if (y > height && Math.random() > 0.975) drops[index] = 0;
      else drops[index] = (drops[index] ?? 0) + 1;
    }
  };
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
  };
}
