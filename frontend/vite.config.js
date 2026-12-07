import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const target = process.env.COMPASS_DEV_BACKEND || "http://127.0.0.1:8000";
const proxy = Object.fromEntries(
  ["/owner", "/embed", "/compass-widget.js"].map((path) => [path, { target }]),
);

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
