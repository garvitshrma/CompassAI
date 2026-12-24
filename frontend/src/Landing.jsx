import { useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Github, Plus } from "lucide-react";
import { Brand, Kicker, Tear } from "./Brand";
import Chat from "./Chat";
import { sparks, useLandingMotion } from "./motion";

const REPO = "https://github.com/garvitshrma/compassai";

const example = [
  { role: "user", text: "Where do I start with backcountry hiking?" },
  { role: "assistant", text: "Start with the beginner trail guide. It covers route planning, what to pack, and three easy first hikes.", url: "#trail-guide", heading: "Open the beginner guide" },
];

async function demoAnswer(question) {
  await new Promise((resolve) => setTimeout(resolve, 450));
  if (/pack|gear|bring|equip|shoes/i.test(question)) {
    return { found: true, explanation: "Bring water, sturdy shoes, a warm layer and an offline map.", url: "#trail-guide", heading: "See the trail checklist" };
  }
  if (/hike|hiking|trail|backcountry|route|beginner|start|easy/i.test(question)) {
    return { found: true, explanation: "Try Meadow Loop, an easy 2 km walk, or Pine Ridge for a gentle 3 km climb.", url: "#trail-guide", heading: "Open the beginner guide" };
  }
  return { found: false, reason: "This demo only knows about easy trails and what to pack. Try one of those." };
}

const steps = [
  ["01", "Index your site", "Paste your URL. Compass reads your public pages and remembers where every answer lives."],
  ["02", "Fill the gaps", "Add the answers your pages don't spell out: hours, policies, the questions people email you."],
  ["03", "Paste one tag", "Drop a single script tag on your site. The widget appears in the corner, ready for questions."],
];

const reasons = [
  ["1", "script tag", "Works on any site and any framework. No build step, no plugin."],
  ["→", "takes them there", "Every answer links to the right page and highlights the exact section."],
  ["0", "made-up answers", "Compass answers from your pages and notes. If it isn't there, it says so."],
  ["Free", "and open source", "Read the code, run it yourself, or send a pull request."],
];

const ticker = [
  "Where’s pricing?", "How do I join?", "Is there a student discount?", "When are you open?",
  "Where’s the API reference?", "How do I reset my password?", "Do you ship to India?", "Who do I contact?",
];

const faqs = [
  ["Will it work on my site?", "If your pages are public, yes. Compass reads the HTML your server sends, so it works with plain sites, WordPress, React apps and everything in between."],
  ["Where do the answers come from?", "Only from the pages Compass indexed and the custom answers you write in the dashboard. It doesn't search the wider web."],
  ["What happens when it doesn't know?", "It says so. The question shows up in your dashboard under unanswered questions, and you can add an answer in one click."],
  ["Why do I have to verify my site?", "So nobody can copy your script tag onto their site. Add a meta tag, a small file or a DNS record, and the widget goes live on your domain."],
  ["Can I change how it looks?", "Yes. Pick a theme, corners, launcher button, starter questions, where it sits and whether it opens by itself."],
  ["What does it cost?", "Nothing. Compass is open source, and the code is on GitHub."],
];

