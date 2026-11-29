import { defineConfig } from "@playwright/test";
import process from "node:process";

const database = process.env.TEST_DATABASE_URL;
if (!database || !new URL(database).pathname.endsWith("_test")) {
  throw new Error("Set TEST_DATABASE_URL to an isolated, migrated PostgreSQL database ending in _test");
}
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:5173",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    { command: "node ../server/server.js", url: "http://localhost:55440/api/auth/me", reuseExistingServer: false,
      env: { DATABASE_URL: database, JWT_SECRET: "browser-test-secret", PORT: "55440", SALES_CURRENCY: "PKR", NODE_ENV: "test" } },
    { command: "npm run dev -- --host localhost --port 5173 --strictPort", url: "http://localhost:5173", reuseExistingServer: false,
      env: { VITE_API_URL: "http://localhost:55440/api" } },
  ],
});
