// Parsing the model's [POINT:x,y:label:screenN] tag and turning screenshot
// coordinates into real screen coordinates. Kept free of Electron imports so
// it can be unit-tested with plain Node (see test/pointing.test.js).

// Matches [POINT:none], [POINT:123,456], [POINT:123,456:label] and
// [POINT:123,456:label:screen2] at the very end of the reply.
const POINT_TAG = /\[POINT:(?:none|(\d+)\s*,\s*(\d+)(?::([^\]:\s][^\]:]*?))?(?::screen(\d+))?)\]\s*$/i;

function parsePointTag(responseText) {
  const text = String(responseText || "");
  const match = text.match(POINT_TAG);
  if (!match) {
    return { spokenText: text.trim(), point: null, label: null, screenNumber: null };
  }
  const spokenText = text.slice(0, match.index).trim();
  if (match[1] === undefined) {
    return { spokenText, point: null, label: null, screenNumber: null };
  }
  return {
    spokenText,
    point: { x: Number(match[1]), y: Number(match[2]) },
    label: match[3] ? match[3].trim() : null,
    screenNumber: match[4] ? Number(match[4]) : null,
  };
}

function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

// Picks which screenshot the point refers to: the numbered screen if the model
// named one (1-based, in the order the screenshots were sent), else the screen
// the user's cursor is on.
function pickCapture(captures, screenNumber) {
  if (screenNumber && screenNumber >= 1 && screenNumber <= captures.length) {
    return captures[screenNumber - 1];
  }
  return captures.find((capture) => capture.isCursorScreen) || captures[0] || null;
}

// Screenshot pixels (top-left origin, e.g. 1280x720) -> global screen
// coordinates in Electron's device-independent pixels.
function screenshotPointToScreen(point, capture) {
  const imageX = clamp(point.x, 0, capture.imageWidth);
  const imageY = clamp(point.y, 0, capture.imageHeight);
  return {
    x: Math.round(capture.bounds.x + (imageX * capture.bounds.width) / capture.imageWidth),
    y: Math.round(capture.bounds.y + (imageY * capture.bounds.height) / capture.imageHeight),
  };
}

module.exports = { parsePointTag, pickCapture, screenshotPointToScreen };
