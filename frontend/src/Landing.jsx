import { ArrowRight, ArrowUpRight, Github } from "lucide-react";
import { Brand, Kicker, Tear } from "./Brand";
import Chat from "./Chat";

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

const faqs = [
  ["Will it work on my site?", "If your pages are public, yes. Compass reads the HTML your server sends, so it works with plain sites, WordPress, React apps and everything in between."],
  ["Where do the answers come from?", "Only from the pages Compass indexed and the custom answers you write in the dashboard. It doesn't search the wider web."],
  ["What happens when it doesn't know?", "It says so. The question shows up in your dashboard under unanswered questions, and you can add an answer in one click."],
  ["Why do I have to verify my site?", "So nobody can copy your script tag onto their site. Add a meta tag, a small file or a DNS record, and the widget goes live on your domain."],
  ["Can I change how it looks?", "Yes. Pick a theme, corners, launcher button, starter questions, where it sits and whether it opens by itself."],
  ["What does it cost?", "Nothing. Compass is open source, and the code is on GitHub."],
];

function Landscape() {
  return <svg className="landscape" viewBox="0 0 1440 760" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F6F3EB" /><stop offset=".55" stopColor="#F2E7C9" /><stop offset="1" stopColor="#E9D9A8" />
      </linearGradient>
      <pattern id="contour" width="1440" height="18" patternUnits="userSpaceOnUse">
        <path d="M0 9 C 240 3 480 15 720 9 S 1200 3 1440 9" fill="none" stroke="#FFFDF8" strokeOpacity=".22" strokeWidth="1.2" />
      </pattern>
    </defs>
    <rect width="1440" height="760" fill="url(#sky)" />
    <g transform="translate(0 80)">
    <path d="M0 450 C 240 380 430 400 640 440 S 1030 350 1440 400 V840 H0Z" fill="#B7BE8A" />
    <path d="M0 450 C 240 380 430 400 640 440 S 1030 350 1440 400 V840 H0Z" fill="url(#contour)" />
    <path d="M0 540 C 210 490 390 520 570 490 S 950 440 1150 490 S 1370 520 1440 500 V840 H0Z" fill="#8A9B5E" />
    <path d="M0 540 C 210 490 390 520 570 490 S 950 440 1150 490 S 1370 520 1440 500 V840 H0Z" fill="url(#contour)" />
    <path d="M0 640 C 270 585 530 625 780 605 S 1220 565 1440 615 V840 H0Z" fill="#5B7340" />
    <path d="M0 640 C 270 585 530 625 780 605 S 1220 565 1440 615 V840 H0Z" fill="url(#contour)" />
    <path d="M150 640 C 380 620 520 590 720 560 S 1020 500 1130 455" fill="none" stroke="#17160F" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
    <circle cx="150" cy="640" r="7" fill="#17160F" />
    <g transform="translate(1130 455)">
      <ellipse cx="0" cy="6" rx="16" ry="5" fill="#17160F" opacity=".25" />
      <path d="M0 0 C -14 -16 -16 -24 -16 -30 A16 16 0 1 1 16 -30 C 16 -24 14 -16 0 0Z" fill="#E7B53C" stroke="#17160F" strokeWidth="2.5" />
      <circle cx="0" cy="-30" r="5.5" fill="#17160F" />
    </g>
    <g transform="translate(1158 372)" className="landscape-tag">
      <rect width="148" height="34" rx="8" fill="#FFFDF8" stroke="#17160F" strokeWidth="1.5" />
      <text x="14" y="22" fontSize="14" fontWeight="600" fill="#17160F">Pricing · found it</text>
    </g>
    <g transform="translate(176 556)" className="landscape-tag">
      <rect width="170" height="34" rx="8" fill="#17160F" />
      <text x="14" y="22" fontSize="14" fontWeight="600" fill="#FFFDF8">“Where’s pricing?”</text>
    </g>
    </g>
  </svg>;
}

export default function Landing() {
  return <div className="paper">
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
        <Landscape />
        <div className="hero-copy frame">
          <h1>Show them<br />the way.</h1>
          <p className="lede">Compass answers your visitors’ questions and walks them to the exact spot on your site. One script tag. No more lost visitors.</p>
          <div className="hero-actions">
            <a className="button dark" href="/account?mode=signup">Create your Compass <ArrowRight size={17} /></a>
            <a className="button outline" href={REPO} target="_blank" rel="noreferrer"><Github size={16} /> Star on GitHub</a>
          </div>
        </div>
        <Tear color="var(--paper)" />
      </section>

      <section className="demo frame" id="demo">
        <div className="browser">
          <div className="browser-bar"><span /><span /><span /><b>trailhead.example</b><em>Not a screenshot · ask it something</em></div>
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

      <section className="band mustard" id="how">
        <Tear color="var(--mustard)" flip />
        <div className="frame band-inner">
          <Kicker>HOW IT WORKS</Kicker>
          <h2 className="display">Three steps.</h2>
          <div className="step-grid">
            {steps.map(([number, title, text]) => <article className="paper-card" key={number}>
              <span className="step-number">{number}</span><h3>{title}</h3><p>{text}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="band cream" id="why">
        <Tear color="var(--paper)" flip />
        <div className="frame band-inner">
          <Kicker>WHY COMPASS</Kicker>
          <h2 className="display">Small tag.<br />Big difference.</h2>
          <div className="reason-grid">
            {reasons.map(([figure, label, text]) => <article className="paper-card reason" key={label}>
              <strong>{figure}</strong><span className="reason-label">{label}</span><p>{text}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="band rose">
        <Tear color="var(--rose)" flip />
        <div className="frame band-inner split">
          <div>
            <Kicker>MAKE IT YOURS</Kicker>
            <h2 className="display">Looks like<br />it belongs.</h2>
            <p className="lede">By default Compass borrows your site’s colours and font. Or pick light or dark, choose the corners and the launcher, and write your own starter questions.</p>
            <ul className="ticks">
              <li>Three themes and three corner styles</li><li>Sonar, chat icon or text launcher</li>
              <li>Your own starter questions and placeholder</li><li>Opens on a timer, or hides on phones</li>
            </ul>
          </div>
          <div className="theme-stack">
            <div className="theme-card one"><Chat name="Light" greeting="Hi! Ask me anything about this site." theme="light" radius="round" ask={demoAnswer} suggestions={["What should I pack?"]} /></div>
            <div className="theme-card two"><Chat name="Dark" greeting="Hey there. What are you looking for?" theme="dark" radius="sharp" accent="#E7B53C" ask={demoAnswer} /></div>
          </div>
        </div>
      </section>

      <section className="band indigo" id="faq">
        <Tear color="var(--indigo)" flip />
        <div className="frame band-inner faq">
          <div><Kicker>FAQ</Kicker><h2 className="display">Good<br />questions.</h2></div>
          <dl>{faqs.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
        </div>
      </section>

      <section className="band navy">
        <div className="frame band-inner cta">
          <h2 className="display huge">Lost visitors,<br /><em>found.</em></h2>
          <div className="cta-row">
            <a className="button mustard" href="/account?mode=signup">Create your Compass <ArrowRight size={17} /></a>
            <a className="button ghost" href={REPO} target="_blank" rel="noreferrer"><Github size={16} /> Source on GitHub</a>
          </div>
          <pre className="cta-code"><code>{'<script src="https://compasz.vercel.app/compass-widget.js"\n  data-compass="your-widget-id" defer></script>'}</code></pre>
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
