// Branch logo lockup: wordmark + road line + highlight + code badge,
// with two decorative elements on each side. Decorative only (aria-hidden),
// built from the premium glass design system (no external assets needed).

export default function BranchLogo({ language = "en", code = "WHCP-01" }) {
  const town = language === "si" ? "පිළිමතලාව" : "Pilimathalawa";
  return (
    <div className="branch-logo" role="img" aria-label="Waruna Hanuara Chinna Pilimathalawa">
      {/* left side: two decorative elements */}
      <span className="bl-side bl-left" aria-hidden="true">
        <svg viewBox="0 0 80 24" width="80" height="24" fill="none">
          <circle cx="6" cy="12" r="3.4" fill="#D90416" />
          <circle cx="20" cy="12" r="2.4" fill="#FFCD00" />
          <circle cx="34" cy="12" r="2.4" fill="#D90416" />
          <circle cx="48" cy="12" r="1.8" fill="#FFCD00" />
          <line x1="7" y1="12" x2="46" y2="12" stroke="#231F20" strokeWidth="1.2" strokeDasharray="3 3" />
        </svg>
      </span>

      <span className="bl-orb bl-orb-l" aria-hidden="true" />
      <span className="bl-orb bl-orb-l2" aria-hidden="true" />

      {/* centre: wordmark + road + highlight + code */}
      <span className="bl-core">
        <span className="bl-highlight" aria-hidden="true" />
        <span className="bl-wordmark">
          <svg className="bl-road" viewBox="0 0 24 12" width="24" height="12" fill="none" aria-hidden="true">
            <path d="M2 10L10 2l12 8" stroke="#FFCD00" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M10 2v16" stroke="#231F20" strokeWidth="1.6" strokeDasharray="2.4 3" opacity=".55" />
          </svg>
          <span className="bl-text">
            <b>Waruna Hanuara Chinna</b>
            <i>{town}</i>
          </span>
        </span>
        <span className="bl-code" aria-hidden="true">{code}</span>
        <span className="bl-highlight bl-highlight-b" aria-hidden="true" />
      </span>

      {/* right side: two decorative elements */}
      <span className="bl-orb bl-orb-r" aria-hidden="true" />
      <span className="bl-orb bl-orb-r2" aria-hidden="true" />
      <span className="bl-side bl-right" aria-hidden="true">
        <svg viewBox="0 0 80 24" width="80" height="24" fill="none">
          <line x1="34" y1="12" x2="73" y2="12" stroke="#231F20" strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="36" cy="12" r="1.8" fill="#FFCD00" />
          <circle cx="50" cy="12" r="2.4" fill="#D90416" />
          <circle cx="64" cy="12" r="2.4" fill="#FFCD00" />
          <circle cx="74" cy="12" r="3.4" fill="#D90416" />
        </svg>
      </span>
    </div>
  );
}
