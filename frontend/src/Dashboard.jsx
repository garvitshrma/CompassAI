import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight, BookOpen, Braces, Check, ChevronRight, CircleCheck, CircleHelp, Circle, Code2, Compass, Copy,
  FileText, Gauge, Globe2, Layers3, LogOut, MessageSquare, MessageSquareWarning, Palette, PanelTop, Plus,
  RefreshCw, Save, ScanLine, ShieldCheck, ShieldAlert,
} from "lucide-react";
import { Brand } from "./Brand";
import Chat from "./Chat";
import { queryWidget, request } from "./api";

const tabs = [
  { id: "overview", label: "Overview", icon: Gauge, summary: "Your setup progress and what visitors are asking." },
  { id: "knowledge", label: "Knowledge", icon: BookOpen, summary: "Manage the sources your assistant uses to answer questions." },
  { id: "appearance", label: "Appearance", icon: Palette, summary: "Customize what visitors see when they open Compass." },
  { id: "verify", label: "Verify site", icon: ShieldCheck, summary: "Prove you own your website so the widget can go live on it." },
  { id: "installation", label: "Installation", icon: Code2, summary: "Install Compass on your website with a single script tag." },
];
const editable = ["name", "greeting", "accent", "side", "website", "knowledge"];
const fields = (workspace) => Object.fromEntries(editable.map((key) => [key, workspace[key]]));
const methods = [
  { id: "meta", label: "Meta tag", check: "meta" },
  { id: "env", label: "Environment variable", check: "meta" },
  { id: "file", label: "Hosted file", check: "file" },
  { id: "dns", label: "DNS record", check: "dns" },
];
const methodNames = { meta: "meta tag", file: "hosted file", dns: "DNS record" };
const when = (value) => value ? new Date(value).toLocaleString() : "";

function Card({ icon: Icon, title, summary, children, aside }) {
  return <section className="studio-card">
    <div className="card-head"><span className="soft-icon"><Icon size={19} /></span><div><h2>{title}</h2><p>{summary}</p></div>{aside}</div>
    {children}
  </section>;
}

function Snippet({ label, value, id, copied, onCopy }) {
  return <div className="snippet">
    <div className="snippet-head"><span>{label}</span>
      <button type="button" className="icon-button" onClick={() => onCopy(value, id)} aria-label={`Copy ${label}`} title="Copy">
        {copied === id ? <Check size={15} /> : <Copy size={15} />}
      </button>
    </div>
    <pre><code>{value}</code></pre>
  </div>;
}

