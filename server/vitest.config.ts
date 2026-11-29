const { defineConfig } = require("vitest/config");

module.exports = defineConfig({
  test: { include: ["src/**/*.test.ts"], testTimeout: 20_000, hookTimeout: 30_000 },
});
