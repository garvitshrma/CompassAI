// Push-to-talk. "hold" mode watches Ctrl+Alt system-wide with uiohook-napi
// (it sees key-up events, which Electron's globalShortcut can't). If that
// native module fails to load, or in "toggle" mode, Ctrl+Alt+Space starts
// and stops recording instead.
const { EventEmitter } = require("node:events");
const { globalShortcut } = require("electron");

const TOGGLE_ACCELERATOR = "Control+Alt+Space";

class PushToTalk extends EventEmitter {
  constructor() {
    super();
    this.mode = null;
    this.held = false;
    this.toggledOn = false;
    this.hook = null;
  }

  start(mode) {
    this.stop();
    if (mode === "hold" && this.startHold()) {
      this.mode = "hold";
    } else {
      globalShortcut.register(TOGGLE_ACCELERATOR, () => {
        this.toggledOn = !this.toggledOn;
        this.emit(this.toggledOn ? "press" : "release");
      });
      this.mode = "toggle";
    }
    return this.mode;
  }

  startHold() {
    let uiohook;
    try {
      uiohook = require("uiohook-napi");
    } catch (error) {
      console.warn("uiohook-napi unavailable, using Ctrl+Alt+Space toggle:", error.message);
      return false;
    }
    const { uIOhook, UiohookKey } = uiohook;
    const ctrlKeys = new Set([UiohookKey.Ctrl, UiohookKey.CtrlRight]);
    const altKeys = new Set([UiohookKey.Alt, UiohookKey.AltRight]);
    const down = new Set();
    const comboHeld = () => [...down].some((key) => ctrlKeys.has(key)) && [...down].some((key) => altKeys.has(key));

    // After Ctrl+Alt+<other key> we stay quiet until both modifiers are let go,
    // so key auto-repeat doesn't start a new recording.
    let blocked = false;
    this.onKeyDown = (event) => {
      const isModifier = ctrlKeys.has(event.keycode) || altKeys.has(event.keycode);
      down.add(event.keycode);
      if (!isModifier) {
        if (comboHeld()) blocked = true;
        if (this.held) {
          // Ctrl+Alt+<key> is someone's shortcut, not push-to-talk.
          this.held = false;
          this.emit("cancel");
        }
        return;
      }
      if (!this.held && !blocked && comboHeld() && [...down].every((key) => ctrlKeys.has(key) || altKeys.has(key))) {
        this.held = true;
        this.emit("press");
      }
    };
    this.onKeyUp = (event) => {
      down.delete(event.keycode);
      if (!comboHeld()) {
        if (![...down].some((key) => ctrlKeys.has(key) || altKeys.has(key))) blocked = false;
        if (this.held) {
          this.held = false;
          this.emit("release");
        }
      }
    };
    try {
      uIOhook.on("keydown", this.onKeyDown);
      uIOhook.on("keyup", this.onKeyUp);
      uIOhook.start();
      this.hook = uIOhook;
      return true;
    } catch (error) {
      console.warn("Couldn't start the keyboard hook:", error.message);
      return false;
    }
  }

  stop() {
    if (this.hook) {
      this.hook.off("keydown", this.onKeyDown);
      this.hook.off("keyup", this.onKeyUp);
      try { this.hook.stop(); } catch { /* already stopped */ }
      this.hook = null;
    }
    if (globalShortcut.isRegistered(TOGGLE_ACCELERATOR)) globalShortcut.unregister(TOGGLE_ACCELERATOR);
    this.held = false;
    this.toggledOn = false;
  }

  label() {
    return this.mode === "hold" ? "Hold Ctrl + Alt and talk" : "Press Ctrl + Alt + Space to talk, again to send";
  }
}

module.exports = { PushToTalk };
