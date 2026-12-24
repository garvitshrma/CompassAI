import { useEffect, useRef, useState } from "react";
import { ArrowRight, Github } from "lucide-react";
import { Brand } from "./Brand";
import { INK, Mascot, PatternWord, Ribbon, Rosette, Shape, useShapes } from "./art";
import { useLandingMotion } from "./motion";
import "./landing.css";

const REPO = "https://github.com/garvitshrma/compassai";

/* ---- product window: a conversation that plays itself --------------------- */
const script = [
  { q: "Where’s the pricing page?", a: "Plans start free. Paid plans add more pages and team seats.", take: "Pricing", target: "pricing" },
  { q: "Do you have a student plan?", a: "Yes. Students get the Pro plan free with a college email.", take: "Student plan", target: "students" },
  { q: "How do I cancel?", a: "Go to Settings → Billing and choose Cancel plan. It takes effect at the end of the month.", take: "Billing help", target: "billing" },
];

function DemoWindow() {
  const box = useRef(null);
  const [step, setStep] = useState(0);      // index into the play-through
  const [visible, setVisible] = useState(false);
  const [lit, setLit] = useState("");

  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Each exchange is 4 beats: typing, asked, thinking, answered (+ highlight).
  useEffect(() => {
    if (!visible) return undefined;
    const beat = step % 4;
    const wait = [1500, 700, 1100, 3200][beat];
    const timer = setTimeout(() => {
      const next = step + 1;
      if (next % 4 === 3) setLit(script[Math.floor(step / 4) % script.length].target);
      if (next % 4 === 0) setLit("");
      setStep(next >= script.length * 4 ? 0 : next);
    }, wait);
    return () => clearTimeout(timer);
  }, [step, visible]);

  const current = Math.floor(step / 4);
  const beat = step % 4;
  const done = script.slice(0, current);
  const live = script[current];
  const typed = beat === 0 ? live.q.slice(0, Math.max(1, Math.round(live.q.length * 0.9))) : "";

  return <div className="window" ref={box} data-reveal>
    <div className="window-bar"><span /><span /><span /><b>yourwebsite.com</b></div>
    <div className="window-body">
      <aside className="fake-nav">
        <p className="mono">YOUR WEBSITE</p>
        {["Home", "Features", "Pricing", "Docs", "Blog", "Contact"].map((item) => <span key={item} className={item === "Pricing" && lit ? "on" : ""}>{item}</span>)}
      </aside>
      <div className="fake-page">
        <h4>Simple plans for every team</h4>
        <div className={`fake-block ${lit === "pricing" ? "lit" : ""}`}><b>Pricing</b><i /><i /></div>
        <div className={`fake-block ${lit === "students" ? "lit" : ""}`}><b>Student plan</b><i /><i className="short" /></div>
        <div className={`fake-block ${lit === "billing" ? "lit" : ""}`}><b>Billing help</b><i /><i /></div>
      </div>
      <div className="mini-messenger">
        <div className="mm-head"><span className="mm-avatar"><img src="/brand/compass-glyph-white.svg" alt="" /></span><span><b>Compass</b><small>Answers from this site</small></span></div>
        <div className="mm-log">
          <p className="mm-bubble">Hi! Ask me anything about this site.</p>
          {done.map((item) => <div key={item.q} className="mm-pair">
            <p className="mm-bubble me">{item.q}</p>
            <p className="mm-bubble">{item.a}</p>
          </div>)}
          {beat >= 1 && <p className="mm-bubble me pop">{live.q}</p>}
          {beat === 2 && <p className="mm-bubble typing pop"><i /><i /><i /></p>}
          {beat === 3 && <><p className="mm-bubble pop">{live.a}</p><span className="mm-take pop">📍 {live.take}</span></>}
        </div>
        <div className="mm-input"><span className={beat === 0 ? "typing-text" : "ph"}>{beat === 0 ? typed : "Ask a question…"}</span><i /></div>
      </div>
    </div>
  </div>;
}

