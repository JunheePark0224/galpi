import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STUDY_GIVE_UP_MS, STUDY_PENDING_SCRIPT, setStudyPending } from "./studyPending";

const run = () => new Function(STUDY_PENDING_SCRIPT)();
const pending = () => document.documentElement.hasAttribute("data-study");

function device({ webgl = true, has = true, reduced = false, cores = 8, memory = 8 } = {}) {
  vi.stubGlobal("WebGLRenderingContext", webgl ? function WebGLRenderingContext() {} : undefined);
  if (!webgl) delete (window as { WebGLRenderingContext?: unknown }).WebGLRenderingContext;
  vi.stubGlobal("CSS", { supports: () => has });
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduced && q.includes("reduce") }));
  Object.defineProperty(navigator, "hardwareConcurrency", { value: cores, configurable: true });
  Object.defineProperty(navigator, "deviceMemory", { value: memory, configurable: true });
}

describe("F-32 (12-04): the study's first paint — no plain home flashing before the 3D room", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-study");
    localStorage.clear();
    history.replaceState(null, "", "/");
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("marks the page pending on / where the 3D room will likely run", () => {
    device();
    run();
    expect(pending()).toBe(true);
  });

  it.each([
    ["no WebGL", { webgl: false }],
    ["no CSS :has()", { has: false }],
    ["motion reduced", { reduced: true }],
    ["2 cores", { cores: 2 }],
    ["2 GB", { memory: 2 }],
  ])("leaves the plain home when the maze would not run: %s", (_name, d) => {
    device(d);
    run();
    expect(pending()).toBe(false);
  });

  it("follows the pinned galpi.maze: off never waits, on waits wherever WebGL and :has() are", () => {
    device();
    localStorage.setItem("galpi.maze", "off");
    run();
    expect(pending()).toBe(false);
    device({ reduced: true, cores: 2 });
    localStorage.setItem("galpi.maze", "on");
    run();
    expect(pending()).toBe(true);
  });

  it("only on the flow page", () => {
    device();
    history.replaceState(null, "", "/library");
    run();
    expect(pending()).toBe(false);
  });

  it("gives up by itself if the page's code never comes: the plain home shows", () => {
    device();
    run();
    vi.advanceTimersByTime(STUDY_GIVE_UP_MS);
    expect(pending()).toBe(false);
  });

  it("setStudyPending sets and clears the mark", () => {
    setStudyPending(true);
    expect(pending()).toBe(true);
    setStudyPending(false);
    expect(pending()).toBe(false);
  });
});
