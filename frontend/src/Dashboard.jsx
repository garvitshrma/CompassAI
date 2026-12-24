import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Copy, LogOut, Plus, RefreshCw } from "lucide-react";
import { Brand } from "./Brand";
import { queryWidget, request } from "./api";

const tabs = [
  { id: "overview", label: "Overview", summary: "How Compass is doing on your site." },
  { id: "knowledge", label: "Knowledge", summary: "What Compass knows and answers from." },
  { id: "appearance", label: "Appearance", summary: "How the widget looks and behaves." },
  { id: "team", label: "Ask the team", summary: "Questions Compass can’t answer go to your Discord. Your reply goes back to the visitor." },
  { id: "verify", label: "Verify site", summary: "Prove you own the site so the widget can go live." },
  { id: "installation", label: "Install", summary: "Add Compass to your site with one script tag." },
];
const STYLE_DEFAULTS = {
  theme: "auto", launcher: "sonar", label: "Ask us", radius: "rounded", placeholder: "Ask a question",
  suggestions: [], offset: 22, auto_open: 0, hide_mobile: false, link_label: "", link_url: "", home_title: "How can we help?",
};
const editable = ["name", "greeting", "accent", "side", "website", "knowledge", "style"];
const fields = (workspace) => ({
  ...Object.fromEntries(editable.map((key) => [key, workspace[key]])),
  style: { ...STYLE_DEFAULTS, ...workspace.style },
});
const methods = [
  { id: "meta", label: "Meta tag" },
  { id: "file", label: "Hosted file" },
  { id: "dns", label: "DNS record" },
];
const methodNames = { meta: "meta tag", file: "hosted file", dns: "DNS record" };
const when = (value) => value
  ? new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
  : "";
const validAccent = (value) => /^#[0-9a-f]{6}$/i.test(value || "");

function Section({ title, hint, children, aside }) {
  return <section className="panel-section">
    {(title || aside) && <div className="section-head"><div>{title && <h2>{title}</h2>}{hint && <p>{hint}</p>}</div>{aside}</div>}
    {children}
  </section>;
}

function Field({ label, hint, children }) {
  return <div className="field"><span className="field-label">{label}</span>{children}{hint && <small className="field-hint">{hint}</small>}</div>;
}

function Choice({ value, options, onChange, label }) {
  return <div className="choice" role="radiogroup" aria-label={label}>
    {options.map(([id, text]) => <button key={id} type="button" role="radio" aria-checked={value === id}
      className={value === id ? "on" : ""} onClick={() => onChange(id)}>{text}</button>)}
  </div>;
}

