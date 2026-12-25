// Screenshots of every connected display, scaled so the longest side is
// 1280px (enough for the model to read UI text, small enough to send fast).
// The cursor's screen is always first: the model's "screen1".
const { desktopCapturer, screen } = require("electron");

const MAX_SIDE = 1280;

async function captureAllScreens() {
  const displays = screen.getAllDisplays();
  const cursorDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const ordered = [cursorDisplay, ...displays.filter((display) => display.id !== cursorDisplay.id)];
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: MAX_SIDE, height: MAX_SIDE },
  });

  const captures = [];
  ordered.forEach((display, index) => {
    // Windows reports which display each source is; fall back to order.
    const source = sources.find((item) => item.display_id && item.display_id === String(display.id))
      || (sources.length === displays.length ? sources[displays.indexOf(display)] : null)
      || (index === 0 ? sources[0] : null);
    if (!source || source.thumbnail.isEmpty()) return;
    const size = source.thumbnail.getSize();
    const number = captures.length + 1;
    const where = number === 1 ? "cursor is here" : "cursor is not on this screen";
    captures.push({
      display,
      bounds: display.bounds,
      isCursorScreen: number === 1,
      imageWidth: size.width,
      imageHeight: size.height,
      jpegBase64: source.thumbnail.toJPEG(80).toString("base64"),
      label: `screen ${number} of ${ordered.length} (${where}), image size ${size.width}x${size.height} pixels`,
    });
  });
  if (!captures.length) throw new Error("Couldn't capture the screen.");
  return captures;
}

module.exports = { captureAllScreens };
