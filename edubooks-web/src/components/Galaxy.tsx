import { useEffect, useRef } from "react";
import { gsap } from "gsap";

type Star = { x: number; y: number; z: number; phase: number; glint: boolean };
type Spark = { x: number; y: number; vx: number; vy: number; life: number };

const newStar = (z = Math.random()): Star => ({
  x: Math.random() * 2 - 1,
  y: Math.random() * 2 - 1,
  z: 0.2 + z * 0.8,
  phase: Math.random() * Math.PI * 2,
  glint: Math.random() < 0.09,
});

/** Gold glitter in 3D behind the page: drifts towards the viewer and reacts to the pointer and clicks. */
export default function Galaxy() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // One pre-drawn glow, stamped for every star.
    const glow = document.createElement("canvas");
    glow.width = glow.height = 32;
    const g = glow.getContext("2d")!;
    const fill = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    fill.addColorStop(0, "rgba(255,244,196,1)");
    fill.addColorStop(0.25, "rgba(251,227,142,0.8)");
    fill.addColorStop(1, "rgba(232,184,74,0)");
    g.fillStyle = fill;
    g.fillRect(0, 0, 32, 32);

    let w = 0;
    let h = 0;
    let stars: Star[] = [];
    let sparks: Spark[] = [];
    const pointer = { x: -999, y: -999 };
    const camera = { x: 0, y: 0 };

    function draw(time = 0, delta = 16) {
      const step = Math.min(delta, 50) / 16;
      ctx!.clearRect(0, 0, w, h);
      const tx = pointer.x < 0 ? 0 : pointer.x / w - 0.5;
      const ty = pointer.y < 0 ? 0 : pointer.y / h - 0.5;
      camera.x += (tx - camera.x) * 0.04 * step;
      camera.y += (ty - camera.y) * 0.04 * step;

      for (const s of stars) {
        s.z -= 0.00045 * step;
        if (s.z < 0.2) Object.assign(s, newStar(1));
        const depth = 1 - s.z;
        let x = w / 2 + (s.x * w * 0.3) / s.z - camera.x * depth * 130;
        let y = h / 2 + (s.y * h * 0.3) / s.z - camera.y * depth * 130;
        if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;

        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 140) {
          // Push away from the pointer and draw a faint thread back to it.
          const push = (1 - dist / 140) * 30;
          x += (dx / (dist || 1)) * push;
          y += (dy / (dist || 1)) * push;
          ctx!.strokeStyle = `rgba(232,184,74,${(1 - dist / 140) * 0.28})`;
          ctx!.beginPath();
          ctx!.moveTo(pointer.x, pointer.y);
          ctx!.lineTo(x, y);
          ctx!.stroke();
        }

        const twinkle = 0.55 + 0.45 * Math.sin(time * 2.2 + s.phase);
        const size = 2 + depth * 9;
        ctx!.globalAlpha = Math.min(1, (0.25 + depth) * twinkle);
        ctx!.drawImage(glow, x - size / 2, y - size / 2, size, size);
        if (s.glint) {
          const r = size * 1.3 * twinkle;
          ctx!.fillStyle = "#fbe38e";
          ctx!.fillRect(x - r, y - 0.5, r * 2, 1);
          ctx!.fillRect(x - 0.5, y - r, 1, r * 2);
        }
        ctx!.globalAlpha = 1;
      }

      sparks = sparks.filter((p) => p.life > 0);
      for (const p of sparks) {
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.vy += 0.05 * step;
        p.life -= 0.02 * step;
        ctx!.globalAlpha = Math.max(0, p.life);
        ctx!.drawImage(glow, p.x - 5, p.y - 5, 10, 10);
      }
      ctx!.globalAlpha = 1;
    }

    // Half the frame rate is enough for slow drifting glitter and leaves time for the page.
    let waited = 0;
    function tick(time: number, delta: number) {
      waited += delta;
      if (waited < 30) return;
      draw(time, waited);
      waited = 0;
    }

    function resize() {
      const ratio = 1; // soft glows look the same, at under half the pixels
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = w * ratio;
      canvas!.height = h * ratio;
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(90, Math.round((w * h) / 12000));
      stars = Array.from({ length: count }, () => newStar());
      if (still) draw();
    }

    const move = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const leave = () => {
      pointer.x = pointer.y = -999;
    };
    const burst = (e: PointerEvent) => {
      move(e);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const v = 1.5 + Math.random() * 3;
        sparks.push({ x: e.clientX, y: e.clientY, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
      }
    };
    const release = (e: PointerEvent) => e.pointerType !== "mouse" && leave();

    resize();
    window.addEventListener("resize", resize);
    if (!still) {
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("pointerdown", burst, { passive: true });
      window.addEventListener("pointerup", release, { passive: true });
      document.documentElement.addEventListener("pointerleave", leave);
      gsap.ticker.add(tick);
    }
    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", burst);
      window.removeEventListener("pointerup", release);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);

  return <canvas ref={ref} className="galaxy" aria-hidden="true" />;
}