function Snippet({ label, value, id, copied, onCopy }) {
  return <div className="snippet">
    <div className="snippet-head"><span>{label}</span>
      <button type="button" className="icon-button" onClick={() => onCopy(value, id)} aria-label={`Copy ${label}`} title="Copy">
        {copied === id ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
    <pre><code>{value}</code></pre>
  </div>;
}

export default function Dashboard() {
  const [workspace, setWorkspace] = useState(null);
  const [draft, setDraft] = useState(null);
  const [insights, setInsights] = useState(null);
  const [team, setTeam] = useState(null);
  const [active, setActive] = useState(() => tabs.some(({ id }) => id === location.hash.slice(1)) ? location.hash.slice(1) : "overview");
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState("");
  const [method, setMethod] = useState("meta");
  const [widgetReady, setWidgetReady] = useState(() => Boolean(window.CompassWidget));
  const [widgetFailed, setWidgetFailed] = useState(false);
  const previewBox = useRef(null);
  const widget = useRef(null);
  const previewState = useRef({ open: true, view: "home" });
  const knowledgeField = useRef(null);

  const loadInsights = useCallback((signal) => request("/owner/insights", undefined, { signal })
    .then(setInsights).catch(() => {}), []);

  useEffect(() => {
    const controller = new AbortController();
    request("/owner/session", undefined, { signal: controller.signal })
      .then(({ authenticated }) => {
        if (!authenticated) { location.replace("/account"); return null; }
        return request("/owner/workspace", undefined, { signal: controller.signal });
      })
      .then((item) => {
        if (!item) return;
        setWorkspace(item);
        setDraft(fields(item));
        if (methods.some(({ id }) => id === item.verification.method)) setMethod(item.verification.method);
        loadInsights(controller.signal);
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (error.status === 401) location.replace("/account");
        else setNotice({ text: error.message, error: true });
      });
    return () => controller.abort();
  }, [loadInsights]);

  const loadTeam = useCallback(() => request("/owner/discord").then(setTeam).catch(() => {}), []);
  useEffect(() => { if (active === "team") loadTeam(); }, [active, loadTeam]);

  // Replies sent from Discord are added to Knowledge on the server. Reload when
  // you come back to this tab, so saving here never overwrites them.
  const dirtyRef = useRef(false);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible" || dirtyRef.current) return;
      request("/owner/workspace").then((item) => { setWorkspace(item); setDraft(fields(item)); }).catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  useEffect(() => {
    const follow = () => {
      const id = location.hash.slice(1);
      if (tabs.some((item) => item.id === id)) setActive(id);
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  useEffect(() => {
    if (!notice || notice.error) return undefined;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const tab = tabs.find(({ id }) => id === active);
  const saved = workspace && fields(workspace);
  const dirty = Boolean(saved && JSON.stringify(saved) !== JSON.stringify(draft));
  dirtyRef.current = dirty;
  const currentIndex = workspace?.website === draft?.website && workspace?.crawled_at;
  const ownerEntries = workspace?.knowledge.split(/\n\s*\n/).filter((entry) => entry.trim()) || [];
  const style = draft?.style || STYLE_DEFAULTS;
  const customSuggestions = style.suggestions.map((item) => item.trim()).filter(Boolean);
  const suggestions = customSuggestions.length ? customSuggestions
    : [...new Set(ownerEntries.map((entry) => entry.split("\n")[0].trim()).filter((line) => line.endsWith("?")))].slice(0, 3);
  const lastSuggestion = style.suggestions[style.suggestions.length - 1];
  const suggestionRows = Math.min(4, style.suggestions.length + (lastSuggestion === undefined || lastSuggestion.trim() ? 1 : 0));
  const embed = workspace
    ? `<script src="${location.origin}/compass-widget.js"\n  data-compass="${workspace.id}" defer></script>`
    : "";
  const verification = workspace?.verification;
  const installation = workspace?.installation;
  const week = insights?.week;
  const answerRate = week?.asked ? Math.round((week.answered / week.asked) * 100) : null;
  const steps = workspace ? [
    { done: Boolean(workspace.website), title: "Add your website", go: "knowledge" },
    { done: Boolean(workspace.crawled_at), title: "Index your pages", go: "knowledge" },
    { done: verification.verified, title: "Verify you own the site", go: "verify" },
    { done: installation.detected, title: "Install the widget", go: "installation" },
  ] : [];
  const completed = steps.filter(({ done }) => done).length;
  const showPreview = active === "appearance" || active === "knowledge";
  const editing = active === "appearance" || active === "knowledge";

  const previewConfig = useMemo(() => draft && ({
    name: draft.name || "Compass", greeting: draft.greeting || "What can I help you find?",
    accent: validAccent(draft.accent) ? draft.accent : "", side: draft.side,
    ...style, suggestions, placeholder: style.placeholder || "Ask a question",
  }), [draft, style, suggestions]);
  const previewKey = previewConfig ? JSON.stringify(previewConfig) : "";

  // Load the real widget script once. The preview mounts it into the stage
  // below, so what you see here is exactly what visitors get.
  useEffect(() => {
    if (window.CompassWidget) return;
    const tag = document.createElement("script");
    tag.src = "/compass-widget.js";
    tag.dataset.manual = "";
    tag.onload = () => setWidgetReady(Boolean(window.CompassWidget));
    tag.onerror = () => setWidgetFailed(true);
    document.head.appendChild(tag);
  }, []);

  useEffect(() => {
    if (!widgetReady || !showPreview || !workspace || !previewBox.current) return undefined;
    let alive = true;
    const timer = setTimeout(async () => {
      const instance = await window.CompassWidget.mount(previewBox.current, {
        id: workspace.id, api: location.origin, config: JSON.parse(previewKey), preview: true,
        startOpen: previewState.current.open, startView: previewState.current.view,
        onState: (state) => { previewState.current = state; },
      });
      if (!alive) { instance?.destroy(); return; }
      widget.current?.destroy();
      widget.current = instance;
    }, 180);
    return () => { alive = false; clearTimeout(timer); };
  }, [widgetReady, showPreview, workspace, previewKey]);

  useEffect(() => {
    if (!showPreview) { widget.current?.destroy(); widget.current = null; }
  }, [showPreview]);
  useEffect(() => () => widget.current?.destroy(), []);

  function open(id) {
    setActive(id);
    setCopied("");
    history.replaceState(null, "", `#${id}`);
  }

  function set(name, value) {
    setDraft((current) => ({ ...current, [name]: value }));
    setNotice(null);
  }
  const update = (event) => set(event.target.name, event.target.value);
  const setStyle = (name, value) => set("style", { ...draft.style, [name]: value });

  function setSuggestion(index, value) {
    const list = [...style.suggestions];
    list[index] = value;
    // Drop emptied rows so the list closes up as you clear it.
    setStyle("suggestions", list.filter((item, i) => item.trim() || i === index));
  }

  function report(error) {
    if (error.status === 401) location.replace("/account");
    else setNotice({ text: error.message, error: true });
  }

  async function run(name, action, success) {
    if (pending) return;
    setPending(name);
    setNotice(null);
    try {
      const item = await action();
      if (item) setWorkspace(item);
      if (success) setNotice({ text: success });
    } catch (error) {
      report(error);
    } finally {
      setPending("");
    }
  }

  function save(index = false) {
    if (!draft) return;
    run(index ? "index" : "save", async () => {
      const payload = { ...draft, style: { ...draft.style, suggestions: customSuggestions } };
      let item = await request("/owner/workspace", payload);
      setWorkspace(item);
      setDraft(fields(item));
      if (index) item = await request("/owner/crawl", {});
      return item;
    }, index ? "Website indexed." : "Saved.");
  }

  function verify() {
    run("verify", () => request("/owner/verify", { method }), "Verified. The widget can now answer on your site.");
  }

  function rotate() {
    if (!confirm("Create a new verification token? Your site will be unverified until you publish the new one.")) return;
    run("rotate", () => request("/owner/verification/rotate", {}), "New token created.");
  }

  function teamTest() {
    run("team-test", async () => {
      const { sent } = await request("/owner/discord", { action: "test" });
      await loadTeam();
      setNotice({ text: sent ? `Test sent, plus ${sent} waiting question${sent === 1 ? "" : "s"}. Check Discord.` : "Test message sent. Check Discord." });
    });
  }

  function teamAction(action) {
    if (action === "unlink" && !confirm("Stop sending unanswered questions to Discord?")) return;
    run("team", async () => { setTeam(await request("/owner/discord", { action })); },
      action === "unlink" ? "Discord unlinked." : "New code created.");
  }

  function refreshStatus() {
    run("refresh", async () => {
      const item = await request("/owner/workspace");
      await loadInsights();
      return item;
    });
  }

  function addAnswer(raw) {
    const question = raw.trim().replace(/[.!]*$/, "").replace(/\?*$/, "?");
    setDraft((current) => ({
      ...current,
      knowledge: `${current.knowledge.trimEnd()}${current.knowledge.trim() ? "\n\n" : ""}${question.trim()}\n`,
    }));
    open("knowledge");
    setNotice({ text: "Question added. Type the answer under it, then save." });
    requestAnimationFrame(() => {
      const field = knowledgeField.current;
      if (field) { field.focus(); field.setSelectionRange(field.value.length, field.value.length); }
    });
  }

  async function signOut() {
    try {
      await request("/owner/session", { action: "logout" });
      location.assign("/account");
    } catch (error) {
      report(error);
    }
  }

  async function copy(text, id) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      setNotice({ text: "Couldn’t copy automatically. Select the text and copy it.", error: true });
    }
  }

  const info = verification?.instructions;

  return <div className="workspace">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Workspace">
        {tabs.map(({ id, label }) => <button key={id} type="button" className={active === id ? "active" : ""}
          aria-current={active === id ? "page" : undefined} onClick={() => open(id)}>
          <span>{label}</span>
          {id === "verify" && verification && !verification.verified && <i className="nav-dot" aria-label="Needs attention" />}
        </button>)}
      </nav>
      {workspace && <div className="profile">
        <span className="profile-name" title={workspace.username}>{workspace.username}</span>
        <button className="icon-button" type="button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
      </div>}
    </aside>

    <main className={`studio ${showPreview ? "" : "narrow"}`}>
      <header className="studio-head">
        <div><h1>{tab.label}.</h1><p>{tab.summary}</p></div>
        {workspace && editing && <button className="button primary" type="submit" form="workspace-form" disabled={!dirty || Boolean(pending)}>
          {pending === "save" ? "Saving…" : dirty ? "Save changes" : "Saved"}
        </button>}
        {workspace && active === "overview" && <button className="icon-button" type="button" onClick={refreshStatus}
          disabled={Boolean(pending)} title="Refresh" aria-label="Refresh"><RefreshCw size={16} className={pending === "refresh" ? "spin" : ""} /></button>}
      </header>

      {notice && <p className={`feedback ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      {!workspace && !notice && <p className="muted" role="status">Loading…</p>}

      {workspace && <div className={showPreview ? "studio-grid" : ""}>
        <div className="studio-content">
          {active === "overview" && <>
            <div className="stats">
              <div><strong>{workspace.pages}</strong><span>Pages indexed</span></div>
              <div><strong>{week ? week.asked : "–"}</strong><span>Questions this week</span></div>
              <div><strong>{answerRate === null ? "–" : `${answerRate}%`}</strong><span>Answered</span></div>
            </div>

            {completed < steps.length && <Section title="Finish setup" hint={`${completed} of ${steps.length} done`}>
              <ol className="checklist">
                {steps.map((step) => <li key={step.title} className={step.done ? "done" : ""}>
                  <span className="tick">{step.done && <Check size={12} strokeWidth={3} />}</span>
                  <span>{step.title}</span>
                  {!step.done && <button type="button" className="link-button" onClick={() => open(step.go)}>Start <ChevronRight size={14} /></button>}
                </li>)}
              </ol>
            </Section>}

            <Section title="Unanswered questions" hint="Answer once, and Compass will use it next time.">
              {insights?.unanswered.length ? <ul className="rows">
                {insights.unanswered.map(({ question, count }) => <li key={question}>
                  <span className="grow">{question}{count > 1 && <small> ×{count}</small>}</span>
                  <button type="button" className="link-button" onClick={() => addAnswer(question)}><Plus size={14} /> Answer</button>
                </li>)}
              </ul> : <p className="empty">Nothing yet.</p>}
            </Section>

            <Section title="Recent questions">
              {insights?.recent.length ? <ul className="rows">
                {insights.recent.map(({ question, found, at }, index) => <li key={index}>
                  <span className={`dot ${found ? "ok" : ""}`} title={found ? "Answered" : "Not answered"} />
                  <span className="grow">{question}</span><small>{when(at)}</small>
                </li>)}
              </ul> : <p className="empty">No visitor questions yet. Questions from this dashboard aren’t counted.</p>}
            </Section>
          </>}

          {editing && <form id="workspace-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
            <fieldset disabled={Boolean(pending)}>
              {active === "knowledge" && <>
                <Section title="Website">
                  <div className="field-row">
                    <input id="website" name="website" type="url" value={draft.website} onChange={update} placeholder="https://yourwebsite.com" maxLength={200} aria-label="Website URL" />
                    <button className="button secondary" type="button" disabled={!/^https?:\/\/\S+$/i.test(draft.website.trim())} onClick={() => save(true)}>
                      {pending === "index" ? "Indexing…" : currentIndex ? "Re-index" : "Index"}
                    </button>
                  </div>
                  <p className="field-hint">{currentIndex ? `${workspace.pages} pages · ${workspace.sections} sections · indexed ${when(currentIndex)}` : "Not indexed yet."}</p>
                  {currentIndex && workspace.indexed_pages.length > 0 && <details className="disclosure"><summary>Indexed pages</summary>
                    <ul>{workspace.indexed_pages.map((url) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, "")}</a></li>)}</ul>
                  </details>}
                </Section>
                <Section title="Custom answers" hint="A question on one line, its answer below, and a blank line between entries.">
                  <textarea id="knowledge" ref={knowledgeField} name="knowledge" value={draft.knowledge} onChange={update} rows={12} maxLength={16000}
                    aria-label="Custom answers" placeholder={"What are your opening hours?\nMonday to Friday, 9 am to 6 pm."} />
                  <p className="field-hint split"><span>{ownerEntries.length} {ownerEntries.length === 1 ? "entry" : "entries"}</span><span>{draft.knowledge.length.toLocaleString()} / 16,000</span></p>
                </Section>
              </>}

              {active === "appearance" && <>
                <Section title="Content">
                  <div className="grid-2">
                    <Field label="Name"><input name="name" value={draft.name} onChange={update} maxLength={60} required /></Field>
                    <Field label="Home screen title"><input value={style.home_title} onChange={(e) => setStyle("home_title", e.target.value)} maxLength={60} placeholder="How can we help?" /></Field>
                  </div>
                  <div className="grid-2">
                    <Field label="Input placeholder"><input value={style.placeholder} onChange={(e) => setStyle("placeholder", e.target.value)} maxLength={60} /></Field>
                    <span />
                  </div>
                  <Field label="Welcome message"><textarea name="greeting" value={draft.greeting} onChange={update} rows={2} maxLength={240} required /></Field>
                  <Field label="Button under the welcome message" hint="Optional. Opens in a new tab, e.g. your GitHub repo or a sign-up page.">
                    <div className="grid-2 tight">
                      <input value={style.link_label} onChange={(e) => setStyle("link_label", e.target.value)} maxLength={40} placeholder="Star Compass on GitHub" aria-label="Button label" />
                      <input type="url" value={style.link_url} onChange={(e) => setStyle("link_url", e.target.value)} maxLength={300} placeholder="https://github.com/…" aria-label="Button link" />
                    </div>
                  </Field>
                  <Field label="Starter questions" hint="Up to four. If empty, Compass uses questions from your custom answers.">
                    <div className="stack">
                      {[...Array(suggestionRows).keys()].map((index) => <input key={index} value={style.suggestions[index] || ""} maxLength={80}
                        onChange={(e) => setSuggestion(index, e.target.value)} placeholder={index === 0 ? "Where can I find pricing?" : "Add another"}
                        aria-label={`Starter question ${index + 1}`} />)}
                    </div>
                  </Field>
                </Section>

                <Section title="Style">
                  <Field label="Theme" hint={style.theme === "auto" ? "Uses your site’s colours and font. The preview here shows a neutral look." : null}>
                    <Choice label="Theme" value={style.theme} onChange={(v) => setStyle("theme", v)} options={[["auto", "Match site"], ["light", "Light"], ["dark", "Dark"]]} />
                  </Field>
                  <div className="grid-2">
                    <Field label="Accent colour">
                      <span className="color-field">
                        <input type="color" aria-label="Pick accent colour" value={validAccent(draft.accent) ? draft.accent : "#d5f582"} onChange={(e) => set("accent", e.target.value)} />
                        <input name="accent" value={draft.accent} onChange={update} placeholder="From your site" pattern="#[0-9a-fA-F]{6}" maxLength={7} />
                      </span>
                    </Field>
                    <Field label="Corners">
                      <Choice label="Corners" value={style.radius} onChange={(v) => setStyle("radius", v)} options={[["sharp", "Sharp"], ["rounded", "Rounded"], ["round", "Round"]]} />
                    </Field>
                  </div>
                </Section>

                <Section title="Launcher">
                  <Field label="Button">
                    <Choice label="Launcher button" value={style.launcher} onChange={(v) => setStyle("launcher", v)} options={[["sonar", "Sonar"], ["chat", "Chat icon"], ["label", "Text"]]} />
                  </Field>
                  {style.launcher === "label" && <Field label="Button text"><input value={style.label} onChange={(e) => setStyle("label", e.target.value)} maxLength={30} required /></Field>}
                  <div className="grid-2">
                    <Field label="Position">
                      <Choice label="Position" value={draft.side} onChange={(v) => set("side", v)} options={[["left", "Bottom left"], ["right", "Bottom right"]]} />
                    </Field>
                    <Field label={`Distance from edge · ${style.offset}px`}>
                      <input type="range" min={8} max={64} step={2} value={style.offset} onChange={(e) => setStyle("offset", Number(e.target.value))} aria-label="Distance from edge" />
                    </Field>
                  </div>
                </Section>

                <Section title="Behaviour">
                  <div className="grid-2">
                    <Field label="Open automatically">
                      <select value={style.auto_open} onChange={(e) => setStyle("auto_open", Number(e.target.value))}>
                        <option value={0}>Never</option>
                        {[3, 5, 10, 20, 30].map((s) => <option key={s} value={s}>After {s} seconds</option>)}
                      </select>
                    </Field>
                    <Field label="Mobile">
                      <label className="toggle"><input type="checkbox" checked={style.hide_mobile} onChange={(e) => setStyle("hide_mobile", e.target.checked)} /><span>Hide on small screens</span></label>
                    </Field>
                  </div>
                </Section>
              </>}
            </fieldset>
          </form>}

          {active === "team" && (!team ? <p className="muted" role="status">Loading…</p>
            : !team.configured ? <Section title="Discord isn’t set up on this server"
              hint="Add DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN to the backend’s environment, then run manage.py discord_setup. See DEPLOY.md." />
            : team.linked ? <>
              <Section title={team.channel ? `#${team.channel}` : "Discord channel"}
                hint="When Compass can’t answer, the question appears there. Press Answer, and everyone who asked gets your reply in the widget. Compass also adds it to Knowledge, so it can answer by itself next time."
                aside={<span className="badge ok">Connected</span>} />
              <div className="stats">
                <div><strong>{team.open}</strong><span>Waiting for the team</span></div>
                <div><strong>{team.answered}</strong><span>Answered from Discord</span></div>
              </div>
              <div className="actions">
                <button type="button" className="button primary" onClick={teamTest} disabled={Boolean(pending)}>
                  {pending === "team-test" ? "Sending…" : "Send test message"}</button>
                <button type="button" className="button secondary" onClick={loadTeam} disabled={Boolean(pending)}>Refresh</button>
                <button type="button" className="link-button muted" onClick={() => teamAction("unlink")} disabled={Boolean(pending)}>Unlink Discord</button>
              </div>
            </>
            : <Section title="Connect Discord" hint="Two steps. Only people who can see the channel can answer.">
              <ol className="steps">
                <li><b>Add the Compass bot to your server.</b>
                  <div className="actions"><a className="button secondary" href={team.invite_url} target="_blank" rel="noreferrer">Add to Discord</a></div></li>
                <li><b>In the channel where your team should see questions, run:</b>
                  <Snippet label="Discord" value={`/compass-link code:${team.code}`} id="link" copied={copied} onCopy={copy} /></li>
              </ol>
              <div className="actions">
                <button type="button" className="button primary" onClick={loadTeam} disabled={Boolean(pending)}>I’ve done it</button>
                <button type="button" className="link-button muted" onClick={() => teamAction("rotate")} disabled={Boolean(pending)}>New code</button>
              </div>
            </Section>)}

          {active === "verify" && (!verification.domain
            ? <Section title="Add your website first" hint="Compass verifies the domain of the website you save.">
              <button type="button" className="button secondary" onClick={() => open("knowledge")}>Add website</button>
            </Section>
            : <>
              <Section title={verification.domain}
                hint={verification.verified
                  ? `Verified with a ${methodNames[verification.method] || "check"} on ${when(verification.verified_at)}. Subdomains are included.`
                  : "Until it’s verified, the widget only answers here and on localhost."}
                aside={<span className={`badge ${verification.verified ? "ok" : ""}`}>{verification.verified ? "Verified" : "Not verified"}</span>} />
              <Section title="Choose a method">
                <Choice label="Verification method" value={method} onChange={(v) => { setMethod(v); setCopied(""); }} options={methods.map(({ id, label }) => [id, label])} />
                <div className="method">
                  {method === "meta" && <>
                    <p className="field-hint">Add this inside the <code>&lt;head&gt;</code> of your homepage, then publish.</p>
                    <Snippet label="HTML" value={info.meta} id="meta" copied={copied} onCopy={copy} />
                    <details className="disclosure"><summary>Using an environment variable?</summary>
                      <p className="field-hint">The token still has to end up in the page as a meta tag.</p>
                      <Snippet label=".env" value={info.env} id="env" copied={copied} onCopy={copy} />
                      <Snippet label="Next.js · app/layout.js" id="next" copied={copied} onCopy={copy}
                        value={`export const metadata = {\n  other: { "compass-site-verification": process.env.COMPASS_SITE_VERIFICATION },\n};`} />
                      <Snippet label="Vite · index.html (VITE_COMPASS_SITE_VERIFICATION)" id="vite" copied={copied} onCopy={copy}
                        value={`<meta name="compass-site-verification" content="%VITE_COMPASS_SITE_VERIFICATION%" />`} />
                    </details>
                  </>}
                  {method === "file" && <>
                    <p className="field-hint">Create this file. Its only content is your token.</p>
                    <Snippet label="Address" value={info.file_url} id="file_url" copied={copied} onCopy={copy} />
                    <Snippet label="Content" value={info.file_body} id="file_body" copied={copied} onCopy={copy} />
                  </>}
                  {method === "dns" && <>
                    <p className="field-hint">Add a TXT record at <code>@</code> ({info.dns_host}). It can take up to an hour to appear.</p>
                    <Snippet label="TXT value" value={info.dns_value} id="dns_value" copied={copied} onCopy={copy} />
                  </>}
                </div>
                <div className="actions">
                  <button type="button" className="button primary" onClick={verify} disabled={Boolean(pending)}>
                    {pending === "verify" ? "Checking…" : verification.verified ? "Check again" : "Verify"}
                  </button>
                  <button type="button" className="link-button muted" onClick={rotate} disabled={Boolean(pending)}>New token</button>
                </div>
              </Section>
            </>)}

          {active === "installation" && <>
            <Section title="Script tag" hint="Paste before the closing </body> tag on every page.">
              <Snippet label="HTML" value={embed} id="embed" copied={copied} onCopy={copy} />
            </Section>
            <Section title={installation.detected ? "Installed" : "Not detected yet"}
              hint={installation.detected
                ? `Last seen on ${installation.origin}, ${when(installation.seen_at)}.`
                : verification.verified
                  ? "Open your site after adding the script. This updates on the next visit."
                  : "Verify your site first. The widget only answers on a verified domain."}
              aside={!verification.verified
                ? <button type="button" className="link-button" onClick={() => open("verify")}>Verify <ChevronRight size={14} /></button>
                : <span className={`dot ${installation.detected ? "ok" : ""}`} />} />
          </>}
        </div>

        {showPreview && <aside className="preview" aria-label="Widget preview">
          <div className="preview-label"><span>Preview</span>{dirty && <small>Answers use saved knowledge</small>}</div>
          <div className="preview-stage" ref={previewBox}>
            {widgetFailed && <p className="preview-error">Couldn’t load the widget preview. Check that the backend is running.</p>}
          </div>
        </aside>}
      </div>}
    </main>
  </div>;
}
