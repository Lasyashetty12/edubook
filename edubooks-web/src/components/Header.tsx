import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Logo from "./Logo";

interface HeaderProps {
  right?: ReactNode;
  /** Collapse the links behind a menu button on small screens. */
  menu?: boolean;
}

export default function Header({ right, menu }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const bar = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;

      // Mark the menu link for the section being read.
      let current = "";
      document.querySelectorAll<HTMLElement>("main section[id]").forEach((s) => {
        if (s.getBoundingClientRect().top < window.innerHeight * 0.45) current = `#${s.id}`;
      });
      document
        .querySelectorAll("#site-nav a[href^='#']")
        .forEach((a) => a.classList.toggle("active", a.getAttribute("href") === current));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={`site-header ${scrolled ? "scrolled" : ""}`}>
      <div className="container nav">
        <Link to="/" className="brand">
          <Logo />
          <div className="brand-divider" />
          <div>
            <div className="brand-name">
              MANCHESTER
              <br />
              TECHNOLOGIES
            </div>
            <div className="brand-tag">INNOVATE · DEVELOP · DOMINATE</div>
          </div>
        </Link>
        {menu && (
          <button
            type="button"
            className={`menu-btn ${open ? "open" : ""}`}
            aria-expanded={open}
            aria-controls="site-nav"
            aria-label="Menu"
            onClick={() => setOpen(!open)}
          >
            <span />
            <span />
          </button>
        )}
        <nav
          id="site-nav"
          className={`nav-links ${menu ? "collapsible" : ""} ${open ? "open" : ""}`}
          onClick={() => setOpen(false)}
        >
          {right}
        </nav>
      </div>
      <span className="progress" ref={bar} aria-hidden="true" />
    </header>
  );
}
