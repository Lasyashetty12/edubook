import { useEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const MOTION_OK = "(prefers-reduced-motion: no-preference)";

/** 3D entrances for the landing page. Everything is visible without them. */
export function useLandingMotion(scope: RefObject<HTMLElement>) {
  useEffect(() => {
    const media = gsap.matchMedia(scope);
    media.add(MOTION_OK, () => {
      gsap.from(".hero h1 span", {
        rotationX: -95, y: 50, opacity: 0, transformOrigin: "50% 100%", transformPerspective: 700,
        duration: 1.1, stagger: 0.14, ease: "power4.out", clearProps: "all",
      });
      gsap.from(".hero-copy > :not(h1)", { y: 24, opacity: 0, duration: 0.7, stagger: 0.1, delay: 0.25, clearProps: "all" });

      const reveal = (targets: string, from: gsap.TweenVars, trigger: string) =>
        gsap.from(targets, {
          opacity: 0, transformPerspective: 900, duration: 0.9, ease: "power3.out", stagger: 0.12,
          clearProps: "transform,opacity", ...from, scrollTrigger: { trigger, start: "top 88%", once: true },
        });

      gsap.utils.toArray<HTMLElement>(".sec-title h2").forEach((el) =>
        gsap.from(el, {
          rotationX: -80, y: 30, opacity: 0, transformPerspective: 600, transformOrigin: "50% 100%",
          duration: 0.9, ease: "power3.out", clearProps: "transform,opacity",
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        })
      );
      reveal(".step", { rotationY: -70, x: -40, transformOrigin: "0% 50%" }, ".steps");
      reveal(".benefit", { rotationX: -60, x: 60 }, ".benefits");
      // The form only fades up: tilting fields are hard to read and fill in.
      reveal(".enquiry > *", { y: 24, duration: 0.6 }, ".enquiry");

      // The timeline draws itself as you scroll.
      gsap.fromTo(".steps", { "--draw": 0 }, { "--draw": 1, ease: "none", scrollTrigger: { trigger: ".steps", start: "top 85%", end: "top 45%", scrub: 0.5 } });
      gsap.from(".motto", {
        rotationX: 55, scale: 0.8, opacity: 0.1, transformPerspective: 800, ease: "none",
        scrollTrigger: { trigger: ".motto", start: "top 95%", end: "top 70%", scrub: 0.5 },
      });
      gsap.to(".floor", { yPercent: 25, opacity: 0, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
    });
    return () => media.revert();
  }, [scope]);
}

/** Cards matching the selector lean towards the pointer and catch a spot of light. Mouse only. */
export function useTilt(selector: string, strength = 10) {
  useEffect(() => {
    if (!window.matchMedia(`${MOTION_OK} and (hover: hover)`).matches) return;
    const cleanups = [...document.querySelectorAll<HTMLElement>(selector)].map((el) => {
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        el.style.setProperty("--mx", `${x * 100}%`);
        el.style.setProperty("--my", `${y * 100}%`);
        gsap.to(el, { rotationX: (0.5 - y) * strength, rotationY: (x - 0.5) * strength, transformPerspective: 900, duration: 0.4, overwrite: "auto" });
      };
      const leave = () => gsap.to(el, { rotationX: 0, rotationY: 0, duration: 0.7, ease: "power3.out", overwrite: "auto" });
      el.classList.add("spot");
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerleave", leave);
      };
    });
    return () => cleanups.forEach((done) => done());
  }, [selector, strength]);
}
