const test = require("node:test");
const assert = require("node:assert");
const { parsePointTag, pickCapture, screenshotPointToScreen } = require("../src/main/pointing");

test("parses a point with label", () => {
  const result = parsePointTag("click the color inspector up top. [POINT:1100,42:color inspector]");
  assert.deepStrictEqual(result, {
    spokenText: "click the color inspector up top.",
    point: { x: 1100, y: 42 },
    label: "color inspector",
    screenNumber: null,
  });
});

test("parses a point on another screen", () => {
  const result = parsePointTag("over on your other monitor. [POINT:400,300:terminal:screen2]");
  assert.strictEqual(result.screenNumber, 2);
  assert.strictEqual(result.label, "terminal");
});

test("parses none and missing tags", () => {
  assert.deepStrictEqual(parsePointTag("html is the skeleton of a page. [POINT:none]").point, null);
  assert.strictEqual(parsePointTag("html is the skeleton of a page. [POINT:none]").spokenText, "html is the skeleton of a page.");
  assert.strictEqual(parsePointTag("no tag here").spokenText, "no tag here");
  // A tag in the middle is not a pointing instruction.
  assert.strictEqual(parsePointTag("see [POINT:1,2:x] then more").point, null);
});

const captures = [
  { isCursorScreen: true, imageWidth: 1280, imageHeight: 720, bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
  { isCursorScreen: false, imageWidth: 1280, imageHeight: 800, bounds: { x: 1920, y: -100, width: 1440, height: 900 } },
];

test("maps screenshot pixels to screen coordinates", () => {
  assert.deepStrictEqual(screenshotPointToScreen({ x: 640, y: 360 }, captures[0]), { x: 960, y: 540 });
  assert.deepStrictEqual(screenshotPointToScreen({ x: 1280, y: 0 }, captures[1]), { x: 3360, y: -100 });
  // Out-of-range points are clamped to the image.
  assert.deepStrictEqual(screenshotPointToScreen({ x: 99999, y: 99999 }, captures[0]), { x: 1920, y: 1080 });
});

test("picks the right screen", () => {
  assert.strictEqual(pickCapture(captures, null), captures[0]);
  assert.strictEqual(pickCapture(captures, 2), captures[1]);
  assert.strictEqual(pickCapture(captures, 7), captures[0]);
});
