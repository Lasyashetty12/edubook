import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import Logo from "./Logo";

const EXAMS = ["JEE", "NEET", "CET", "PU Board"];
const TILT = 0.28; // how far the orbit plane is rolled

/**
 * A book with exam "planets" circling it. Planets grow and pass in front on the near side,
 * shrink and pass behind on the far side. With a mouse the book opens on hover only; on touch, tap to open and tap again to close.
 */
export default function HeroScene() {
  const scene = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const bookRef = useRef<HTMLButtonElement>(null);

  const pointer = useRef("");
  const closing = useRef(0);
  const hover = (over: boolean) => {
    window.clearTimeout(closing.current);
    if (over) setOpen(true);
    // A short wait, so brushing the edge does not snap the cover shut.
    else closing.current = window.setTimeout(() => setOpen(false), 350);
  };
  useEffect(() => () => window.clearTimeout(closing.current), []);

  // Tapping anywhere else closes the book again.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!bookRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    const root = scene.current!;
    const planets = [...root.querySelectorAll<HTMLElement>(".planet")];
    const back = root.querySelector(".orbit.back path")!;
    const front = root.querySelector(".orbit.front path")!;
    const tilt = root.querySelector(".book-tilt")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const orbit = { angle: 0.5, rx: 0, ry: 0 };

    const point = (a: number) => [Math.cos(a) * orbit.rx, (Math.sin(a) + Math.cos(a) * TILT) * orbit.ry];

    function place() {
      planets.forEach((el, i) => {
        const a = orbit.angle + (i / planets.length) * Math.PI * 2;
        const near = (Math.sin(a) + 1) / 2; // 0 = far side, 1 = near side
        const [x, y] = point(a);
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${0.62 + near * 0.5})`;
        el.style.opacity = String(0.5 + near * 0.5);
        el.style.zIndex = Math.sin(a) > 0 ? "4" : "1";
      });
    }

    function measure() {
      const width = root.offsetWidth;
      const height = root.offsetHeight;
      orbit.rx = width / 2 - 52;
      orbit.ry = height * 0.27;
      const half = (from: number) =>
        Array.from({ length: 41 }, (_, i) => {
          const [x, y] = point(from + (i / 40) * Math.PI);
          return `${i ? "L" : "M"}${(width / 2 + x).toFixed(1)} ${(height / 2 + y).toFixed(1)}`;
        }).join("");
      front.setAttribute("d", half(0));
      back.setAttribute("d", half(Math.PI));
      place();
    }

    const spin = (_time: number, delta: number) => {
      orbit.angle += Math.min(delta, 50) * 0.00045; // one revolution in about 14 seconds
      place();
    };

    const resizer = new ResizeObserver(measure);
    resizer.observe(root);
    measure();

    if (still) return () => resizer.disconnect();

    // Only animate while the scene is on screen.
    const watcher = new IntersectionObserver(([entry]) => {
      gsap.ticker.remove(spin);
      if (entry.isIntersecting) gsap.ticker.add(spin);
    });
    watcher.observe(root);

    const intro = gsap.context(() => {
      gsap.from(".book-tilt", { rotationY: -200, scale: 0.4, opacity: 0, duration: 1.5, ease: "power3.out" });
      gsap.from(".planet-body", { scale: 0, opacity: 0, duration: 0.7, stagger: 0.12, delay: 0.7, ease: "back.out(2)" });
      gsap.to(".book-float", { y: -12, duration: 3, ease: "sine.inOut", yoyo: true, repeat: -1 });
    }, root);

    const toX = gsap.quickTo(tilt, "rotationX", { duration: 0.6, ease: "power2.out" });
    const toY = gsap.quickTo(tilt, "rotationY", { duration: 0.6, ease: "power2.out" });
    const follow = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      toY(gsap.utils.clamp(-28, 28, ((e.clientX - r.left - r.width / 2) / window.innerWidth) * 55));
      toX(gsap.utils.clamp(-18, 18, ((r.top + r.height / 2 - e.clientY) / window.innerHeight) * 30));
    };
    window.addEventListener("pointermove", follow, { passive: true });

    return () => {
      gsap.ticker.remove(spin);
      resizer.disconnect();
      watcher.disconnect();
      window.removeEventListener("pointermove", follow);
      intro.revert();
    };
  }, []);

  return (
    <div className="scene" ref={scene}>
      <svg className="orbit back" aria-hidden="true">
        <path />
      </svg>
      <svg className="orbit front" aria-hidden="true">
        <path />
      </svg>

      {EXAMS.map((label) => (
        <div key={label} className="planet" aria-hidden="true">
          <span className="planet-body">
            <i />
            {label}
          </span>
        </div>
      ))}

      <div className="book-stage">
        <div className="book-float">
          <div className="book-tilt">
            <button
              type="button"
              className={`book ${open ? "open" : ""}`}
              aria-pressed={open}
              ref={bookRef}
              aria-label="Open or close the sample book"
              // A mouse only hovers (clicking does nothing); touch and keyboard open and close it by tapping.
              onPointerEnter={(e) => e.pointerType === "mouse" && hover(true)}
              onPointerLeave={(e) => e.pointerType === "mouse" && hover(false)}
              onPointerDown={(e) => (pointer.current = e.pointerType)}
              onClick={(e) => {
                // e.detail is 0 for keyboard presses.
                if (e.detail && pointer.current === "mouse") return;
                setOpen((v) => !v);
              }}
            >
              <span className="leaf back-board" />
              <span className="leaf inner">
                <b>Kinematics</b>
                <span>1. A body starts from rest and accelerates at 2 m/s². Find its speed after 5 s.</span>
                <span>(A) 5 m/s (B) 10 m/s</span>
                <span>(C) 15 m/s (D) 20 m/s</span>
                <em>Easy · JEE</em>
              </span>
              <span className="cover">
                <span className="face front">
                  <Logo size={84} />
                  <span className="c-brand">MANCHESTER TECHNOLOGIES</span>
                  <span className="c-title">
                    Custom
                    <br />
                    Study Material
                  </span>
                  <span className="c-sub">Learn · Practice · Excel</span>
                </span>
                <span className="face inside" />
              </span>
              <span className="spine" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
