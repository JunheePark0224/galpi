import { defineConfig, devices } from "@playwright/test";

// A port no other local app uses. Never attach to a server we did not start: it may be a stale build.
const PORT = 3217;
const IOS = /[\\/]ios-[^\\/]*\.spec\.ts$/;
/** The specs that walk the three.js scenes (F-31 maze, F-32 winter study). */
const THREE_D = /[\\/](maze|winter-home)\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 180_000,
    // Next does not let .env files override an already-set env var: E2E never writes to the real events table.
    // BOOKS_SOURCE=sample: flows draw from the 30-book fixture so assertions never depend on the real catalogue.
    // NEXT_PUBLIC_AMPLITUDE_API_KEY="": Amplitude stays off even if a key ever lands in .env.local (the key is Production-only).
    // YES24 / Kakao keys "": E2E never calls outside services — specs mock /api/books/<isbn> or
    // other routes in the page when they need an answer.
    env: {
      TRACK_STORE: "off", BOOKS_SOURCE: "sample", NEXT_PUBLIC_AMPLITUDE_API_KEY: "",
      // 12-08: Playwright drives the browser (navigator.webdriver), which the site skips; E2E reads the events it posts.
      NEXT_PUBLIC_TRACK_AUTOMATED: "on",
      YES24_API_KEY: "", KAKAO_REST_KEY: "",
      // F-26: no 갈피 우체통 notice email ever leaves an E2E run.
      RESEND_API_KEY: "", FEEDBACK_NOTIFY_TO: "",
      // P5: a made-up Supabase address turns the login place on; e2e/library.spec.ts answers the login and the
      // 내 책갈피 routes itself. No request reaches a real Supabase.
      NEXT_PUBLIC_SUPABASE_URL: "http://supabase.e2e.invalid", NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-not-a-key",
      // 도감 v1: `next start` is production, so art tickets need a signing secret (a made-up one); and no service key —
      // the server can never write a real 도감 from E2E (e2e/collection.spec.ts answers the 도감 routes itself).
      COLLECTION_SIGNING_SECRET: "e2e-only-signing-secret-not-real", SUPABASE_SERVICE_ROLE_KEY: "",
    },
  },
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] }, testIgnore: [IOS, THREE_D] },
    { name: "laptop", use: { viewport: { width: 1440, height: 900 } }, testIgnore: [IOS, THREE_D] },
    // 12-03: the 3D specs (maze, winter study) draw WebGL in software and take the machine's CPU — run alongside the
    // others they starved long flows past their timeouts. They run after phone and laptop instead, on the same devices.
    { name: "phone-3d", use: { ...devices["Pixel 7"] }, testMatch: THREE_D, dependencies: ["phone", "laptop"] },
    { name: "laptop-3d", use: { viewport: { width: 1440, height: 900 } }, testMatch: THREE_D, dependencies: ["phone", "laptop"] },
    // 10-14: iOS Safari reports — WebKit on an iPhone profile; only e2e/ios-*.spec.ts (taps). Runs with the others by
    // default, so `npx playwright install webkit` is needed once; `--project=phone` skips it.
    { name: "iphone", use: { ...devices["iPhone 13"] }, testMatch: IOS },
  ],
});
