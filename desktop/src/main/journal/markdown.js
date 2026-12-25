// Renders a day's decrypted entries as readable Markdown (shown in the
// Journal window and used for "Export as .md").

function clock(ms) {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function duration(ms) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

// Joins back-to-back segments of the same app with the same notes, so the
// timeline reads like a diary rather than a log.
function timeline(entries) {
  const rows = [];
  for (const entry of entries.filter((item) => item.type === "activity")) {
    const last = rows[rows.length - 1];
    const label = entry.private ? "private" : (entry.notes?.[entry.notes.length - 1] || entry.title || entry.app);
    if (last && last.app === entry.app && last.label === label && entry.from - last.to < 5 * 60 * 1000) {
      last.to = entry.to;
    } else {
      rows.push({ from: entry.from, to: entry.to, app: entry.app, label });
    }
  }
  return rows;
}

function timeByApp(entries) {
  const totals = new Map();
  for (const entry of entries.filter((item) => item.type === "activity")) {
    totals.set(entry.app, (totals.get(entry.app) || 0) + (entry.to - entry.from));
  }
  return [...totals.entries()].sort((a, b) => b[1] - a[1]);
}

// Plain-text version of the day for the AI summary (no screenshots, just lines).
function dayAsText(entries) {
  const lines = [];
  for (const row of timeline(entries)) lines.push(`${clock(row.from)}-${clock(row.to)} [${row.app}] ${row.label}`);
  for (const note of entries.filter((item) => item.type === "note")) lines.push(`${clock(note.at)} NOTE: ${note.text}`);
  return lines.join("\n");
}

function dayToMarkdown(day, entries) {
  const out = [`# ${day}`, ""];
  const summaries = entries.filter((item) => item.type === "summary");
  if (summaries.length) out.push("## Summary", "", summaries[summaries.length - 1].text.trim(), "");
  const totals = timeByApp(entries);
  if (totals.length) {
    out.push("## Time", "");
    for (const [app, ms] of totals.slice(0, 8)) out.push(`- ${app}: ${duration(ms)}`);
    out.push("");
  }
  const rows = timeline(entries);
  if (rows.length) {
    out.push("## Timeline", "");
    for (const row of rows) out.push(`- **${clock(row.from)}–${clock(row.to)}** · ${row.app} · ${row.label}`);
    out.push("");
  }
  const notes = entries.filter((item) => item.type === "note");
  if (notes.length) {
    out.push("## You said", "");
    for (const note of notes) out.push(`- **${clock(note.at)}** ${note.text}`);
    out.push("");
  }
  if (out.length === 2) out.push("Nothing recorded on this day yet.");
  return out.join("\n");
}

module.exports = { dayToMarkdown, dayAsText, timeline, timeByApp, clock, duration };
