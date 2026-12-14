import type { CSSProperties } from "react";
// Built into the page code: some mobile browsers show a blank box for images that load separately.
import logo from "../assets/logo.webp";

interface LogoProps {
  size?: number;
  className?: string;
}

/** The Manchester Technologies emblem. */
export default function Logo({ size = 58, className = "" }: LogoProps) {
  return (
    <span
      className={`logo ${className}`}
      role="img"
      aria-label="Manchester Technologies logo"
      style={{ "--logo-size": `${size}px`, backgroundImage: `url(${logo})` } as CSSProperties}
    />
  );
}
