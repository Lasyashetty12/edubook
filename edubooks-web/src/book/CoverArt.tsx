/** Line drawings for the printed cover, one set per subject in the book. */
const hex = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

const serif = { fontFamily: "Georgia, serif", fill: "currentColor", stroke: "none", textAnchor: "middle" } as const;

const ART: Record<string, JSX.Element> = {
  Physics: (
    <>
      {[0, 60, 120].map((turn) => (
        <ellipse key={turn} cx="50" cy="42" rx="38" ry="14" transform={`rotate(${turn} 50 42)`} />
      ))}
      <circle cx="50" cy="42" r="5" fill="currentColor" />
      <text x="50" y="94" fontSize="13" {...serif}>E = mc²</text>
    </>
  ),
  Chemistry: (
    <>
      <path d="M40 14h20M44 14v22L24 70a5 5 0 0 0 4 8h44a5 5 0 0 0 4-8L56 36V14" />
      <path d="M32 58h36" />
      <polygon points={hex(82, 24, 13)} />
      <circle cx="82" cy="24" r="7" />
      <circle cx="46" cy="68" r="2.5" />
      <circle cx="56" cy="63" r="3.5" />
      <text x="50" y="94" fontSize="13" {...serif}>H₂O · CO₂</text>
    </>
  ),
  Mathematics: (
    <>
      <path d="M14 76V10M14 76h72" />
      <path d="M18 72C32 70 36 20 50 20s18 46 34 48" />
      <path d="M58 18l22 0L80 40z" />
      <text x="30" y="30" fontSize="22" {...serif}>π</text>
      <text x="68" y="68" fontSize="20" {...serif}>∑</text>
      <text x="50" y="94" fontSize="13" {...serif}>∫ f(x) dx</text>
    </>
  ),
  Biology: (
    <>
      <path d="M34 8c0 20 32 18 32 36S34 62 34 80" />
      <path d="M66 8c0 20-32 18-32 36s32 18 32 36" />
      <path d="M37 14h26M42 22h16M42 66h16M37 74h26M38 36h24M38 52h24" />
      <text x="50" y="96" fontSize="13" {...serif}>DNA</text>
    </>
  ),
};

export default function CoverArt({ subjects }: { subjects: string[] }) {
  return (
    <div className="cover-art" aria-hidden="true">
      {subjects
        .filter((s) => ART[s])
        .map((s) => (
          <svg key={s} viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {ART[s]}
          </svg>
        ))}
    </div>
  );
}
