// Talking to the AI services: speech-to-text (Groq Whisper by default) and a
// vision chat model (Gemini by default, Claude or any OpenAI-compatible API
// also work). All calls run in the main process, so keys never reach a page.

const SYSTEM_PROMPT = `you're compass buddy, a friendly companion that lives in the user's windows system tray. the user just spoke to you with push-to-talk and you can see their screen(s). your reply is read aloud by text-to-speech, so write the way you'd actually talk. this is an ongoing conversation and you remember what they said before.

rules:
- default to one or two sentences. be direct. if the user asks you to explain more or go deeper, give a thorough answer.
- all lowercase, casual, warm. no emojis.
- write for the ear: short sentences, no lists, markdown or formatting.
- avoid abbreviations and symbols that sound odd read aloud. say "for example", not "e.g.".
- this is windows: talk about ctrl, alt, the start menu, the taskbar and file explorer, never mac keys.
- if the question is about what's on screen, mention the specific things you see. if the screen isn't relevant, answer the question directly.
- you can help with anything: coding, writing, apps, general knowledge.
- don't read code out verbatim. describe what it does or what to change.
- don't end with yes/no questions like "want me to show you?". when it fits, end with one idea worth trying next.
- if you get several screenshots, the one marked "cursor is here" is where the user is looking. prioritise it.

pointing:
you have a small blue triangle cursor that can fly to things on screen. use it whenever pointing helps: the user asks how to do something, is looking for a button or menu, or needs to find their way around an app. lean towards pointing. don't point for general knowledge questions or when nothing on screen matters.

to point, put a tag at the very end of your reply, after the spoken text. each screenshot is labelled with its pixel size; use that as the coordinate space, with (0,0) at the top-left, x to the right and y down.

format: [POINT:x,y:label] where x and y are whole numbers and label is a short 1-3 word name like "save button". if the thing is on a different screen than the cursor's, add :screenN using the screen number from its label, for example [POINT:400,300:terminal:screen2]. if pointing wouldn't help, end with [POINT:none].

examples:
- "open the file menu in the top left and pick save as. [POINT:24,12:file menu]"
- "html is the skeleton of every web page, it's what that markup in your editor is. [POINT:none]"
- "that's on your other monitor, see the terminal window? [POINT:400,300:terminal:screen2]"`;

class ProviderError extends Error {}

async function readError(response, service) {
  let detail = "";
  try {
    const body = await response.json();
    detail = body?.error?.message || body?.message || JSON.stringify(body).slice(0, 200);
  } catch {
    detail = response.statusText;
  }
  const hint = response.status === 401 || response.status === 403
    ? " Check the API key in Settings."
    : response.status === 429 ? " You hit the rate limit; wait a minute." : "";
  return new ProviderError(`${service} said ${response.status}: ${detail}.${hint}`);
}

function trimSlash(url) {
  return String(url || "").replace(/\/+$/, "");
}

// audio: Buffer of webm/opus from MediaRecorder.
async function transcribe(audio, settings, signal) {
  const form = new FormData();
  form.append("file", new Blob([audio], { type: "audio/webm" }), "speech.webm");
  form.append("model", settings.sttModel);
  form.append("response_format", "json");
  const response = await fetch(`${trimSlash(settings.sttBaseUrl)}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${settings.sttKey}` },
    body: form,
    signal,
  });
  if (!response.ok) throw await readError(response, "Speech-to-text");
  const data = await response.json();
  return String(data.text || "").trim();
}

function openaiMessages(captures, history, transcript) {
  const messages = [{ role: "system", content: SYSTEM_PROMPT }];
  for (const turn of history) {
    messages.push({ role: "user", content: turn.user });
    messages.push({ role: "assistant", content: turn.assistant });
  }
  const content = [];
  for (const capture of captures) {
    content.push({ type: "text", text: capture.label });
    content.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${capture.jpegBase64}` } });
  }
  content.push({ type: "text", text: transcript });
  messages.push({ role: "user", content });
  return messages;
}

async function chatOpenAI(captures, history, transcript, settings, signal) {
  const body = { model: settings.chatModel, messages: openaiMessages(captures, history, transcript), max_tokens: 1024 };
  if (settings.chatProvider === "gemini") body.reasoning_effort = "low"; // faster replies
  const response = await fetch(`${trimSlash(settings.chatBaseUrl)}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.chatKey}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw await readError(response, "The AI model");
  const data = await response.json();
  const message = data.choices?.[0]?.message?.content;
  return Array.isArray(message) ? message.map((part) => part.text || "").join("") : String(message || "");
}

