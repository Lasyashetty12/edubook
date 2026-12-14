import logo from "../assets/logo.png";

interface LogoProps {
  size?: number;
  className?: string;
}

/** The Manchester Technologies emblem. */
export default function Logo({ size = 58, className }: LogoProps) {
  return <img src={logo} width={size} height={size} className={className} alt="Manchester Technologies logo" style={{ borderRadius: "50%", flexShrink: 0, boxShadow: "0 0 0 1.5px var(--gold), 0 0 14px rgba(232, 184, 74, 0.35)" }} />;
}
