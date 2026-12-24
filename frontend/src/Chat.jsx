import { useEffect, useRef, useState } from "react";
import { ArrowUp, Compass, ExternalLink, RotateCcw, X } from "lucide-react";

export default function Chat({
  name, greeting, accent, ask, suggestions = [], initial = [],
  theme = "auto", radius = "rounded", placeholder = "Ask a question…", onClose, link,
}) {
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const log = useRef(null);
  const input = useRef(null);
  const active = useRef(false);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, pending]);

  async function send(raw) {
    const question = raw.trim();
    if (!question || active.current) return;
    active.current = true;
    const history = messages.filter(({ role }) => role === "user").slice(-6).map(({ text }) => text);
    setPending(true);
    setDraft("");
    setMessages((current) => [...current, { role: "user", text: question }]);
    try {
      const answer = await ask(question, history);
      setMessages((current) => [...current, {
        role: "assistant",
        text: answer.found ? answer.explanation : answer.reason,
        url: answer.found ? answer.url : null,
        heading: answer.heading,
      }]);
    } catch (error) {
      setMessages((current) => [...current, {
        role: "assistant",
        text: error.name === "TimeoutError" ? "Compass took too long to respond. Try again." : error.message,
      }]);
      setDraft((current) => current || question);
    } finally {
      active.current = false;
      setPending(false);
    }
  }

  return <section className={`chat theme-${theme} radius-${radius}`} style={accent ? { "--chat-accent": accent } : undefined} aria-label={name + " chat"}>
    <header className="chat-header">
      <span className="chat-icon"><Compass size={20} /></span>
      <span className="chat-identity"><strong>{name}</strong><small>Website assistant</small></span>
      <button className="icon-button" type="button" title="New chat" aria-label="New chat"
        disabled={pending || !messages.length} onClick={() => { setMessages([]); setDraft(""); input.current?.focus(); }}>
        <RotateCcw size={15} />
      </button>
      {onClose && <button className="icon-button" type="button" title="Close" aria-label="Close" onClick={onClose}><X size={16} /></button>}
    </header>
    <div className="chat-log" ref={log} role="log" aria-label="Conversation">
      <div className="message assistant">
        <p className="bubble assistant">{greeting}</p>
        {link?.url && <a className="chat-source greet-link" href={link.url} target="_blank" rel="noreferrer">{link.label || "Learn more"}<ExternalLink size={12} /></a>}
      </div>
      {messages.map((message, index) => <div key={index} className={`message ${message.role}`}>
        <p className={`bubble ${message.role}`}>{message.text}</p>
        {message.url?.startsWith("#") && <a className="chat-source" href={message.url}>{message.heading}<ExternalLink size={12} /></a>}
        {/^https?:\/\//i.test(message.url || "") &&
          <a className="chat-source" href={message.url} target="_blank" rel="noreferrer">{message.heading || "Open source page"}<ExternalLink size={12} /></a>}
      </div>)}
      {pending && <p className="bubble assistant typing">Looking that up…</p>}
    </div>
    {!messages.length && suggestions.length > 0 && <div className="chat-suggestions">
      {suggestions.map((question) => <button type="button" key={question} onClick={() => send(question)}>{question}</button>)}
    </div>}
    <form className="chat-form" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
      <input ref={input} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={placeholder} aria-label="Your question" maxLength={500} />
      <button type="submit" aria-label="Send question" disabled={pending || !draft.trim()}><ArrowUp size={18} /></button>
    </form>
  </section>;
}
