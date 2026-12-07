import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    include: [
      "src/features/shipment-detail/__tests__/**/*.test.{ts,tsx}",
      "src/features/warehouse-audit/**/*.test.{ts,tsx}",
      "src/features/warehouse-outbound-linehaul/tests/**/*.test.{ts,tsx}",
      "src/features/reports-analytics/tests/**/*.test.{ts,tsx}",
      "src/features/hq-finance/tests/**/*.test.{ts,tsx}",
      "src/features/rbac-test-harness/**/*.test.{ts,tsx}",
      "src/features/branch-cod-collection/tests/**/*.test.ts",
      "src/core/stores/__tests__/**/*.test.{ts,tsx}",
      "src/core/auth/__tests__/**/*.test.{ts,tsx}",
    ],
    setupFiles: ["./src/test/setup.ts"],
  },
});
