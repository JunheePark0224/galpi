import { afterEach, describe, expect, it, vi } from "vitest";
import { isAutomated } from "./automated";

// 12-08 user: deploy screenshots and test scripts (browsers driven by a program) were counted as people
const driven = (on: boolean) => Object.defineProperty(navigator, "webdriver", { value: on, configurable: true });

describe("isAutomated", () => {
  afterEach(() => { Reflect.deleteProperty(navigator, "webdriver"); vi.unstubAllEnvs(); });

  it("a browser a program drives (navigator.webdriver) is not a person", () => {
    driven(true);
    expect(isAutomated()).toBe(true);
  });

  it("a person's browser is", () => {
    driven(false);
    expect(isAutomated()).toBe(false);
  });

  it("E2E keeps its events (NEXT_PUBLIC_TRACK_AUTOMATED=on): the taxonomy checks read them", () => {
    driven(true);
    vi.stubEnv("NEXT_PUBLIC_TRACK_AUTOMATED", "on");
    expect(isAutomated()).toBe(false);
  });
});
