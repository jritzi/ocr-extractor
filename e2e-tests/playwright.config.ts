import { availableParallelism } from "os";
import { defineConfig } from "@playwright/test";
import type { ObsidianFixtures } from "./fixtures";
import { versions } from "./versions";

export default defineConfig<ObsidianFixtures>({
  globalSetup: "./global-setup.ts",

  testDir: ".",
  testMatch: "**/*.spec.ts",
  outputDir: "./test-results",

  /* Fail the build on CI if you accidentally committed a test marked test.only */
  forbidOnly: !!process.env.CI,

  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,

  /* Each test uses a unique --user-data-dir, so workers run fully independently */
  fullyParallel: true,
  /* Each worker runs its own Electron app, so one per core overloads CI */
  workers: process.env.CI ? Math.ceil(availableParallelism() / 2) : 5,

  /* Tests run in parallel can take longer than 5s */
  expect: { timeout: 10_000 },

  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  /* 'html' generates a browsable report; 'list' is simpler for local dev */
  reporter: process.env.CI
    ? [["html", { outputFolder: "./playwright-report" }]]
    : "list",

  /* Shared settings for all tests. See https://playwright.dev/docs/api/class-testoptions */
  use: {
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: "on-first-retry",
  },

  projects: versions.map(({ name, obsidian, electron }) => ({
    name,
    use: { obsidianVersion: obsidian, electronVersion: electron },
    testMatch:
      name === "old-installer"
        ? ["**/old-installer-version.spec.ts"]
        : undefined,
  })),
});
