import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  use: { baseURL: process.env.E2E_URL ?? "http://localhost:3000", locale: "hi-IN", timezoneId: "Asia/Kolkata" },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
});
