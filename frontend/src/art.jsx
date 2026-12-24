/* Illustration kit for the landing page: pattern shapes, patterned giant
   words, kaleidoscope screens, the compass mascot and ribbons. Everything is
   generated SVG, seeded so it looks the same on every visit. */
import { useEffect, useMemo, useRef } from "react";

export const INK = "#17160F";
export const PALETTE = ["#E7B53C", "#FFD166", "#8ED6A8", "#9DB4FF", "#FF9E6D", "#E4DECF", "#73D1D1", "#FFFFFF"];

export function random(seed) {
  let value = seed % 2147483647 || 1;
  return () => { value = (value * 16807) % 2147483647; return (value - 1) / 2147483646; };
}

export function starPath(points, outer, inner) {
  let d = "";
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 ? inner : outer;
    const angle = (Math.PI * i) / points - Math.PI / 2;
    d += `${i ? "L" : "M"}${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)}`;
  }
  return `${d}Z`;
}

const TYPES = ["star", "ring", "pin", "sparkle", "arrow", "dots", "burst", "zigzag", "compass", "star", "ring", "sparkle"];

/* One small illustrated shape, drawn around (0,0) at size s. */
export function Shape({ type, s, color, alt }) {
  const stroke = { stroke: INK, strokeWidth: Math.max(1.6, s * 0.06), strokeLinejoin: "round", strokeLinecap: "round" };
  switch (type) {
    case "star": return <path d={starPath(8, s * 0.5, s * 0.24)} fill={color} {...stroke} />;
    case "compass": return <g>
      <circle r={s * 0.46} fill={alt} {...stroke} />
      <path d={starPath(4, s * 0.42, s * 0.1)} fill={color} {...stroke} />
      <circle r={s * 0.07} fill={INK} />
    </g>;
    case "ring": return <g>
      <circle r={s * 0.45} fill={color} {...stroke} />
      <circle r={s * 0.22} fill={alt} {...stroke} />
    </g>;
    case "pin": return <g transform={`translate(0 ${s * 0.12})`}>
      <path d={`M0 ${s * 0.42} C ${-s * 0.34} ${s * 0.05} ${-s * 0.36} ${-s * 0.12} ${-s * 0.36} ${-s * 0.2} A ${s * 0.36} ${s * 0.36} 0 1 1 ${s * 0.36} ${-s * 0.2} C ${s * 0.36} ${-s * 0.12} ${s * 0.34} ${s * 0.05} 0 ${s * 0.42}Z`} fill={color} {...stroke} />
      <circle cy={-s * 0.2} r={s * 0.12} fill={alt} {...stroke} />
    </g>;
    case "sparkle": return <path d={`M0 ${-s * 0.5} Q ${s * 0.08} ${-s * 0.08} ${s * 0.5} 0 Q ${s * 0.08} ${s * 0.08} 0 ${s * 0.5} Q ${-s * 0.08} ${s * 0.08} ${-s * 0.5} 0 Q ${-s * 0.08} ${-s * 0.08} 0 ${-s * 0.5}Z`} fill={color} {...stroke} />;
    case "arrow": return <path d={`M${-s * 0.42} ${s * 0.38} L0 ${-s * 0.46} L${s * 0.42} ${s * 0.38} L0 ${s * 0.16}Z`} fill={color} {...stroke} />;
    case "dots": return <g fill={color} {...stroke}>
      <circle cx={-s * 0.24} cy={s * 0.14} r={s * 0.15} /><circle cx={s * 0.24} cy={s * 0.14} r={s * 0.15} /><circle cy={-s * 0.24} r={s * 0.15} />
    </g>;
    case "burst": return <g {...stroke} stroke={color} strokeWidth={s * 0.1}>
      {[0, 45, 90, 135].map((angle) => <line key={angle} x1={0} y1={-s * 0.45} x2={0} y2={s * 0.45} transform={`rotate(${angle})`} />)}
      <circle r={s * 0.12} fill={INK} stroke="none" />
    </g>;
    case "zigzag": return <polyline points={[-0.48, -0.15, -0.24, 0.2, 0, -0.15, 0.24, 0.2, 0.48, -0.15].map((v, i) => (v * s).toFixed(1)).join(" ")} fill="none" {...stroke} stroke={color} strokeWidth={s * 0.14} />;
    default: return null;
  }
}

/* A field of shapes inside a box. Some spin; JS can nudge them (hover/click). */
export function useShapes({ width, height, cell, seed, scale = 1 }) {
  return useMemo(() => {
    const rand = random(seed);
    const shapes = [];
    for (let y = cell / 2; y < height + cell / 2; y += cell * 0.82) {
      for (let x = cell / 2; x < width + cell / 2; x += cell) {
        const s = cell * scale * (0.72 + rand() * 0.6);
        shapes.push({
          x: x + (rand() - 0.5) * cell * 0.7,
          y: y + (rand() - 0.5) * cell * 0.6,
          s, rotate: Math.round(rand() * 360),
          type: TYPES[Math.floor(rand() * TYPES.length)],
          color: PALETTE[Math.floor(rand() * (PALETTE.length - 1))],
          alt: PALETTE[Math.floor(rand() * PALETTE.length)],
          spin: rand() < 0.22 ? (rand() < 0.5 ? "spin" : "spin-rev") : rand() < 0.3 ? "bob" : "",
          delay: rand() * 6,
        });
      }
    }
    return shapes;
  }, [width, height, cell, seed, scale]);
}