/* ---- line-art machines with kaleidoscope screens --------------------------- */
function Screen({ x, y, w, h, seed }) {
  const id = `scr-${seed}`;
  return <g>
    <rect x={x - 6} y={y - 6} width={w + 12} height={h + 12} rx="14" fill="#ECE7DA" stroke={INK} strokeWidth="2.5" />
    <defs><clipPath id={id}><rect x={x} y={y} width={w} height={h} rx="8" /></clipPath></defs>
    <rect x={x} y={y} width={w} height={h} rx="8" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
    <g clipPath={`url(#${id})`}><g transform={`translate(${x + w / 2} ${y + h / 2})`}><Rosette r={Math.max(w, h) * 0.55} seed={seed} /></g></g>
  </g>;
}

function Machines({ flip = false, seed = 1 }) {
  return <svg className={`machines ${flip ? "flip" : ""}`} viewBox="0 0 440 460" aria-hidden="true">
    <g fill="none" strokeLinecap="round">
      {["M110 170 C 120 240 200 230 210 300", "M150 120 C 230 120 250 180 300 190", "M120 330 C 160 380 240 370 270 400", "M330 250 C 360 300 330 330 300 360"].map((d, i) => <g key={i}>
        <path d={d} stroke={INK} strokeWidth="13" />
        <path d={d} stroke={i % 2 ? "#8ED6A8" : "#E4DECF"} strokeWidth="8" className="cable" style={{ "--i": i }} />
      </g>)}
    </g>
    <path d="M90 60 L90 24" stroke={INK} strokeWidth="3" />
    <path d={"M90 6 L95 18 L108 18 L98 26 L102 38 L90 30 L78 38 L82 26 L72 18 L85 18Z"} fill="#FFD166" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" className="twinkle" />
    <Screen x={40} y={60} w={130} h={96} seed={seed} />
    <Screen x={230} y={150} w={150} h={112} seed={seed + 1} />
    <Screen x={20} y={250} w={120} h={100} seed={seed + 2} />
    <Screen x={200} y={320} w={180} h={120} seed={seed + 3} />
    <g className="dish" transform="translate(372 110)">
      <path d="M-26 0 A 30 30 0 0 0 26 0Z" fill="#9DB4FF" stroke={INK} strokeWidth="2.5" transform="rotate(-30)" />
      <path d="M0 0 L14 -22" stroke={INK} strokeWidth="2.5" /><circle cx="14" cy="-24" r="4" fill="#FF9E6D" stroke={INK} strokeWidth="2" />
      <path d="M-6 6 L-6 40 M6 6 L6 40" stroke={INK} strokeWidth="2.5" />
    </g>
  </svg>;
}

/* ---- the tangle that untangles ---------------------------------------------- */
function Tangle() {
  return <svg className="tangle" viewBox="0 0 120 90" aria-hidden="true">
    <path pathLength="1" d="M10 60 C 20 10, 60 10, 55 45 S 20 80, 40 55 S 90 10, 100 40 S 70 85, 60 60 S 95 30, 112 52" fill="none" stroke="#E7B53C" strokeWidth="5" strokeLinecap="round" />
    <path pathLength="1" d="M8 35 C 30 70, 55 75, 62 40 S 95 15, 85 50 S 40 70, 50 35 S 100 70, 114 30" fill="none" stroke="#8ED6A8" strokeWidth="5" strokeLinecap="round" />
    <path pathLength="1" d="M12 48 C 40 40, 50 20, 70 30 S 105 60, 92 70" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
  </svg>;
}

/* ---- cluster for the purple panel ------------------------------------------- */
function Garden() {
  const shapes = useShapes({ width: 640, height: 300, cell: 58, seed: 41, scale: 1.25 });
  // Keep a mound: tall on the left, sloping to nothing on the right.
  const kept = shapes.filter((shape) => shape.y > 300 - Math.pow(1 - shape.x / 640, 0.8) * 270 + 14 * Math.sin(shape.x / 37));
  return <svg className="garden" viewBox="0 0 640 320" aria-hidden="true">
    {kept.map((shape, index) => <g key={index} transform={`translate(${shape.x.toFixed(1)} ${(shape.y + 10).toFixed(1)}) rotate(${shape.rotate})`}>
      <g className={`sh-pop ${shape.spin || "sway"}`} style={{ "--pop": `${(index * 0.03).toFixed(2)}s`, "--wait": `${shape.delay.toFixed(2)}s` }}>
        <Shape type={shape.type} s={shape.s} color={shape.color} alt={shape.alt} />
      </g>
    </g>)}
  </svg>;
}

