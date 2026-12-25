const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vault = require("../src/main/journal/vault");
const { JournalStore, localDate } = require("../src/main/journal/store");
const { ActivityTracker, windowKey, isPrivate } = require("../src/main/journal/tracker");
const { dayToMarkdown, dayAsText } = require("../src/main/journal/markdown");

test("vault: writes without the password, reads only with it", () => {
  const v = vault.createVault("correct horse battery");
  const line = vault.sealEntry(v.publicKey, { type: "note", text: "secret plans" });
  assert.ok(!line.includes("secret plans"));
  const key = vault.unlockVault(v, "correct horse battery");
  assert.deepStrictEqual(vault.openEntry(key, line), { type: "note", text: "secret plans" });
  assert.throws(() => vault.unlockVault(v, "wrong password"), vault.WrongPasswordError);
});

test("vault: changing the password keeps old entries readable", () => {
  const v = vault.createVault("first password");
  const line = vault.sealEntry(v.publicKey, { n: 1 });
  const changed = vault.changePassword(v, "first password", "second password");
  assert.throws(() => vault.unlockVault(changed, "first password"));
  assert.deepStrictEqual(vault.openEntry(vault.unlockVault(changed, "second password"), line), { n: 1 });
});

test("store: day files are encrypted and listed", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "journal-"));
  const store = new JournalStore(dir);
  store.create("a long password");
  const at = Date.now();
  store.append({ type: "note", at, text: "finished the discord feature" });
  const raw = fs.readFileSync(path.join(dir, `${localDate()}.journal`), "utf8");
  assert.ok(!raw.includes("discord"));
  assert.throws(() => store.readDay(localDate()), /locked/);
  store.unlock("a long password");
  assert.strictEqual(store.readDay(localDate())[0].text, "finished the discord feature");
  assert.deepStrictEqual(store.listDays(), [localDate()]);
  store.lock();
});

test("tracker: segments, alt-tab flicks, idle and privacy", () => {
  let clock = 0;
  let win = { app: "Code", title: "main.js - Compass" };
  let idle = 0;
  const tracker = new ActivityTracker({ getActiveWindow: () => win, getIdleSeconds: () => idle, now: () => clock, privatePatterns: ["bank"] });
  const ends = [];
  const starts = [];
  tracker.on("end", (segment) => ends.push(segment));
  tracker.on("start", (segment) => starts.push(segment));
  const run = (ms) => { for (let t = 0; t < ms; t += 2000) { clock += 2000; tracker.tick(); } };

  run(60000); // 1 minute in VS Code
  win = { app: "chrome", title: "YouTube" }; run(2000); // a flick shorter than 4 s
  win = { app: "Code", title: "main.js - Compass" }; run(30000);
  assert.strictEqual(ends.length, 0, "a 2 s flick doesn't split the segment");

  win = { app: "chrome", title: "My Bank - Netbanking" }; run(40000);
  assert.strictEqual(ends.length, 1);
  assert.strictEqual(ends[0].app, "Code");
  assert.strictEqual(starts.at(-1).private, true);
  assert.strictEqual(starts.at(-1).title, "", "private titles are never kept");

  idle = 200; run(4000); // went away
  assert.strictEqual(ends.length, 2);
  assert.strictEqual(ends[1].private, true);
  assert.strictEqual(windowKey("WhatsApp", "(3) WhatsApp"), windowKey("WhatsApp", "WhatsApp"));
  assert.ok(isPrivate("chrome", "Sign in - Google", ["sign in"]));
});

test("markdown: merges the timeline and lists notes", () => {
  const t0 = new Date("2026-12-25T11:30:00").getTime();
  const entries = [
    { type: "activity", at: t0, from: t0, to: t0 + 20 * 60000, app: "Code", title: "main.js", notes: ["editing compass buddy"] },
    { type: "activity", at: t0 + 21 * 60000, from: t0 + 21 * 60000, to: t0 + 40 * 60000, app: "Code", title: "main.js", notes: ["editing compass buddy"] },
    { type: "activity", at: t0 + 41 * 60000, from: t0 + 41 * 60000, to: t0 + 50 * 60000, app: "chrome", private: true, title: "", notes: [] },
    { type: "note", at: t0 + 45 * 60000, text: "stuck on the gemini key" },
  ];
  const md = dayToMarkdown("2026-12-25", entries);
  assert.match(md, /11:30–12:10\*\* · Code · editing compass buddy/);
  assert.match(md, /chrome · private/);
  assert.match(md, /stuck on the gemini key/);
  assert.match(dayAsText(entries), /NOTE: stuck on the gemini key/);
});
