// Which app and window is in front, read straight from Windows (user32 /
// kernel32 through koffi). This is free and instant, so the journal leans on
// it and only takes screenshots when something meaningful changes.
const path = require("node:path");

let api = null;
let failed = false;

function load() {
  if (api || failed) return api;
  if (process.platform !== "win32") { failed = true; return null; }
  try {
    const koffi = require("koffi");
    const user32 = koffi.load("user32.dll");
    const kernel32 = koffi.load("kernel32.dll");
    api = {
      GetForegroundWindow: user32.func("void * __stdcall GetForegroundWindow()"),
      GetWindowTextW: user32.func("int __stdcall GetWindowTextW(void *hWnd, _Out_ void *text, int maxCount)"),
      GetWindowThreadProcessId: user32.func("uint32_t __stdcall GetWindowThreadProcessId(void *hWnd, _Out_ uint32_t *processId)"),
      OpenProcess: kernel32.func("void * __stdcall OpenProcess(uint32_t access, int inherit, uint32_t processId)"),
      QueryFullProcessImageNameW: kernel32.func("int __stdcall QueryFullProcessImageNameW(void *process, uint32_t flags, _Out_ void *name, _Inout_ uint32_t *size)"),
      CloseHandle: kernel32.func("int __stdcall CloseHandle(void *handle)"),
    };
  } catch (error) {
    console.warn("Couldn't read the active window:", error.message);
    failed = true;
  }
  return api;
}

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

// Returns { app, title } or null.
function activeWindow() {
  const win = load();
  if (!win) return null;
  try {
    const hwnd = win.GetForegroundWindow();
    if (!hwnd) return null;
    const titleBuffer = Buffer.alloc(1024);
    const length = win.GetWindowTextW(hwnd, titleBuffer, 512);
    const title = titleBuffer.toString("utf16le", 0, Math.max(0, length) * 2);
    const processId = [0];
    win.GetWindowThreadProcessId(hwnd, processId);
    let exe = "";
    const handle = win.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, processId[0]);
    if (handle) {
      const nameBuffer = Buffer.alloc(2048);
      const size = [1024];
      if (win.QueryFullProcessImageNameW(handle, 0, nameBuffer, size)) exe = nameBuffer.toString("utf16le", 0, size[0] * 2);
      win.CloseHandle(handle);
    }
    return { app: path.win32.basename(exe).replace(/\.exe$/i, "") || "unknown", title };
  } catch {
    return null;
  }
}

module.exports = { activeWindow };
