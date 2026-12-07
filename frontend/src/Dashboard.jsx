import { useEffect, useState } from "react";
import {
  ArrowUpRight, BookOpen, Braces, Check, ChevronRight, CircleHelp, Code2, Compass, Copy,
  FileText, Globe2, Layers3, LogOut, MessageSquare, Palette, PanelTop, Save, ScanLine,
} from "lucide-react";
import { Brand } from "./Brand";
import Chat from "./Chat";
import { queryWidget, request } from "./api";

const tabs = [
  { id: "knowledge", label: "Knowledge", icon: BookOpen, summary: "Manage the sources your assistant uses to answer questions." },
  { id: "appearance", label: "Appearance", icon: Palette, summary: "Customize what visitors see when they open Compass." },
  { id: "installation", label: "Installation", icon: Code2, summary: "Install Compass on your website with a single script tag." },
];
const editable = ["name", "greeting", "accent", "side", "website", "knowledge"];
const fields = (workspace) => Object.fromEntries(editable.map((key) => [key, workspace[key]]));

function Card({ icon: Icon, title, summary, children }) {
  return <section className="studio-card">
    <div className="card-head"><span className="soft-icon"><Icon size={19} /></span><div><h2>{title}</h2><p>{summary}</p></div></div>
    {children}
  </section>;
}

