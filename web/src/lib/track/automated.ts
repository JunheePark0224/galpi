/**
 * 12-08 (user): a browser a program drives — the deploy's screenshot browser, test and screenshot scripts — is not a
 * person, and sends no events (neither copy) and starts no Amplitude. Such browsers say so in `navigator.webdriver`.
 * E2E builds with NEXT_PUBLIC_TRACK_AUTOMATED=on: its taxonomy checks read the events it posts (and stores none).
 */
export function isAutomated(): boolean {
  if (process.env.NEXT_PUBLIC_TRACK_AUTOMATED === "on") return false;
  try {
    return typeof navigator !== "undefined" && navigator.webdriver === true;
  } catch {
    return false;
  }
}
