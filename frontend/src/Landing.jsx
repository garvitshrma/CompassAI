import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Braces, Compass, CornerDownRight, Globe2, PanelsTopLeft, Search } from "lucide-react";
import { Brand } from "./Brand";
import Chat from "./Chat";

const example = [
  { role: "user", text: "Where do I start with backcountry hiking?" },
  { role: "assistant", text: "Start with our beginner trail guide. It covers route planning, what to pack, and three easy first hikes.", url: "#trail-guide", heading: "Open the beginner guide" },
];

async function demoAnswer(question) {
  if (/pack|gear|bring|equip|shoes/i.test(question)) {
    return { found: true, explanation: "Bring water, sturdy shoes, a warm layer, and an offline map.", url: "#trail-guide", heading: "See the trail checklist" };
  }
  if (/hike|hiking|trail|backcountry|route|beginner|start/i.test(question)) {
    return { found: true, explanation: "Start with Meadow Loop, an easy 2 km walk, or Pine Ridge for a gentle 3 km climb.", url: "#trail-guide", heading: "Open the beginner guide" };
  }
  return { found: false, reason: "Try asking this sample guide about an easy trail or what to pack." };
}

export default function Landing() {
  return <>
    <header className="site-header frame">
      <Brand />
      <nav aria-label="Main navigation"><a href="#how">How it works</a><a href="#installation">Installation</a></nav>
      <div className="header-actions"><a className="sign-in" href="/account">Sign in</a><a className="button small primary" href="/account?mode=signup">Get started <ArrowUpRight size={15} /></a></div>
    </header>
    <main>
      <section className="hero frame">
        <div className="hero-copy">
          <p className="eyebrow"><Compass size={15} /> THE AI GUIDE FOR YOUR WEBSITE</p>
          <h1>Give visitors<br />a <em>way forward.</em></h1>
          <p className="lede">Compass answers questions, guides people to the right page, and fits into your website with a single script tag.</p>
          <div className="hero-actions"><a className="button primary" href="/account?mode=signup">Create your Compass <ArrowRight size={17} /></a><a className="button secondary" href="#live-demo">Try the demo <ArrowDown size={16} /></a></div>
          <p className="hero-note"><Braces size={15} /> Built for the website you already have.</p>
        </div>
        <div className="hero-visual" id="live-demo">
          <div className="visual-label"><span className="signal" /> INTERACTIVE DEMO <span>TRAILHEAD FIELD GUIDE</span></div>
          <div className="radar" aria-hidden="true">
            <div className="radar-rings"><span /><span /><span /><span /><i /><b /></div>
            <div className="radar-needle"><Compass size={146} strokeWidth={.7} /></div>
          </div>
          <div className="trail-window" aria-hidden="true"><div className="trail-bar"><span /><span /><span /><b>trailhead.example</b></div><div className="trail-page"><p>◈ &nbsp; TRAILHEAD</p><strong>Find your<br />next trail.</strong><div className="terrain" /></div></div>
          <div className="hero-chat"><Chat name="Trailhead Guide" greeting="Hi! I can help you find a trail or plan what to bring." initial={example} suggestions={["Find an easy hike", "What should I pack?"]} ask={demoAnswer} /></div>
        </div>
      </section>
      <section className="features-section" id="how"><div className="frame">
        <p className="eyebrow">HOW IT WORKS</p><h2>From first question to the right page.</h2>
        <div className="feature-grid">
          <article><span className="feature-icon"><Search size={22} /></span><h3>Index your website</h3><p>Compass reads your public pages and remembers where the answers live.</p></article>
          <article><span className="feature-icon"><BookOpen size={22} /></span><h3>Add your own knowledge</h3><p>Give it the FAQs, policies, and details your visitors need, straight from your dashboard.</p></article>
          <article><span className="feature-icon"><PanelsTopLeft size={22} /></span><h3>Make it yours</h3><p>Match your site's type and colors, then choose a greeting and where the widget appears.</p></article>
        </div>
      </div></section>
      <section id="installation" className="install frame">
        <div><p className="eyebrow"><Braces size={16} /> INSTALLATION</p><h2>One tag. Ready to chat.</h2><p className="muted">Copy your widget code from the dashboard and paste it before your site’s closing body tag.</p><a className="button primary" href="/account?mode=signup">Set up your assistant <ArrowUpRight size={17} /></a></div>
        <div className="install-code"><div><Globe2 size={16} /> Your website</div><pre><code>{'<script src="https://your-compass.app/compass-widget.js"\n  data-compass="your-widget-id" defer></script>'}</code></pre></div>
      </section>
      <section className="sample frame" id="trail-guide"><p className="eyebrow"><CornerDownRight size={16} /> FROM THE INTERACTIVE DEMO</p><h2>Trailhead beginner guide</h2><p>Try Meadow Loop for an easy 2 km walk. Bring water, sturdy shoes, a warm layer, and an offline map.</p></section>
    </main>
    <footer className="footer frame"><Brand /><span>Guide every visitor.</span><a href="/dashboard">Dashboard <ArrowUpRight size={15} /></a></footer>
  </>;
}
