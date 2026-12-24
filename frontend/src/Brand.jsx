export function Brand({ light = false, href = "/" }) {
  return <a className="brand" href={href} aria-label="Compass home">
    <img src={light ? "/brand/compass-wordmark-white.svg" : "/brand/compass-wordmark-black.svg"} alt="Compass" width="113" height="24" />
  </a>;
}

export function Kicker({ children }) {
  return <p className="kicker"><img src="/brand/compass-glyph-black.svg" alt="" aria-hidden="true" />{children}</p>;
}

/* A torn-paper edge between two bands. `color` is the band it leads into. */
const TEAR = "M0 26 L18 20 L34 25 L52 15 L70 22 L88 12 L104 19 L124 9 L140 17 L160 11 L178 21 L196 13 L214 23 L232 10 L250 18 L270 8 L288 16 L306 11 L322 20 L342 9 L360 17 L378 12 L396 22 L414 10 L432 18 L450 8 L470 19 L488 12 L506 21 L524 9 L542 17 L562 11 L580 23 L598 14 L616 20 L634 9 L652 18 L670 12 L690 22 L708 10 L726 17 L744 8 L762 19 L780 13 L800 21 L800 40 L0 40 Z";
export function Tear({ color, flip = false }) {
  return <svg className={`tear ${flip ? "flip" : ""}`} viewBox="0 0 800 40" preserveAspectRatio="none" aria-hidden="true" style={{ color }}>
    <path d={TEAR} fill="currentColor" />
  </svg>;
}