/* ---- tabs: one demo per kind of site ---------------------------------------- */
const kinds = [
  { id: "docs", label: "Docs", color: "#2F6B3A", text: "Developers find the right page of your docs without guessing the search term.", q: "How do I rotate an API key?", a: "Open Settings → API keys, then choose Rotate. The old key keeps working for 24 hours.", take: "API keys" },
  { id: "store", label: "Online store", color: "#17160F", text: "Shoppers get sizes, delivery times and return rules in one question.", q: "Do you ship to Pune?", a: "Yes. Orders to Pune arrive in 3–5 working days, and delivery is free over ₹999.", take: "Shipping" },
  { id: "club", label: "Club or college", color: "#2E7F86", text: "Members find events, joining steps and who to contact.", q: "How do I join the club?", a: "Fill in the joining form and come to the Friday meetup at 6 pm in the lab.", take: "Join us" },
  { id: "saas", label: "SaaS", color: "#C8581F", text: "Trial users find features and answers before they open a ticket.", q: "Can I invite my team?", a: "Yes. Go to Team → Invite and add their emails. The free plan includes 3 seats.", take: "Team settings" },
  { id: "portfolio", label: "Portfolio", color: "#3A55C8", text: "Recruiters jump straight to the project or skill they care about.", q: "Has she worked with React?", a: "Yes. Three projects use React, including the course planner app.", take: "Projects" },
];

function Kinds() {
  const [active, setActive] = useState(kinds[0].id);
  const kind = kinds.find((item) => item.id === active);
  return <div className="kinds" style={{ "--kind": kind.color }} data-reveal>
    <div className="kind-tabs" role="tablist">
      {kinds.map((item) => <button key={item.id} role="tab" aria-selected={item.id === active} type="button" style={{ "--tab": item.color }}
        className={item.id === active ? "on" : ""} onClick={() => setActive(item.id)}><b>{item.label}</b><small>{item.text}</small></button>)}
    </div>
    <div className="kind-stage">
      <div className="kind-demo" key={kind.id}>
        <div className="kind-site"><p className="mono">{kind.label.toUpperCase()}</p><h4>{kind.text}</h4><i /><i /><i className="short" /></div>
        <div className="kind-chat">
          <p className="mm-bubble me">{kind.q}</p>
          <p className="mm-bubble">{kind.a}</p>
          <span className="mm-take">📍 {kind.take}</span>
        </div>
      </div>
    </div>
  </div>;
}

/* ---- small objects for the four cards --------------------------------------- */
function CardArt({ kind }) {
  const s = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" };
  const art = {
    tag: <g>
      <rect x="14" y="30" width="92" height="56" rx="10" fill="#FFD166" {...s} />
      <path d="M40 48 L30 58 L40 68 M80 48 L90 58 L80 68 M66 44 L54 72" fill="none" {...s} />
      <path d="M60 86 L60 104 M44 104 L76 104" fill="none" {...s} />
    </g>,
    find: <g>
      <circle cx="54" cy="52" r="30" fill="#9DB4FF" {...s} />
      <circle cx="54" cy="52" r="18" fill="#FFFFFF" {...s} />
      <path d="M76 74 L100 98" {...s} strokeWidth="9" />
      <path d="M54 40 C 47 40 45 46 45 49 C 45 55 54 62 54 62 C 54 62 63 55 63 49 C 63 46 61 40 54 40Z" fill="#E7B53C" {...s} strokeWidth="2.4" />
    </g>,
    shield: <g>
      <path d="M60 12 L100 26 C 100 66 84 92 60 106 C 36 92 20 66 20 26Z" fill="#8ED6A8" {...s} />
      <path d="M42 58 L55 71 L80 44" fill="none" {...s} strokeWidth="5" />
    </g>,
    palette: <g>
      <path d="M60 14 C 28 14 12 38 14 62 C 16 88 40 104 60 100 C 72 98 70 86 64 80 C 58 74 62 64 72 66 C 92 70 106 60 106 46 C 106 26 86 14 60 14Z" fill="#FFFFFF" {...s} />
      <circle cx="40" cy="40" r="7" fill="#E7B53C" {...s} strokeWidth="2.4" /><circle cx="62" cy="30" r="7" fill="#FFD166" {...s} strokeWidth="2.4" />
      <circle cx="84" cy="40" r="7" fill="#73D1D1" {...s} strokeWidth="2.4" /><circle cx="34" cy="64" r="7" fill="#9DB4FF" {...s} strokeWidth="2.4" />
    </g>,
  }[kind];
  return <svg className="card-art" viewBox="0 0 120 112" aria-hidden="true">{art}</svg>;
}