export function ShapeField({ shapes, revealFrom = 0, revealSpread = 1 }) {
  return shapes.map((shape, index) => <g key={index} transform={`translate(${shape.x.toFixed(1)} ${shape.y.toFixed(1)}) rotate(${shape.rotate})`}>
    <g className="sh-hover" data-x={shape.x} data-y={shape.y}>
      <g className={`sh-pop ${shape.spin}`} style={{ "--pop": `${((shape.x - revealFrom) / revealSpread * 0.9).toFixed(3)}s`, "--wait": `${shape.delay.toFixed(2)}s` }}>
        <Shape type={shape.type} s={shape.s} color={shape.color} alt={shape.alt} />
      </g>
    </g>
  </g>);
}

/* Giant word filled with the shape pattern. Shapes near the cursor swell; a
   click scatters the shapes around it and lets them drift back. */
export function PatternWord({ text, id, seed = 7, width = 1400, height = 420, fontSize = 400, baseline = 0.84, tint = "#ECE7DA" }) {
  const svg = useRef(null);
  const shapes = useShapes({ width, height, cell: 54, seed });

  useEffect(() => {
    const element = svg.current;
    if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const nodes = [...element.querySelectorAll(".sh-hover")].map((node) => ({ node, x: +node.dataset.x, y: +node.dataset.y }));
    const toLocal = (event) => {
      const box = element.getBoundingClientRect();
      return [((event.clientX - box.left) / box.width) * width, ((event.clientY - box.top) / box.height) * height];
    };
    let frame = 0;
    const move = (event) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const [px, py] = toLocal(event);
        for (const item of nodes) {
          if (item.node.classList.contains("scatter")) continue;
          const distance = Math.hypot(item.x - px, item.y - py);
          item.node.style.transform = distance < 130 ? `scale(${(1 + (1 - distance / 130) * 0.55).toFixed(2)})` : "";
        }
      });
    };
    const leave = () => nodes.forEach((item) => { if (!item.node.classList.contains("scatter")) item.node.style.transform = ""; });
    const click = (event) => {
      const [px, py] = toLocal(event);
      for (const item of nodes) {
        const dx = item.x - px;
        const dy = item.y - py;
        const distance = Math.hypot(dx, dy);
        if (distance > 230) continue;
        const push = (1 - distance / 230) * 90;
        item.node.classList.add("scatter");
        item.node.style.transform = `translate(${(dx / (distance || 1)) * push}px, ${(dy / (distance || 1)) * push}px) rotate(${(Math.random() - 0.5) * 120}deg)`;
        setTimeout(() => { item.node.style.transform = ""; item.node.classList.remove("scatter"); }, 520);
      }
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", leave);
    element.addEventListener("click", click);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", leave);
      element.removeEventListener("click", click);
    };
  }, [width, height]);

  const textProps = { x: width / 2, y: height * baseline, textAnchor: "middle", fontSize, fontFamily: "Rubik, 'Arial Black', sans-serif", fontWeight: 900, textLength: width - 40, lengthAdjust: "spacingAndGlyphs" };
  return <svg ref={svg} className="pattern-word" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={text}>
    <defs><clipPath id={`${id}-clip`}><text {...textProps}>{text}</text></clipPath></defs>
    <g clipPath={`url(#${id}-clip)`}>
      <rect width={width} height={height} fill={tint} />
      <ShapeField shapes={shapes} revealFrom={0} revealSpread={width} />
    </g>
    <text {...textProps} fill="none" stroke={INK} strokeWidth="5" strokeLinejoin="round" className="word-outline">{text}</text>
  </svg>;
}

/* A kaleidoscope: nested star polygons in pastel lines, slowly turning. */
export function Rosette({ r = 60, seed = 3, layers = 7 }) {
  const rand = random(seed);
  const rings = [...Array(layers)].map((_, i) => ({
    points: [6, 8, 10, 12, 16][Math.floor(rand() * 5)],
    outer: r * (1 - i / layers),
    inner: r * (1 - i / layers) * (0.35 + rand() * 0.4),
    color: PALETTE[Math.floor(rand() * (PALETTE.length - 1))],
    rotate: rand() * 40,
  }));
  return <g className="rosette">
    {rings.map((ring, i) => <path key={i} d={starPath(ring.points, ring.outer, ring.inner)} fill="none" stroke={ring.color} strokeWidth="2" transform={`rotate(${ring.rotate})`} className={i % 2 ? "ro-a" : "ro-b"} />)}
    <circle r={r * 0.08} fill={INK} />
  </g>;
}

/* "Compy": a round compass with feet and a needle antenna. */
export function Mascot({ size = 64, color = "#E4DECF", className = "" }) {
  return <svg className={`mascot ${className}`} width={size} height={size * 1.25} viewBox="0 0 80 100" aria-hidden="true">
    <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M28 86 L24 96 M52 86 L56 96" />
      <path d="M40 22 L40 8" />
      <path d="M40 2 L46 12 L34 12Z" fill="#FF9E6D" />
      <circle cx="40" cy="54" r="32" fill={color} />
      <circle cx="40" cy="54" r="22" fill="#FFFFFF" />
      <path d="M40 36 L45 54 L35 54Z" fill="#E7B53C" strokeWidth="2.4" />
      <path d="M40 72 L45 54 L35 54Z" fill="#9DB4FF" strokeWidth="2.4" />
      <circle cx="31" cy="50" r="2.6" fill={INK} stroke="none" className="eye" />
      <circle cx="49" cy="50" r="2.6" fill={INK} stroke="none" className="eye" />
    </g>
  </svg>;
}

export function Ribbon({ children, color = "#17160F", className = "", style }) {
  return <span className={`ribbon ${className}`} style={{ "--rib": color, ...style }}>
    <svg viewBox="0 0 220 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 6 L16 20 L0 34 L28 34 L28 40 L44 34 L176 34 L192 40 L192 34 L220 34 L204 20 L220 6 L192 6 L192 0 L176 6 L44 6 L28 0 L28 6Z" fill="var(--rib)" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </svg>
    <b>{children}</b>
  </span>;
}