export default function Dashboard() {
  const [workspace, setWorkspace] = useState(null);
  const [draft, setDraft] = useState(null);
  const [active, setActive] = useState("knowledge");
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    request("/owner/session", undefined, { signal: controller.signal })
      .then(({ authenticated }) => {
        if (!authenticated) { location.replace("/account"); return null; }
        return request("/owner/workspace", undefined, { signal: controller.signal });
      })
      .then((item) => { if (item) { setWorkspace(item); setDraft(fields(item)); } })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (error.status === 401) location.replace("/account");
        else setNotice({ text: error.message, error: true });
      });
    return () => controller.abort();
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

  function update(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setNotice(null);
  }

  function report(error) {
    if (error.status === 401) location.replace("/account");
    else setNotice({ text: error.message, error: true });
  }

  async function save(index = false) {
    if (pending || !draft) return;
    setPending(index ? "index" : "save");
    setNotice(null);
    try {
      let item = await request("/owner/workspace", draft);
      setWorkspace(item);
      setDraft(fields(item));
      if (index) {
        item = await request("/owner/crawl", {});
        setWorkspace(item);
      }
      setNotice({ text: index ? "Website indexed. Try a question in the preview." : "Changes saved." });
    } catch (error) {
      report(error);
    } finally {
      setPending("");
    }
  }

  async function signOut() {
    try {
      await request("/owner/session", { action: "logout" });
      location.assign("/account");
    } catch (error) {
      report(error);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(embed);
      setCopied(true);
      setNotice({ text: "Embed code copied." });
    } catch {
      document.getElementById("embed-code").select();
      setNotice({ text: "Code selected. Use your device’s copy shortcut." });
    }
  }

  return <div className="workspace">
    <aside className="sidebar"><Brand />
      <div className="workspace-name"><span className="soft-icon"><Compass size={19} /></span><div><strong>Compass Studio</strong><small>Your workspace</small></div></div>
      <nav aria-label="Workspace">
        <span className="sidebar-caption">MANAGE</span>
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={active === id ? "active" : ""} aria-current={active === id ? "page" : undefined}
          onClick={() => { setActive(id); setCopied(false); }}><Icon size={18} />{label}</button>)}
      </nav>
      <div className="sidebar-bottom"><a href="/#how"><CircleHelp size={17} /> How Compass works</a>
        {workspace && <div className="profile"><span className="avatar">{workspace.username[0].toUpperCase()}</span><span title={workspace.username}>{workspace.username}</span><button className="icon-button" type="button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>}
      </div>
    </aside>
    <div className="studio">
      <header className="studio-top"><span>Workspace <ChevronRight size={14} /> <strong>{tab.label}</strong></span><a href="/" className="back-link">View homepage <ArrowUpRight size={16} /></a></header>
      <main className="studio-main">
        <div className="studio-title"><div><p className="eyebrow"><Compass size={15} /> COMPASS STUDIO</p><h1>{tab.label}</h1><p>{tab.summary}</p></div>
          {workspace && active !== "installation" && <button className="button primary" type="submit" form="workspace-form" disabled={!dirty || Boolean(pending)}>
            <Save size={16} /> {pending === "save" ? "Saving…" : "Save changes"}
          </button>}
        </div>
        {notice && <p className={`feedback ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
        {!workspace && !notice && <p className="muted" role="status">Loading your workspace…</p>}
        {workspace && <>
          <div className="studio-metrics">
            <div><span className="soft-icon"><Globe2 size={18} /></span><span><small>Indexed pages</small><strong>{workspace.pages}</strong></span></div>
            <div><span className="soft-icon"><Layers3 size={18} /></span><span><small>Website sections</small><strong>{workspace.sections}</strong></span></div>
            <div><span className="soft-icon"><FileText size={18} /></span><span><small>Knowledge entries</small><strong>{ownerEntries.length}</strong></span></div>
          </div>
          <div className="studio-grid">
            <form id="workspace-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
              <fieldset disabled={Boolean(pending)}>
                {active === "knowledge" && <>
                  <Card icon={Globe2} title="Website source" summary="Index public pages and let Compass lead visitors to them.">
                    <label htmlFor="website">Website URL</label>
                    <div className="field-row"><input id="website" name="website" type="url" value={draft.website} onChange={update} placeholder="https://yourwebsite.com" maxLength={200} />
                      <button className="button secondary" type="button" disabled={!/^https?:\/\/\S+$/i.test(draft.website.trim())} onClick={() => save(true)}><ScanLine size={16} /> {pending === "index" ? "Indexing…" : "Index website"}</button></div>
                    <p className="field-note"><span className={currentIndex ? "signal" : "idle-dot"} />{currentIndex ? `Last indexed ${new Date(currentIndex).toLocaleString()}` : "No index for this URL yet"}</p>
                  </Card>
                  <Card icon={BookOpen} title="Custom knowledge" summary="Give Compass information that may be missing from your site.">
                    <label htmlFor="knowledge">Knowledge text</label>
                    <textarea id="knowledge" name="knowledge" value={draft.knowledge} onChange={update} rows={8} maxLength={16000} placeholder={"What are your opening hours?\nWe’re open Monday to Friday, 9 am to 6 pm."} />
                    <div className="field-footer"><span>Put each question above its answer. Leave a blank line between entries.</span><span>{draft.knowledge.length.toLocaleString()} / 16,000</span></div>
                  </Card>
                </>}
                {active === "appearance" && <Card icon={Palette} title="Widget appearance" summary="Preview your edits here and save to apply them to your website.">
                  <label>Widget name<input name="name" value={draft.name} onChange={update} maxLength={60} required /></label>
                  <label>Welcome message<textarea name="greeting" value={draft.greeting} onChange={update} rows={3} maxLength={240} required /></label>
                  <label>Accent color<span className="color-field"><input name="accent" value={draft.accent} onChange={update} placeholder="Use website colors" pattern="#[0-9a-fA-F]{6}" maxLength={7} /><span aria-hidden="true" style={{ background: /^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : "#d5f582" }} /></span></label>
                  <label>Widget position<select name="side" value={draft.side} onChange={update}><option value="right">Bottom right</option><option value="left">Bottom left</option></select></label>
                </Card>}
                {active === "installation" && <Card icon={Braces} title="Embed code" summary="Paste this before the closing body tag on each page where Compass should appear.">
                  <label htmlFor="embed-code">Script tag</label>
                  <textarea id="embed-code" className="embed-code" value={embed} readOnly rows={5} />
                  <button className="button primary" type="button" onClick={copyCode}>{copied ? <Check size={17} /> : <Copy size={17} />}{copied ? "Copied" : "Copy script"}</button>
                </Card>}
              </fieldset>
            </form>
            <aside className="preview">
              <div className="preview-head"><span className="soft-icon"><MessageSquare size={18} /></span><div><h2>Widget preview</h2><p>Ask a question using saved knowledge.</p></div></div>
              <div className={`preview-stage ${draft.side}`}><span className="preview-site"><PanelTop size={14} /> WEBSITE PREVIEW</span>
                <Chat name={draft.name || "Compass"} greeting={draft.greeting || "What can I help you find?"}
                  accent={/^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : undefined}
                  ask={(question, history) => queryWidget(workspace.id, question, history)} suggestions={suggestions} />
              </div>
            </aside>
          </div>
        </>}
      </main>
    </div>
  </div>;
}