function Landscape({ onPin }) {
  return <svg className="landscape" viewBox="0 0 1440 760" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F6F3EB" /><stop offset=".55" stopColor="#F2E7C9" /><stop offset="1" stopColor="#E9D9A8" />
      </linearGradient>
      <pattern id="contour" width="1440" height="18" patternUnits="userSpaceOnUse">
        <path d="M0 9 C 240 3 480 15 720 9 S 1200 3 1440 9" fill="none" stroke="#FFFDF8" strokeOpacity=".22" strokeWidth="1.2" />
      </pattern>
      <mask id="trail-reveal" maskUnits="userSpaceOnUse">
        <path className="trail-draw" d="M150 640 C 380 620 520 590 720 560 S 1020 500 1130 455" pathLength="1" fill="none" stroke="#fff" strokeWidth="14" />
      </mask>
    </defs>
    <rect width="1440" height="760" fill="url(#sky)" />
    <g className="compass-rose" transform="translate(1250 150)">
      <circle r="58" fill="#FFFDF8" fillOpacity=".55" stroke="#17160F" strokeOpacity=".5" strokeWidth="1.5" />
      <circle r="46" fill="none" stroke="#17160F" strokeOpacity=".18" strokeDasharray="2 6" />
      {["N", "E", "S", "W"].map((letter, index) => <text key={letter} x={[0, 70, 0, -70][index]} y={[-66, 5, 76, 5][index]} textAnchor="middle" fontSize="12" fontWeight="700" fill="#17160F" fillOpacity=".55">{letter}</text>)}
      <g className="needle-hub"><g className="needle">
        <path d="M0 -40 L8 0 L-8 0Z" fill="#17160F" />
        <path d="M0 40 L8 0 L-8 0Z" fill="#E7B53C" stroke="#17160F" strokeWidth="1" />
        <circle r="4" fill="#FFFDF8" stroke="#17160F" strokeWidth="1.5" />
      </g></g>
    </g>
    <g transform="translate(0 80)">
      <g className="hill hill-far">
        <path d="M-40 450 C 240 380 430 400 640 440 S 1030 350 1480 400 V840 H-40Z" fill="#B7BE8A" />
        <path d="M-40 450 C 240 380 430 400 640 440 S 1030 350 1480 400 V840 H-40Z" fill="url(#contour)" />
      </g>
      <g className="hill hill-mid">
        <path d="M-40 540 C 210 490 390 520 570 490 S 950 440 1150 490 S 1370 520 1480 500 V840 H-40Z" fill="#8A9B5E" />
        <path d="M-40 540 C 210 490 390 520 570 490 S 950 440 1150 490 S 1370 520 1480 500 V840 H-40Z" fill="url(#contour)" />
      </g>
      <g className="hill hill-near">
        <path d="M-40 640 C 270 585 530 625 780 605 S 1220 565 1480 615 V840 H-40Z" fill="#5B7340" />
        <path d="M-40 640 C 270 585 530 625 780 605 S 1220 565 1480 615 V840 H-40Z" fill="url(#contour)" />
        <path d="M150 640 C 380 620 520 590 720 560 S 1020 500 1130 455" fill="none" stroke="#17160F" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" mask="url(#trail-reveal)" />
        <circle className="trail-start" cx="150" cy="640" r="7" fill="#17160F" />
        <g className="pin-spot" transform="translate(1130 455)">
          <g className="pin" onClick={onPin} role="presentation">
            <ellipse className="pin-shadow" cx="0" cy="6" rx="16" ry="5" fill="#17160F" opacity=".25" />
            <g className="pin-body">
              <path d="M0 0 C -14 -16 -16 -24 -16 -30 A16 16 0 1 1 16 -30 C 16 -24 14 -16 0 0Z" fill="#E7B53C" stroke="#17160F" strokeWidth="2.5" />
              <circle cx="0" cy="-30" r="5.5" fill="#17160F" />
            </g>
            <circle r="34" cy="-22" fill="transparent" />
          </g>
        </g>
        <g transform="translate(1158 372)"><g className="tag tag-found">
          <rect width="148" height="34" rx="8" fill="#FFFDF8" stroke="#17160F" strokeWidth="1.5" />
          <text x="14" y="22" fontSize="14" fontWeight="600" fill="#17160F">Pricing · found it</text>
        </g></g>
        <g transform="translate(176 556)"><g className="tag tag-question">
          <rect width="170" height="34" rx="8" fill="#17160F" />
          <text x="14" y="22" fontSize="14" fontWeight="600" fill="#FFFDF8">“Where’s pricing?”</text>
        </g></g>
      </g>
    </g>
  </svg>;
}

function Words({ text, start = 0 }) {
  return text.split(" ").map((word, index) => <span className="word" key={index} style={{ "--i": index + start }}><span>{word}</span></span>)
    .reduce((all, word, index) => index ? [...all, " ", word] : [word], []);
}

export default function Landing() {
  const root = useRef(null);
  const [front, setFront] = useState("one");
  useLandingMotion(root);

  function hitPin(event) {
    // Restart the hop animation on the pin, and pop the "found it" tag again.
    const pin = event.currentTarget;
    const tag = pin.ownerSVGElement?.querySelector(".tag-found");
    for (const node of [pin, tag]) {
      if (!node) continue;
      node.classList.remove("hop");
      node.getBoundingClientRect();
      node.classList.add("hop");
    }
    sparks(event.clientX, event.clientY);
  }

  function shuffle(card) {
    return (event) => {
      if (card === front) return;
      event.preventDefault();
      setFront(card);
    };
  }

  return <div className="paper landing" ref={root}>
    <div className="scroll-progress" aria-hidden="true" />
    <header className="site-header frame">
      <Brand />
      <nav aria-label="Main"><a href="#how">How it works</a><a href="#why">Why Compass</a><a href="#faq">FAQ</a></nav>
      <div className="header-actions">
        <a className="icon-link" href={REPO} target="_blank" rel="noreferrer" aria-label="Compass on GitHub"><Github size={18} /></a>
        <a className="sign-in" href="/account">Sign in</a>
        <a className="button dark small" href="/account?mode=signup">Get started</a>
      </div>
    </header>

    <main>
      <section className="hero">
        <div className="landscape-wrap"><Landscape onPin={hitPin} /></div>
        <div className="hero-copy frame">
          <h1 aria-label="Show them the way."><span aria-hidden="true"><Words text="Show them" /><br /><Words text="the way." start={2} /></span></h1>
          <p className="lede rise" style={{ "--d": ".55s" }}>Compass answers your visitors’ questions and walks them to the exact spot on your site. One script tag. No more lost visitors.</p>
          <div className="hero-actions rise" style={{ "--d": ".7s" }}>
            <a className="button dark" data-magnetic href="/account?mode=signup">Create your Compass <ArrowRight size={17} /></a>
            <a className="button outline" data-magnetic href={REPO} target="_blank" rel="noreferrer"><Github size={16} /> Star on GitHub</a>
          </div>
          <p className="hint rise" style={{ "--d": "2.6s" }}>Psst, click the pin.</p>
        </div>
        <Tear color="var(--paper)" />
      </section>

      <section className="demo frame" id="demo">
        <div className="browser" data-reveal>
          <div className="browser-bar"><span /><span /><span /><b>trailhead.example</b><em><i className="live-dot" />Not a screenshot · ask it something</em></div>
          <div className="browser-page" id="trail-guide">
            <div className="fake-site">
              <p className="fake-kicker">TRAILHEAD</p>
              <h2>Find your<br />next trail.</h2>
              <p>Meadow Loop is an easy 2 km walk. Bring water, sturdy shoes, a warm layer and an offline map.</p>
              <div className="fake-lines"><i /><i /><i /></div>
            </div>
            <div className="demo-chat">
              <Chat name="Trailhead Guide" greeting="Hi! I can help you find a trail or plan what to bring." initial={example}
                suggestions={["Find an easy hike", "What should I pack?"]} ask={demoAnswer} />
            </div>
          </div>
        </div>
      </section>

      <div className="ticker" aria-label="Questions visitors ask">
        <div className="ticker-track">
          {[0, 1].map((copy) => <div className="ticker-group" key={copy} aria-hidden={copy === 1}>
            {ticker.map((question) => <span key={question}><img src="/brand/compass-glyph-white.svg" alt="" />{question}</span>)}
          </div>)}
        </div>
      </div>

      <section className="band mustard" id="how">
        <Tear color="var(--mustard)" flip />
        <div className="frame band-inner">
          <div data-reveal><Kicker>HOW IT WORKS</Kicker><h2 className="display">Three steps.</h2></div>
          <div className="step-grid">
            {steps.map(([number, title, text], index) => <article className="paper-card" data-reveal data-tilt style={{ "--i": index }} key={number}>
              <span className="step-number">{number}</span><h3>{title}</h3><p>{text}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="band cream" id="why">
        <Tear color="var(--paper)" flip />
        <div className="frame band-inner">
          <div data-reveal><Kicker>WHY COMPASS</Kicker><h2 className="display">Small tag.<br />Big difference.</h2></div>
          <div className="reason-grid">
            {reasons.map(([figure, label, text], index) => <article className="paper-card reason" data-reveal data-tilt style={{ "--i": index }} key={label}>
              <strong>{figure}</strong><span className="reason-label">{label}</span><p>{text}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="band rose">
        <Tear color="var(--rose)" flip />
        <div className="frame band-inner split">
          <div data-reveal>
            <Kicker>MAKE IT YOURS</Kicker>
            <h2 className="display">Looks like<br />it belongs.</h2>
            <p className="lede">By default Compass borrows your site’s colours and font. Or pick light or dark, choose the corners and the launcher, and write your own starter questions.</p>
            <ul className="ticks">
              <li>Three themes and three corner styles</li><li>Sonar, chat icon or text launcher</li>
              <li>Your own starter questions and placeholder</li><li>Opens on a timer, or hides on phones</li>
            </ul>
          </div>
          <div className="theme-stack" data-reveal>
            <div className={`theme-card one ${front === "one" ? "front" : ""}`} onClickCapture={shuffle("one")}>
              <Chat name="Light" greeting="Hi! Ask me anything about this site." theme="light" radius="round" ask={demoAnswer} suggestions={["What should I pack?"]} />
            </div>
            <div className={`theme-card two ${front === "two" ? "front" : ""}`} onClickCapture={shuffle("two")}>
              <Chat name="Dark" greeting="Hey there. What are you looking for?" theme="dark" radius="sharp" accent="#E7B53C" ask={demoAnswer} />
            </div>
            <p className="stack-hint">Click the card behind to swap</p>
          </div>
        </div>
      </section>

      <section className="band indigo" id="faq">
        <Tear color="var(--indigo)" flip />
        <div className="frame band-inner faq">
          <div data-reveal><Kicker>FAQ</Kicker><h2 className="display">Good<br />questions.</h2></div>
          <div className="faq-list">{faqs.map(([q, a], index) => <details key={q} data-reveal style={{ "--i": index }} open={index === 0}>
            <summary>{q}<Plus size={18} /></summary><p>{a}</p>
          </details>)}</div>
        </div>
      </section>

      <section className="band navy">
        <div className="frame band-inner cta">
          <h2 className="display huge" data-reveal>Lost visitors,<br /><em className="scribble">found.
            <svg viewBox="0 0 220 24" preserveAspectRatio="none" aria-hidden="true"><path d="M4 16 C 50 6 110 4 216 12 M30 20 C 90 14 150 14 200 18" pathLength="1" /></svg>
          </em></h2>
          <div className="cta-row" data-reveal>
            <a className="button mustard" data-magnetic href="/account?mode=signup">Create your Compass <ArrowRight size={17} /></a>
            <a className="button ghost" data-magnetic href={REPO} target="_blank" rel="noreferrer"><Github size={16} /> Source on GitHub</a>
          </div>
          <pre className="cta-code" data-reveal><code>{'<script src="https://compasz.vercel.app/compass-widget.js"\n  data-compass="your-widget-id" defer></script>'}</code></pre>
        </div>
        <footer className="frame footer">
          <Brand light />
          <div className="footer-cols">
            <div><span>Product</span><a href="#how">How it works</a><a href="#faq">FAQ</a><a href="/dashboard">Dashboard</a></div>
            <div><span>Project</span><a href={REPO} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={13} /></a><a href={`${REPO}/issues`} target="_blank" rel="noreferrer">Report a bug <ArrowUpRight size={13} /></a></div>
            <div><span>Account</span><a href="/account">Sign in</a><a href="/account?mode=signup">Create account</a></div>
          </div>
        </footer>
      </section>
    </main>
  </div>;
}
