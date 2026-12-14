const PATHS = {
  database: "M4 6c0-1.7 3.6-3 8-3s8 1.300 8 3-3.600 3-8 3-8-1.300-8-3zm0 0v12c0 1.700 3.600 3 8 3s8-1.300 8-3V6M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3",
  filter: "M3 5h18l-7 8v6l-4 2v-8z",
  book: "M12 6c-2-1.500-5-2-9-1.500v14c4-.500 7 0 9 1.500 2-1.500 5-2 9-1.500v-14c-4-.500-7 0-9 1.500zm0 0v14",
  print: "M7 9V3h10v6M7 17H4v-7a1 1 0 011-1h14a1 1 0 011 1v7h-3M7 14h10v7H7z",
  target: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-4 0a5 5 0 11-10 0 5 5 0 0110 0zm-4 0a1 1 0 11-2 0 1 1 0 012 0z",
  chart: "M3 3v18h18M7 15l4-4 3 3 6-7",
  compass: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5.500-3.500l-2 5-5 2 2-5z",
  check: "M5 12.500l4.500 4.500L19 7.500",
  clock: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-5v5l3.500 2",
  mail: "M3 6h18v12H3zm0 1l9 7 9-7",
  phone: "M5 3h4l2 5-2.500 1.500a11 11 0 006 6L16 13l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z",
};

export type IconName = keyof typeof PATHS;

/** Line icons in the current text colour. Decorative: the adjacent text carries the meaning. */
export default function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon-svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