const reasons = [
  ["tag", "One script tag.", "Paste it once. No plugin, no build step, no code changes."],
  ["find", "Takes them there.", "Every answer links to the page and highlights the exact section."],
  ["shield", "Only your content.", "Answers come from your pages and notes. Unknown questions are flagged for you."],
  ["palette", "Looks like yours.", "Themes, corners, launcher, starter questions and a home screen title."],
];

export default function Landing() {
  const root = useRef(null);
  useLandingMotion(root);

  useEffect(() => {
    document.body.classList.add("tl-body");
    const page = root.current;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        page?.querySelectorAll("[data-scroll]").forEach((node) => {
          const box = node.getBoundingClientRect();
          const progress = Math.min(1, Math.max(0, 1 - (box.top + box.height / 2) / innerHeight));
          node.style.setProperty("--p", progress.toFixed(3));
        });
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { document.body.classList.remove("tl-body"); removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);

  return <div className="tl" ref={root}>
    <div className="scroll-progress tl-progress" aria-hidden="true" />
    <header className="tl-header tl-frame">
      <Brand />
      <nav aria-label="Main"><a href="#product">Product</a><a href="#sites">Use cases</a><a href="#why">Why Compass</a><a href={REPO} target="_blank" rel="noreferrer">GitHub</a></nav>
      <div className="tl-actions"><a href="/account" className="tl-link">Sign in</a><a href="/account?mode=signup" className="tl-btn solid small">Get started</a></div>
    </header>

    <main>
      <section className="tl-hero tl-frame">
        <a className="tl-announce rise" style={{ "--d": ".05s" }} href="#product"><span>NEW</span> The Compass messenger widget <ArrowRight size={13} /></a>
        <h1 className="rise" style={{ "--d": ".12s" }}>Your visitors have questions.<br />Give them a guide that knows the way.</h1>
        <p className="tl-sub rise" style={{ "--d": ".24s" }}>Compass reads your website, answers in plain words and walks people to the exact section they need. Product, docs, store or club page: one script tag.</p>
        <div className="tl-ctas rise" style={{ "--d": ".34s" }}>
          <a href="/account?mode=signup" className="tl-btn solid" data-magnetic>Get started free</a>
          <a href={REPO} target="_blank" rel="noreferrer" className="tl-btn outline" data-magnetic><Github size={15} /> View on GitHub</a>
        </div>
        <p className="tl-works mono rise" style={{ "--d": ".44s" }}>Works on plain HTML · WordPress · Hugo · Jekyll · Django · Webflow · server-rendered Next.js</p>

        <div className="tl-giant" data-reveal>
          <PatternWord text="HERE." id="hero-word" seed={11} fontSize={500} baseline={0.9} />
          <Ribbon className="r1" color="#17160F">RIGHT PAGE</Ribbon>
          <Ribbon className="r2" color="#2E7F86">RIGHT SECTION</Ribbon>
          <Ribbon className="r3" color="#C8581F">RIGHT NOW</Ribbon>
          <Mascot className="m1" size={58} />
          <Mascot className="m2" size={46} color="#8ED6A8" />
        </div>
        <div id="product" className="tl-window-wrap"><DemoWindow /></div>
      </section>

      <section className="tl-problem tl-frame">
        <Machines seed={3} />
        <div className="tl-problem-copy" data-reveal>
          <p className="mono label">THE NEW REALITY FOR WEBSITES</p>
          <h2>Every site grew into a maze. <strong>And visitors stopped looking.</strong></h2>
          <div data-scroll className="tangle-wrap"><Tangle /></div>
          <p className="serif">Pages pile up. Menus get deeper. The answer is on your site somewhere, but the visitor gives up after two clicks and emails you instead, or leaves.</p>
          <p className="serif">Compass gives every visitor a guide who has read every page, and can point at the right one.</p>
        </div>
        <Machines seed={9} flip />
      </section>

      <section className="tl-frame">
        <div className="tl-panel" data-scroll data-reveal>
          <div className="tl-panel-lead">
            <p className="mono label light">THE COMPASS WAY</p>
            <h2>Answers in seconds.<br />Pages, not guesses.<br />No plugins.</h2>
          </div>
          <div className="tl-panel-grid">
            <div><h3>Reads your whole site</h3><p>Paste your URL. Compass indexes your public pages and remembers where every answer lives.</p></div>
            <div><h3>Fills the gaps</h3><p>Add answers your pages don’t spell out. Questions it can’t answer show up in your dashboard.</p></div>
            <div><h3>Points, not just talks</h3><p>Answers come with a “take me there” button that scrolls to the section and highlights it.</p></div>
            <div><h3>Yours to shape</h3><p>Match your colours, pick a launcher and write your own starter questions.</p></div>
            <div className="tl-panel-cta"><Mascot size={40} color="#FFD166" /><p><b>Compass is free and open source.</b> Run it yourself or use the hosted version.</p>
              <a href="/account?mode=signup" className="tl-btn light small">Try it now</a></div>
          </div>
          <div className="garden-wrap"><Garden /></div>
        </div>
      </section>

      <section className="tl-frame tl-section" id="sites">
        <div data-reveal>
          <p className="mono label">ONE GUIDE, ANY SITE</p>
          <h2 className="tl-h2">Keep visitors moving,<br />whatever you’ve built.</h2>
          <p className="serif tl-lead">Click a kind of site to see the questions Compass answers there.</p>
        </div>
        <Kinds />
      </section>

      <section className="tl-frame tl-section" id="why">
        <div className="tl-why-head" data-reveal>
          <div><p className="mono label">WHY COMPASS?</p><h2 className="tl-h2">Small to add.<br />Big to visitors.</h2>
            <p className="serif tl-lead">Built to be the easiest guide you’ll ever put on a website, and the most honest one.</p></div>
          <Mascot size={110} className="m-big" />
        </div>
        <div className="tl-cards">
          {reasons.map(([art, title, text], index) => <article key={title} className="tl-card" data-reveal style={{ "--i": index }}>
            <p><b>{title}</b> {text}</p><CardArt kind={art} />
          </article>)}
        </div>
      </section>

      <section className="tl-frame tl-final">
        <div className="tl-giant small" data-reveal>
          <span className="blob b1"><Mascot size={54} /></span>
          <span className="blob b2"><Mascot size={48} color="#73D1D1" /></span>
          <PatternWord text="Start here" id="cta-word" seed={29} width={1400} height={330} fontSize={300} tint="#E4DECF" />
        </div>
        <p className="tl-final-sub serif" data-reveal>Create your Compass in a minute, or read the code first.</p>
        <div className="tl-ctas center" data-reveal>
          <a href="/account?mode=signup" className="tl-btn solid" data-magnetic>Get started free</a>
          <a href={REPO} target="_blank" rel="noreferrer" className="tl-btn outline" data-magnetic><Github size={15} /> Star on GitHub</a>
        </div>
      </section>
    </main>

    <footer className="tl-footer tl-frame">
      <div className="tl-footer-cols">
        <div><p className="mono label">PRODUCT</p><a href="#product">How it works</a><a href="#sites">Use cases</a><a href="#why">Why Compass</a><a href="/dashboard">Dashboard</a></div>
        <div><p className="mono label">OPEN SOURCE</p><a href={REPO} target="_blank" rel="noreferrer">GitHub</a><a href={`${REPO}/issues`} target="_blank" rel="noreferrer">Report a bug</a><a href={`${REPO}#readme`} target="_blank" rel="noreferrer">Read the docs</a></div>
        <div><p className="mono label">ACCOUNT</p><a href="/account">Sign in</a><a href="/account?mode=signup">Create account</a></div>
        <div className="tl-footer-brand"><Brand /><p className="serif">Show every visitor the way.</p></div>
      </div>
      <div className="tl-footer-bar"><span>© Compass</span>
        <a className="tl-ask mono" href="/account?mode=signup">ASK COMPASS ON YOUR SITE <svg width="16" height="16" viewBox="-12 -12 24 24" aria-hidden="true"><Shape type="compass" s={22} color="#FFD166" alt="#fff" /></svg></a>
        <a href={REPO} target="_blank" rel="noreferrer">GitHub</a></div>
    </footer>
  </div>;
}
