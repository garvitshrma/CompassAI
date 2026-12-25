// The blue triangle buddy. It trails the mouse, shows listening/thinking
// states, flies along a curved path to whatever the AI points at, and shows
// the reply in a bubble beside it.

const buddyElement = document.getElementById("buddy");
const pointer = document.getElementById("pointer");
const bubble = document.getElementById("bubble");
const bars = [...document.querySelectorAll("#wave i")];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const FOLLOW_OFFSET = { x: 20, y: 22 };
const REST_ANGLE = -35;

const state = {
  mode: "follow", // follow | flying | pointing | away
  position: { x: -100, y: -100 },
  cursor: { x: -100, y: -100, inside: false },
  angle: REST_ANGLE,
  scale: 1,
  visible: true,
  voice: "idle",
  flight: null,
};

let streamTimer = 0;
let hideBubbleTimer = 0;

function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

// ---- flight -------------------------------------------------------------
function startFlight(destination, onArrive) {
  const start = { ...state.position };
  const distance = Math.hypot(destination.x - start.x, destination.y - start.y);
  const durationMs = reducedMotion.matches ? 0 : clamp(distance / 800, 0.6, 1.4) * 1000;
  const middle = { x: (start.x + destination.x) / 2, y: (start.y + destination.y) / 2 };
  const control = { x: middle.x, y: middle.y - Math.min(distance * 0.2, 80) };
  state.flight = { start, control, end: destination, startedAt: performance.now(), durationMs, onArrive };
  state.mode = "flying";
}

function stepFlight(now) {
  const flight = state.flight;
  const linear = flight.durationMs ? Math.min(1, (now - flight.startedAt) / flight.durationMs) : 1;
  const t = linear * linear * (3 - 2 * linear); // smoothstep ease-in-out
  const u = 1 - t;
  const { start: p0, control: p1, end: p2 } = flight;
  state.position = {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
  // Face the direction of travel (the curve's tangent).
  const tangentX = 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
  const tangentY = 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
  if (Math.hypot(tangentX, tangentY) > 0.01) state.angle = (Math.atan2(tangentY, tangentX) * 180) / Math.PI + 90;
  state.scale = 1 + Math.sin(linear * Math.PI) * 0.3; // swells mid-flight
  if (linear >= 1) {
    state.flight = null;
    state.scale = 1;
    state.angle = REST_ANGLE;
    flight.onArrive?.();
  }
}

// ---- drawing ------------------------------------------------------------
function frame(now) {
  if (state.mode === "follow") {
    const target = { x: state.cursor.x + FOLLOW_OFFSET.x, y: state.cursor.y + FOLLOW_OFFSET.y };
    const ease = reducedMotion.matches ? 1 : 0.35;
    state.position.x += (target.x - state.position.x) * ease;
    state.position.y += (target.y - state.position.y) * ease;
    state.angle = REST_ANGLE;
  } else if (state.mode === "flying") {
    stepFlight(now);
  }
  const shown = state.visible && state.mode !== "away" && (state.mode !== "follow" || state.cursor.inside);
  buddyElement.classList.toggle("hidden", !shown);
  buddyElement.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`;
  pointer.style.transform = `rotate(${state.angle}deg) scale(${state.scale})`;
  pointer.style.setProperty("--glow", `${8 + (state.scale - 1) * 20}px`);
  placeBubble(shown);
  requestAnimationFrame(frame);
}

function placeBubble(buddyShown) {
  if (!buddyShown) {
    bubble.classList.add("hidden");
    return;
  }
  if (!bubble.textContent) return;
  const width = bubble.offsetWidth;
  const height = bubble.offsetHeight;
  let left = state.position.x + 18;
  let top = state.position.y + 14;
  if (left + width > innerWidth - 12) left = state.position.x - width - 18;
  if (top + height > innerHeight - 12) top = state.position.y - height - 14;
  bubble.style.left = `${clamp(left, 12, innerWidth - width - 12)}px`;
  bubble.style.top = `${clamp(top, 12, innerHeight - height - 12)}px`;
}

// ---- bubble text ----------------------------------------------------------
function showText(text, { error = false, holdMs = 0 } = {}) {
  clearInterval(streamTimer);
  clearTimeout(hideBubbleTimer);
  if (!text) {
    bubble.classList.add("hidden");
    hideBubbleTimer = setTimeout(() => { bubble.textContent = ""; }, 300);
    return;
  }
  bubble.classList.toggle("error", error);
  bubble.textContent = "";
  bubble.classList.remove("hidden");
  bubble.classList.add("pop");
  requestAnimationFrame(() => bubble.classList.remove("pop"));
  if (reducedMotion.matches) {
    bubble.textContent = text;
  } else {
    let shownCharacters = 0;
    streamTimer = setInterval(() => {
      shownCharacters = Math.min(text.length, shownCharacters + 2);
      bubble.textContent = text.slice(0, shownCharacters);
      if (shownCharacters >= text.length) clearInterval(streamTimer);
    }, 18);
  }
  if (holdMs) hideBubbleTimer = setTimeout(() => showText(""), holdMs);
}

// ---- messages from the main process ----------------------------------------
window.buddy.on("cursor", (cursor) => { state.cursor = cursor; });

window.buddy.on("visible", (visible) => { state.visible = visible; });

window.buddy.on("level", (level) => {
  bars.forEach((bar, index) => {
    const shape = [0.5, 0.8, 1, 0.8, 0.5][index];
    bar.style.height = `${3 + Math.round(level * shape * 11)}px`;
  });
});

window.buddy.on("state", ({ voice, text, error, holdMs }) => {
  state.voice = voice;
  buddyElement.classList.toggle("listening", voice === "listening");
  buddyElement.classList.toggle("processing", voice === "processing");
  if (text !== undefined) showText(text, { error, holdMs });
});

window.buddy.on("fly", (message) => {
  if (message.away) {
    state.mode = "away";
    return;
  }
  if (message.home) {
    // Fly back to the mouse, then go back to trailing it.
    if (state.mode === "away" || !state.cursor.inside) {
      state.mode = "follow";
      return;
    }
    startFlight({ x: state.cursor.x + FOLLOW_OFFSET.x, y: state.cursor.y + FOLLOW_OFFSET.y }, () => { state.mode = "follow"; });
    return;
  }
  if (state.mode === "follow" && !state.cursor.inside && message.from) state.position = { ...message.from };
  const destination = {
    x: clamp(message.x + 8, 20, innerWidth - 20),
    y: clamp(message.y + 12, 20, innerHeight - 20),
  };
  startFlight(destination, () => { state.mode = "pointing"; });
});

requestAnimationFrame(frame);
