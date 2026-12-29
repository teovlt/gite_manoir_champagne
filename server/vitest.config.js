import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.js"],
    restoreMocks: true,
    coverage: {
      provider: "v8",
      // What sets the price and the terms a guest signs must stay at 100 %.
      include: ["src/contract.js", "src/pricing.js", "src/days.js", "src/stay-price.js", "src/stay-rules.js", "src/promos.js"],
      thresholds: { 100: true },
    },
  },
});
