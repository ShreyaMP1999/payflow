import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45000,
  use: {
    channel: process.env.CHROME_CHANNEL,
    baseURL: "http://localhost:18081",
    viewport: { width: 1140, height: 850 },
  },
  webServer: [
    {
      command: "python3 -m http.server 18081 --directory dist",
      url: "http://localhost:18081",
    },
    {
      command: "cd ../frontend && npm run preview -- --port 5173 --strictPort",
      url: "http://localhost:5173",
    },
  ],
});
