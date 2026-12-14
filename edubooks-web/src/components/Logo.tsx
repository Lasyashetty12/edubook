import type { CSSProperties } from "react";
import { LOGO_BASE, LOGO_PATHS, LOGO_SIZE } from "../assets/logoShapes";

interface LogoProps {
  size?: number;
  className?: string;
}

// Drawn as vector shapes, not an image file: phones set to block pictures still show it.
export default function Logo({ size = 58, className = "" }: LogoProps) {
  const half = LOGO_SIZE / 2;
  return (
    <svg
      className={`logo ${className}`}
      viewBox={`0 0 ${LOGO_SIZE} ${LOGO_SIZE}`}
      role="img"
      aria-label="Manchester Technologies logo"
      style={{ "--logo-size": `${size}px` } as CSSProperties}
    >
      <circle cx={half} cy={half} r={half} fill={LOGO_BASE} />
      {LOGO_PATHS.map(([fill, d]) => (
        <path key={fill} fill={fill} d={d} />
      ))}
    </svg>
  );
}
