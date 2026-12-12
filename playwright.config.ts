import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:8123" },
  webServer: {
    command: "python3 scripts/serve.py 8123",
    url: "http://localhost:8123",
    reuseExistingServer: !process.env.CI,
  },
});