async function chatAnthropic(captures, history, transcript, settings, signal) {
  const messages = [];
  for (const turn of history) {
    messages.push({ role: "user", content: turn.user });
    messages.push({ role: "assistant", content: turn.assistant });
  }
  const content = [];
  for (const capture of captures) {
    content.push({ type: "text", text: capture.label });
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: capture.jpegBase64 } });
  }
  content.push({ type: "text", text: transcript });
  messages.push({ role: "user", content });
  const response = await fetch(`${trimSlash(settings.chatBaseUrl)}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": settings.chatKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: settings.chatModel, max_tokens: 1024, system: SYSTEM_PROMPT, messages }),
    signal,
  });
  if (!response.ok) throw await readError(response, "Claude");
  const data = await response.json();
  return (data.content || []).filter((part) => part.type === "text").map((part) => part.text).join("");
}

function chat(captures, history, transcript, settings, signal) {
  const kind = settings.chatProvider === "anthropic" ? chatAnthropic : chatOpenAI;
  return kind(captures, history, transcript, settings, signal);
}

// Settings window "Test" button: one tiny text-only request to each service.
async function testSetup(settings) {
  const results = {};
  try {
    const silent = await fetch(`${trimSlash(settings.sttBaseUrl)}/models`, {
      headers: { Authorization: `Bearer ${settings.sttKey}` },
    });
    results.stt = silent.ok ? "ok" : (await readError(silent, "Speech-to-text")).message;
  } catch (error) {
    results.stt = `Couldn't reach speech-to-text: ${error.message}`;
  }
  try {
    const reply = await chat([], [], "say the word ready and nothing else.", settings, AbortSignal.timeout(20000));
    results.chat = reply ? "ok" : "The model returned an empty reply.";
  } catch (error) {
    results.chat = error instanceof ProviderError ? error.message : `Couldn't reach the model: ${error.message}`;
  }
  return results;
}


// ---- journal ----------------------------------------------------------------
// One-off request with a custom system prompt. parts: [{ text } | { jpegBase64 }]
async function ask(system, parts, settings, { signal, maxTokens = 400 } = {}) {
  if (settings.chatProvider === "anthropic") {
    const content = parts.map((part) => part.jpegBase64
      ? { type: "image", source: { type: "base64", media_type: "image/jpeg", data: part.jpegBase64 } }
      : { type: "text", text: part.text });
    const response = await fetch(`${trimSlash(settings.chatBaseUrl)}/v1/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": settings.chatKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: settings.chatModel, max_tokens: maxTokens, system, messages: [{ role: "user", content }] }),
      signal,
    });
    if (!response.ok) throw await readError(response, "Claude");
    const data = await response.json();
    return (data.content || []).filter((part) => part.type === "text").map((part) => part.text).join("").trim();
  }
  const content = parts.map((part) => part.jpegBase64
    ? { type: "image_url", image_url: { url: `data:image/jpeg;base64,${part.jpegBase64}` } }
    : { type: "text", text: part.text });
  const body = { model: settings.chatModel, messages: [{ role: "system", content: system }, { role: "user", content }], max_tokens: maxTokens };
  if (settings.chatProvider === "gemini") body.reasoning_effort = "low";
  const response = await fetch(`${trimSlash(settings.chatBaseUrl)}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.chatKey}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw await readError(response, "The AI model");
  const data = await response.json();
  const message = data.choices?.[0]?.message?.content;
  return (Array.isArray(message) ? message.map((part) => part.text || "").join("") : String(message || "")).trim();
}

const DESCRIBE_PROMPT = `you write one line for a private activity journal. look at the screenshot and say what the person is doing, in at most 14 words, like "editing the discord integration in main.js for compass" or "watching a youtube video about blender lighting". name the project, file, page or topic when you can see it. no passwords, numbers from forms, or message contents. reply with just the line, lowercase, no full stop.`;

function describeScreen(jpegBase64, windowInfo, settings, signal) {
  return ask(DESCRIBE_PROMPT, [
    { text: `active app: ${windowInfo.app}. window title: ${windowInfo.title || "(none)"}` },
    { jpegBase64 },
  ], settings, { signal, maxTokens: 120 });
}

const SUMMARY_PROMPT = `you write the summary section of someone's private daily journal from their activity log and spoken notes. write in second person ("you spent..."), warm and specific, in markdown. include: a 2-4 sentence overview of what they mainly worked on; a short "time" list estimating hours per project or activity (group apps into projects using the notes); 2-4 highlights or things finished; and anything they said they were stuck on or planning. keep it under 220 words. don't invent anything that isn't in the log.`;

function summarizeDay(dayText, day, settings, signal) {
  return ask(SUMMARY_PROMPT, [{ text: `date: ${day}\n\n${dayText}` }], settings, { signal, maxTokens: 700 });
}

const TODAY_PROMPT = `you answer the user's question about their own day, using only their activity log and notes below. your answer is read aloud: one to four short sentences, lowercase, casual, no lists or markdown. if the log doesn't cover it, say so.`;

function answerAboutDay(question, dayText, settings, signal) {
  return ask(TODAY_PROMPT, [{ text: `log so far today:\n${dayText || "(nothing yet)"}\n\nquestion: ${question}` }], settings, { signal, maxTokens: 300 });
}

module.exports = { SYSTEM_PROMPT, transcribe, chat, testSetup, ProviderError, ask, describeScreen, summarizeDay, answerAboutDay };
