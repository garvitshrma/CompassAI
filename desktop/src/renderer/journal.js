const $ = (id) => document.getElementById(id);
let currentDay = "";

function show(view) {
  for (const id of ["create", "locked", "open"]) $(id).hidden = id !== view;
}

// Minimal, safe Markdown -> DOM (headings, lists, bold, paragraphs). Builds
// nodes with textContent, so journal text can never inject HTML.
function render(markdown, target) {
  target.replaceChildren();
  let list = null;
  const inline = (parent, text) => {
    text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) {
        const strong = document.createElement("strong");
        strong.textContent = part.slice(2, -2);
        parent.append(strong);
      } else if (part) {
        parent.append(document.createTextNode(part));
      }
    });
  };
  for (const raw of markdown.split("\n")) {
    const line = raw.trimEnd();
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    const item = line.match(/^\s*[-*]\s+(.*)$/);
    if (heading) {
      list = null;
      const node = document.createElement(`h${heading[1].length}`);
      inline(node, heading[2]);
      target.append(node);
    } else if (item) {
      if (!list) { list = document.createElement("ul"); target.append(list); }
      const node = document.createElement("li");
      inline(node, item[1]);
      list.append(node);
    } else if (line.trim()) {
      list = null;
      const node = document.createElement("p");
      inline(node, line);
      target.append(node);
    } else {
      list = null;
    }
  }
}

function prettyDate(day) {
  const date = new Date(`${day}T12:00:00`);
  return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

async function openDay(day) {
  currentDay = day;
  for (const button of $("days").querySelectorAll("button")) button.setAttribute("aria-current", String(button.dataset.day === day));
  $("day-title").textContent = prettyDate(day);
  $("page-status").textContent = "";
  try {
    const result = await window.journalApi.day(day);
    render(result.markdown, $("day"));
  } catch (error) {
    await refresh(error.message);
  }
}

async function loadDays() {
  const days = await window.journalApi.days();
  $("days").replaceChildren(...days.map((day) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.day = day;
    button.textContent = prettyDate(day);
    button.addEventListener("click", () => openDay(day));
    item.append(button);
    return item;
  }));
  if (days.length) await openDay(days.includes(currentDay) ? currentDay : days[0]);
  else {
    $("day-title").textContent = "No entries yet";
    render("Use your PC normally and entries will appear here. You can also hold Ctrl + Alt and say \"note: ...\".", $("day"));
  }
}

async function refresh(message = "") {
  const status = await window.journalApi.status();
  if (!status.hasVault) { show("create"); return; }
  if (!status.unlocked) {
    show("locked");
    $("locked-status").textContent = message || (status.running
      ? "Recording is on. New entries are saved encrypted while it's locked."
      : "Recording is off. Turn it on in Settings.");
    $("password").value = "";
    $("password").focus();
    return;
  }
  show("open");
  $("recording").textContent = status.running ? (status.paused ? "Paused" : "● Recording") : "Recording is off (Settings)";
  await loadDays();
}

$("create-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("new-password").value;
  if (password !== $("new-password-again").value) { $("create-error").textContent = "The two passwords don't match."; return; }
  try {
    await window.journalApi.create(password);
    await window.journalApi.enable();
    await refresh();
  } catch (error) {
    $("create-error").textContent = error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
  }
});

$("unlock-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("unlock-error").textContent = "Checking…";
  try {
    await window.journalApi.unlock($("password").value);
    $("unlock-error").textContent = "";
    await refresh();
  } catch {
    $("unlock-error").textContent = "That password is not right.";
    $("password").select();
  }
});

$("lock").addEventListener("click", async () => { await window.journalApi.lock(); await refresh(); });

$("summarize").addEventListener("click", async () => {
  if (!currentDay) return;
  $("page-status").textContent = "Writing the summary…";
  try {
    const result = await window.journalApi.summarize(currentDay);
    render(result.markdown, $("day"));
    $("page-status").textContent = "";
  } catch (error) {
    $("page-status").textContent = error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
  }
});

$("export").addEventListener("click", async () => {
  if (!currentDay) return;
  const saved = await window.journalApi.exportDay(currentDay);
  if (saved) $("page-status").textContent = `Saved an unencrypted copy to ${saved}`;
});

refresh();
