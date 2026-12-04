/* Reusable premium decoration assets — SVG, palette-matched, decorative only.
   Each export is a positioned ornament; they never receive focus and never
   overlap interactive content (usage controls placement via .decor). */

const C = {
  red: "#D90416", crimson: "#A8101C", gold: "#FFCD00", goldSoft: "#FFE37A",
  green: "#249D70", blue: "#3468A8", ink: "#231F20", white: "#FFFFFF",
};

/* Radial mandala-style ornament — layered rings, petals, gem centre. */
export function Mandala({ size = 220, tone = C.gold, className = "", style }) {
  return (
    <svg className={"decor decor-ring " + className} style={style} width={size} height={size} viewBox="0 0 200 200" fill="none" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="98" stroke={tone} strokeOpacity=".35" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="82" stroke={tone} strokeOpacity=".6" strokeWidth="1.5" strokeDasharray="3 7" />
      <g stroke={tone} strokeOpacity=".55" strokeWidth="2">
        {Array.from({ length: 16 }).map((_, i) => (
          <line key={i} x1="100" y1="100" x2={100 + 70 * Math.cos((i * Math.PI) / 8)} y2={100 + 70 * Math.sin((i * Math.PI) / 8)} strokeOpacity=".4" />
        ))}
      </g>
      <g fill={tone} fillOpacity=".9">
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * Math.PI) / 6;
          return <ellipse key={i} cx={100 + 60 * Math.cos(a)} cy={100 + 60 * Math.sin(a)} rx="9" ry="5" transform={`rotate(${(a * 180) / Math.PI} ${100 + 60 * Math.cos(a)} ${100 + 60 * Math.sin(a)})`} />;
        })}
      </g>
      <circle cx="100" cy="100" r="34" stroke={tone} strokeOpacity=".7" strokeWidth="2" />
      <circle cx="100" cy="100" r="22" fill={C.red} fillOpacity=".16" />
      <circle cx="100" cy="100" r="12" fill={tone} />
      <circle cx="100" cy="100" r="5" fill={C.ink} />
    </svg>
  );
}

/* Geometric side motif — concentric arcs with gem dots, for section edges. */
export function SideMotif({ size = 180, tone = C.blue, className = "", style }) {
  return (
    <svg className={"decor " + className} style={style} width={size} height={size} viewBox="0 0 160 160" fill="none" aria-hidden="true" focusable="false">
      <g stroke={tone} strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M10 150 Q10 60 80 60" strokeOpacity=".85" />
        <path d="M24 150 Q24 74 80 74" strokeOpacity=".65" />
        <path d="M38 150 Q38 88 80 88" strokeOpacity=".45" />
      </g>
      <circle cx="10" cy="150" r="6" fill={C.gold} />
      <circle cx="24" cy="150" r="5" fill={C.red} fillOpacity=".8" />
      <circle cx="38" cy="150" r="4" fill={C.green} />
      <circle cx="80" cy="60" r="7" fill={tone} />
      <circle cx="80" cy="74" r="5" fill={C.gold} />
      <circle cx="80" cy="88" r="4" fill={C.red} fillOpacity=".7" />
    </svg>
  );
}

/* Corner flourish — diagonal petal arc for card/section corners. */
export function CornerFlourish({ size = 140, tone = C.gold, className = "", style, flip = false }) {
  return (
    <svg className={"decor " + className} style={{ ...style, transform: flip ? "scaleX(-1)" : undefined }} width={size} height={size} viewBox="0 0 140 140" fill="none" aria-hidden="true" focusable="false">
      <path d="M4 136 Q4 40 40 40" stroke={tone} strokeWidth="4" strokeLinecap="round" strokeOpacity=".9" />
      <path d="M4 122 Q4 52 52 52" stroke={tone} strokeWidth="3" strokeLinecap="round" strokeOpacity=".6" />
      <g fill={tone}>
        <circle cx="40" cy="40" r="9" />
        <circle cx="52" cy="52" r="6" fillOpacity=".7" />
        <path d="M18 136 l8 -12 8 12 z" fillOpacity=".8" />
      </g>
      <circle cx="78" cy="78" r="4" fill={C.red} fillOpacity=".75" />
      <circle cx="92" cy="64" r="3" fill={C.green} fillOpacity=".8" />
    </svg>
  );
}

/* Geometric divider — floating gem row between sections. */
export function GemDivider({ tone = C.red, style }) {
  return (
    <div className="decor" style={{ display: "flex", justifyContent: "center", width: "100%", ...style }} aria-hidden="true">
      <svg width="120" height="26" viewBox="0 0 120 26" fill="none" focusable="false">
        <path d="M10 13 L20 3 L30 13 L40 3 L50 13 L60 3 L70 13 L80 3 L90 13 L100 3 L110 13" stroke={tone} strokeWidth="2.5" strokeLinecap="round" strokeOpacity=".55" />
        <circle cx="60" cy="13" r="5" fill={tone} />
        <circle cx="60" cy="13" r="2.4" fill={C.white} />
      </svg>
    </div>
  );
}

/* Small floating glass-dot cluster used near hero / CTA areas. */
export function DotCluster({ size = 120, className = "", style }) {
  return (
    <svg className={"decor " + className} style={style} width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true" focusable="false">
      <circle cx="60" cy="60" r="46" stroke={C.gold} strokeWidth="2" strokeDasharray="2 8" strokeOpacity=".7" />
      <circle cx="60" cy="14" r="6" fill={C.red} fillOpacity=".85" />
      <circle cx="104" cy="74" r="5" fill={C.gold} />
      <circle cx="28" cy="92" r="4" fill={C.green} fillOpacity=".8" />
      <circle cx="16" cy="44" r="3.5" fill={C.blue} fillOpacity=".75" />
    </svg>
  );
}

/* Radial burst used behind dark premium panels. */
export function RadialBurst({ size = 260, tone = C.gold, className = "", style }) {
  return (
    <svg className={"decor " + className} style={style} width={size} height={size} viewBox="0 0 200 200" fill="none" aria-hidden="true" focusable="false">
      <g stroke={tone} strokeWidth="2" strokeOpacity=".5">
        {Array.from({ length: 24 }).map((_, i) => {
          const a = (i * Math.PI) / 12;
          return <line key={i} x1="100" y1="100" x2={100 + 88 * Math.cos(a)} y2={100 + 88 * Math.sin(a)} strokeOpacity={.25 + (i % 3) * .25} />;
        })}
      </g>
      <circle cx="100" cy="100" r="52" stroke={tone} strokeWidth="2" strokeDasharray="4 6" strokeOpacity=".5" />
      <circle cx="100" cy="100" r="30" fill={tone} fillOpacity=".12" />
    </svg>
  );
}
