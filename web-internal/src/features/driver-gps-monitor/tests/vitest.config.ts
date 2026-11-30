import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import path from "node:path";

const featureRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../");

export default defineConfig({
  resolve: { alias: { "@": path.join(featureRoot, "src") } },
  test: {
    environment: "jsdom",
    include: ["src/features/driver-gps-monitor/tests/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
  },
});
