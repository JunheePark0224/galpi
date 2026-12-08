/**
 * Whether events (and 우체통 letters) are deliberately not kept: TRACK_STORE=off (E2E), and — 12-08 user — the local dev
 * server (`next dev`), whose .env.local holds the real keys: its test visits were counted as people. TRACK_STORE=on lets
 * the dev server store, on purpose.
 */
export function trackStoreOff(): boolean {
  const flag = process.env.TRACK_STORE;
  return flag === "off" || (process.env.NODE_ENV === "development" && flag !== "on");
}
