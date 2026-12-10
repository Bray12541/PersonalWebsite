// The bunny theme's idle screen: a canvas of softly twinkling stars with the
// odd shooting star. Client-safe; returns a function that stops it.

type Star = { x: number; y: number; r: number; phase: number; speed: number };
type Shooter = { x: number; y: number; vx: number; vy: number; life: number };

export function startNightSky(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const ctx = context;

  let width = 0;
  let height = 0;
  let stars: Star[] = [];
  let shooter: Shooter | null = null;
  let nextShooter = performance.now() + 2_500;
  let frame = 0;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round((width * height) / 5_500);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      // Fewer stars near the hill at the bottom.
      y: Math.pow(Math.random(), 1.4) * height * 0.9,
      r: Math.random() < 0.08 ? 1.6 + Math.random() : 0.5 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.6,
    }));
  }

  function draw(now: number) {
    ctx.clearRect(0, 0, width, height);
    const t = now / 1000;

    for (const star of stars) {
      const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * star.speed + star.phase));
      ctx.globalAlpha = glow;
      ctx.fillStyle = star.r > 1.5 ? "#eaf4ff" : "#bcd6ff";
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!shooter && now >= nextShooter) {
      const fromLeft = Math.random() < 0.5;
      shooter = {
        x: fromLeft ? Math.random() * width * 0.4 : width * (0.6 + Math.random() * 0.4),
        y: Math.random() * height * 0.35,
        vx: (fromLeft ? 1 : -1) * (7 + Math.random() * 4),
        vy: 2.5 + Math.random() * 2,
        life: 1,
      };
      nextShooter = now + 5_000 + Math.random() * 7_000;
    }

    if (shooter) {
      const tail = 14;
      const gradient = ctx.createLinearGradient(
        shooter.x,
        shooter.y,
        shooter.x - shooter.vx * tail,
        shooter.y - shooter.vy * tail,
      );
      gradient.addColorStop(0, `rgba(234, 244, 255, ${shooter.life})`);
      gradient.addColorStop(1, "rgba(234, 244, 255, 0)");
      ctx.globalAlpha = 1;
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(shooter.x, shooter.y);
      ctx.lineTo(shooter.x - shooter.vx * tail, shooter.y - shooter.vy * tail);
      ctx.stroke();

      shooter.x += shooter.vx;
      shooter.y += shooter.vy;
      shooter.life -= 0.012;
      if (shooter.life <= 0 || shooter.x < -200 || shooter.x > width + 200 || shooter.y > height) {
        shooter = null;
      }
    }

    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener("resize", resize);
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
  };
}