export default function Dashboard() {
  const [workspace, setWorkspace] = useState(null);
  const [draft, setDraft] = useState(null);
  const [insights, setInsights] = useState(null);
  const [active, setActive] = useState(() => tabs.some(({ id }) => id === location.hash.slice(1)) ? location.hash.slice(1) : "overview");
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState("");
  const [method, setMethod] = useState("meta");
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
        if (item.verification.method) setMethod(item.verification.method);
        loadInsights(controller.signal);
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (error.status === 401) location.replace("/account");
        else setNotice({ text: error.message, error: true });
      });
    return () => controller.abort();
  }, [loadInsights]);

  useEffect(() => {
    const follow = () => {
      const id = location.hash.slice(1);
      if (tabs.some((item) => item.id === id)) setActive(id);
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  const tab = tabs.find(({ id }) => id === active);
  const dirty = Boolean(workspace && editable.some((key) => draft[key] !== workspace[key]));
  const currentIndex = workspace?.website === draft?.website && workspace?.crawled_at;
  const ownerEntries = workspace?.knowledge.split(/\n\s*\n/).filter((entry) => entry.trim()) || [];
  const suggestions = [...new Set(ownerEntries.map((entry) => entry.split("\n")[0].trim())
    .filter((line) => line.endsWith("?")))].slice(0, 3);
  const embed = workspace
    ? `<script src="${location.origin}/compass-widget.js"\n  data-compass="${workspace.id}" defer></script>`
    : "";
  const verification = workspace?.verification;
  const installation = workspace?.installation;
  const week = insights?.week;
  const answerRate = week?.asked ? Math.round((week.answered / week.asked) * 100) : null;
  const steps = workspace ? [
    { done: Boolean(workspace.website), title: "Add your website", text: "Tell Compass which site it guides visitors around.", go: "knowledge" },
    { done: Boolean(workspace.crawled_at), title: "Index your pages", text: "Let Compass read your public pages and learn where answers live.", go: "knowledge" },
    { done: verification.verified, title: "Verify you own the site", text: "Publish your verification token with a meta tag, file or DNS record.", go: "verify" },
    { done: installation.detected, title: "Install the widget", text: "Paste one script tag on your site. Compass detects it automatically.", go: "installation" },
  ] : [];
  const completed = steps.filter(({ done }) => done).length;

  function open(id) {
    setActive(id);
    setCopied("");
    history.replaceState(null, "", `#${id}`);
  }

  function update(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setNotice(null);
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
      if (item) { setWorkspace(item); }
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
      let item = await request("/owner/workspace", draft);
      setWorkspace(item);
      setDraft(fields(item));
      if (index) item = await request("/owner/crawl", {});
      return item;
    }, index ? "Website indexed. Try a question in the preview." : "Changes saved.");
  }

  function verify() {
    const check = methods.find(({ id }) => id === method).check;
    run("verify", () => request("/owner/verify", { method: check }), "Your website is verified. The widget can now answer visitors on it.");
  }

  function rotate() {
    if (!confirm("Create a new verification token? Your site will become unverified until you publish the new token.")) return;
    run("rotate", () => request("/owner/verification/rotate", {}), "New token created. Publish it on your site, then check again.");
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
      setNotice({ text: "Copied to your clipboard." });
    } catch {
      setNotice({ text: "Couldn’t copy automatically. Select the text and copy it.", error: true });
    }
  }

  const info = verification?.instructions;

  return <div className="workspace">
    <aside className="sidebar"><Brand />
      <div className="workspace-name"><span className="soft-icon"><Compass size={19} /></span><div><strong>Compass Studio</strong><small>{verification?.domain || "Your workspace"}</small></div></div>
      <nav aria-label="Workspace">
        <span className="sidebar-caption">MANAGE</span>
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={active === id ? "active" : ""} aria-current={active === id ? "page" : undefined}
          onClick={() => open(id)}><Icon size={18} /><span>{label}</span>
          {id === "verify" && verification && !verification.verified && <i className="nav-dot" aria-label="Needs attention" />}
        </button>)}
      </nav>
      <div className="sidebar-bottom"><a href="/#how"><CircleHelp size={17} /> How Compass works</a>
        {workspace && <div className="profile"><span className="avatar">{workspace.username[0].toUpperCase()}</span><span title={workspace.username}>{workspace.username}</span><button className="icon-button" type="button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>}
      </div>
    </aside>
    <div className="studio">
      <header className="studio-top"><span>Workspace <ChevronRight size={14} /> <strong>{tab.label}</strong></span><a href="/" className="back-link">View homepage <ArrowUpRight size={16} /></a></header>
      <main className="studio-main">
        <div className="studio-title"><div><p className="eyebrow"><Compass size={15} /> COMPASS STUDIO</p><h1>{tab.label}</h1><p>{tab.summary}</p></div>
          {workspace && (active === "knowledge" || active === "appearance") && <button className="button primary" type="submit" form="workspace-form" disabled={!dirty || Boolean(pending)}>
            <Save size={16} /> {pending === "save" ? "Saving…" : dirty ? "Save changes" : "Saved"}
          </button>}
          {workspace && active === "overview" && <button className="button secondary" type="button" onClick={refreshStatus} disabled={Boolean(pending)}>
            <RefreshCw size={16} className={pending === "refresh" ? "spin" : ""} /> Refresh
          </button>}
        </div>
        {notice && <p className={`feedback ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
        {!workspace && !notice && <p className="muted" role="status">Loading your workspace…</p>}
        {workspace && <div className="studio-grid">
          <div>
            {active === "overview" && <>
              <div className="studio-metrics">
                <div><span className="soft-icon"><Globe2 size={18} /></span><span><small>Indexed pages</small><strong>{workspace.pages}</strong></span></div>
                <div><span className="soft-icon"><Layers3 size={18} /></span><span><small>Sections</small><strong>{workspace.sections}</strong></span></div>
                <div><span className="soft-icon"><MessageSquare size={18} /></span><span><small>Questions, 7 days</small><strong>{week ? week.asked : "–"}</strong></span></div>
                <div><span className="soft-icon"><CircleCheck size={18} /></span><span><small>Answered</small><strong>{answerRate === null ? "–" : `${answerRate}%`}</strong></span></div>
              </div>
              <Card icon={Compass} title="Get Compass live" summary={`${completed} of ${steps.length} steps done`}
                aside={<span className="progress" aria-hidden="true"><span style={{ width: `${(completed / steps.length) * 100}%` }} /></span>}>
                <ol className="steps">
                  {steps.map((step, index) => <li key={step.title} className={step.done ? "done" : ""}>
                    <span className="step-mark">{step.done ? <Check size={15} /> : index + 1}</span>
                    <span className="step-text"><strong>{step.title}</strong><small>{step.text}</small></span>
                    {!step.done && <button type="button" className="button small secondary" onClick={() => open(step.go)}>Start <ChevronRight size={14} /></button>}
                  </li>)}
                </ol>
              </Card>
              <Card icon={MessageSquareWarning} title="Questions Compass couldn’t answer" summary="Add an answer once and Compass will use it next time.">
                {insights?.unanswered.length ? <ul className="question-list">
                  {insights.unanswered.map(({ question, count }) => <li key={question}>
                    <span>{question}{count > 1 && <small> · asked {count} times</small>}</span>
                    <button type="button" className="button small secondary" onClick={() => addAnswer(question)}><Plus size={14} /> Add answer</button>
                  </li>)}
                </ul> : <p className="empty">Nothing here yet. Questions your visitors ask that Compass can’t answer will show up here.</p>}
              </Card>
              <Card icon={MessageSquare} title="Recent visitor questions" summary="The latest questions from your live website.">
                {insights?.recent.length ? <ul className="question-list compact">
                  {insights.recent.map(({ question, found, at }, index) => <li key={index}>
                    <span className={found ? "signal" : "idle-dot"} title={found ? "Answered" : "Not answered"} />
                    <span>{question}</span><small>{when(at)}</small>
                  </li>)}
                </ul> : <p className="empty">No visitor questions yet. Preview questions from this dashboard aren’t counted.</p>}
              </Card>
            </>}
            {(active === "knowledge" || active === "appearance") && <form id="workspace-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
              <fieldset disabled={Boolean(pending)}>
                {active === "knowledge" && <>
                  <Card icon={Globe2} title="Website source" summary="Index public pages and let Compass lead visitors to them.">
                    <label htmlFor="website">Website URL</label>
                    <div className="field-row"><input id="website" name="website" type="url" value={draft.website} onChange={update} placeholder="https://yourwebsite.com" maxLength={200} />
                      <button className="button secondary" type="button" disabled={!/^https?:\/\/\S+$/i.test(draft.website.trim())} onClick={() => save(true)}><ScanLine size={16} /> {pending === "index" ? "Indexing…" : currentIndex ? "Re-index" : "Index website"}</button></div>
                    <p className="field-note"><span className={currentIndex ? "signal" : "idle-dot"} />{currentIndex ? `Last indexed ${when(currentIndex)} · ${workspace.pages} pages, ${workspace.sections} sections` : "No index for this URL yet"}</p>
                    {currentIndex && workspace.indexed_pages.length > 0 && <details className="page-list"><summary>Show indexed pages</summary>
                      <ul>{workspace.indexed_pages.map((url) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, "")}</a></li>)}</ul>
                    </details>}
                  </Card>
                  <Card icon={BookOpen} title="Custom knowledge" summary="Give Compass information that may be missing from your site.">
                    <label htmlFor="knowledge">Knowledge text</label>
                    <textarea id="knowledge" ref={knowledgeField} name="knowledge" value={draft.knowledge} onChange={update} rows={10} maxLength={16000} placeholder={"What are your opening hours?\nWe’re open Monday to Friday, 9 am to 6 pm."} />
                    <div className="field-footer"><span>Put each question above its answer. Leave a blank line between entries. {ownerEntries.length} saved {ownerEntries.length === 1 ? "entry" : "entries"}.</span><span>{draft.knowledge.length.toLocaleString()} / 16,000</span></div>
                  </Card>
                </>}
                {active === "appearance" && <Card icon={Palette} title="Widget appearance" summary="Preview your edits here and save to apply them to your website.">
                  <label>Widget name<input name="name" value={draft.name} onChange={update} maxLength={60} required /></label>
                  <label>Welcome message<textarea name="greeting" value={draft.greeting} onChange={update} rows={3} maxLength={240} required /></label>
                  <label>Accent color<span className="color-field"><input name="accent" value={draft.accent} onChange={update} placeholder="Use website colors" pattern="#[0-9a-fA-F]{6}" maxLength={7} />
                    <input type="color" aria-label="Pick accent color" value={/^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : "#d5f582"} onChange={(event) => update({ target: { name: "accent", value: event.target.value } })} /></span></label>
                  <label>Widget position<select name="side" value={draft.side} onChange={update}><option value="right">Bottom right</option><option value="left">Bottom left</option></select></label>
                </Card>}
              </fieldset>
            </form>}
            {active === "verify" && (!verification.domain
              ? <Card icon={ShieldAlert} title="Add your website first" summary="Compass verifies the domain of the website URL you save.">
                <button type="button" className="button primary" onClick={() => open("knowledge")}>Add website <ChevronRight size={16} /></button>
              </Card>
              : <>
                <Card icon={verification.verified ? ShieldCheck : ShieldAlert} title={verification.domain}
                  summary={verification.verified
                    ? `Verified with a ${methodNames[verification.method]} on ${when(verification.verified_at)}. Subdomains are included.`
                    : "Not verified yet. Until it is, the widget only answers in this dashboard and on localhost."}
                  aside={<span className={`badge ${verification.verified ? "ok" : ""}`}>{verification.verified ? "Verified" : "Unverified"}</span>} />
                <Card icon={ShieldCheck} title="Choose how to verify" summary="Use whichever is easiest for you. You only need one.">
                  <div className="segmented" role="tablist" aria-label="Verification method">
                    {methods.map(({ id, label }) => <button key={id} type="button" role="tab" aria-selected={method === id} className={method === id ? "active" : ""} onClick={() => { setMethod(id); setCopied(""); }}>{label}</button>)}
                  </div>
                  {method === "meta" && <>
                    <p className="step-help">Paste this tag inside the <code>&lt;head&gt;</code> of your homepage and publish the site.</p>
                    <Snippet label="HTML" value={info.meta} id="meta" copied={copied} onCopy={copy} />
                  </>}
                  {method === "env" && <>
                    <p className="step-help">Keep the token in your site’s <code>.env</code> and let your framework print it into a meta tag. Compass can’t read your server’s environment, so the value has to end up in the page.</p>
                    <Snippet label=".env" value={info.env} id="env" copied={copied} onCopy={copy} />
                    <Snippet label="Next.js · app/layout.js" id="next" copied={copied} onCopy={copy}
                      value={`export const metadata = {\n  other: { "compass-site-verification": process.env.COMPASS_SITE_VERIFICATION },\n};`} />
                    <Snippet label="Vite · index.html (name the variable VITE_COMPASS_SITE_VERIFICATION)" id="vite" copied={copied} onCopy={copy}
                      value={`<meta name="compass-site-verification" content="%VITE_COMPASS_SITE_VERIFICATION%" />`} />
                  </>}
                  {method === "file" && <>
                    <p className="step-help">Create this file on your site. Its only content should be your token.</p>
                    <Snippet label="File address" value={info.file_url} id="file_url" copied={copied} onCopy={copy} />
                    <Snippet label="File content" value={info.file_body} id="file_body" copied={copied} onCopy={copy} />
                  </>}
                  {method === "dns" && <>
                    <p className="step-help">Add a TXT record at your domain provider. It can take up to an hour to show up.</p>
                    <div className="dns-grid"><span>Type</span><code>TXT</code><span>Name / host</span><code>@ ({info.dns_host})</code></div>
                    <Snippet label="Value" value={info.dns_value} id="dns_value" copied={copied} onCopy={copy} />
                  </>}
                  <div className="verify-actions">
                    <button type="button" className="button primary" onClick={verify} disabled={Boolean(pending)}>
                      <ShieldCheck size={16} /> {pending === "verify" ? "Checking…" : verification.verified ? "Check again" : "Verify now"}
                    </button>
                    <button type="button" className="text-button" onClick={rotate} disabled={Boolean(pending)}>Create a new token</button>
                  </div>
                </Card>
              </>)}
            {active === "installation" && <>
              <Card icon={Braces} title="Embed code" summary="Paste this before the closing body tag on each page where Compass should appear.">
                <textarea id="embed-code" aria-label="Script tag" className="embed-code" value={embed} readOnly rows={3} />
                <button className="button primary" type="button" onClick={() => copy(embed, "embed")}>{copied === "embed" ? <Check size={17} /> : <Copy size={17} />}{copied === "embed" ? "Copied" : "Copy script"}</button>
              </Card>
              <Card icon={installation.detected ? CircleCheck : Circle} title={installation.detected ? "Widget detected" : "Waiting for your widget"}
                summary={installation.detected
                  ? `Last seen on ${installation.origin} at ${when(installation.seen_at)}.`
                  : verification.verified
                    ? "Open your website after adding the script. This updates on the next visit."
                    : "Verify your site first. The widget only answers on a verified domain."}
                aside={!verification.verified && <button type="button" className="button small secondary" onClick={() => open("verify")}>Verify site</button>} />
            </>}
          </div>
          <aside className="preview">
            <div className="preview-head"><span className="soft-icon"><MessageSquare size={18} /></span><div><h2>Widget preview</h2><p>Ask a question using saved knowledge.</p></div></div>
            <div className={`preview-stage ${draft.side}`}><span className="preview-site"><PanelTop size={14} /> WEBSITE PREVIEW</span>
              <Chat name={draft.name || "Compass"} greeting={draft.greeting || "What can I help you find?"}
                accent={/^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : undefined}
                ask={(question, history) => queryWidget(workspace.id, question, history)} suggestions={suggestions} />
            </div>
            {dirty && <p className="field-note"><FileText size={13} /> The preview answers from saved knowledge. Save to include your edits.</p>}
          </aside>
        </div>}
      </main>
    </div>
  </div>;
}
