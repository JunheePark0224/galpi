import { afterEach, describe, expect, it, vi } from "vitest";
import { MAZE_KEY, canWalkMaze, detectMazeDevice, mazeOn } from "./support";

afterEach(() => vi.restoreAllMocks());

describe("detectMazeDevice", () => {
  it("reads WebGL, the motion setting and the device counts from this browser", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as unknown as RenderingContext);
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }));
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 6, configurable: true });
    Object.defineProperty(navigator, "deviceMemory", { value: 4, configurable: true });
    vi.stubGlobal("CSS", { supports: (q: string) => q === "selector(:has(*))" });
    expect(detectMazeDevice()).toEqual({ webgl: true, reducedMotion: true, cores: 6, memoryGb: 4, cssHas: true });
    vi.unstubAllGlobals();
  });

  it("no WebGL when the canvas has none or throws", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(detectMazeDevice().webgl).toBe(false);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => { throw new Error("blocked"); });
    expect(detectMazeDevice().webgl).toBe(false);
  });
});

const ok = { webgl: true, reducedMotion: false, cores: 8, memoryGb: 8 };

describe("canWalkMaze (F-31: the cards stay when the 3D maze would not run well)", () => {
  it("walks on a device with WebGL, motion allowed and enough to run it", () => {
    expect(canWalkMaze(ok)).toBe(true);
  });

  it("keeps the cards without WebGL or when motion is reduced", () => {
    expect(canWalkMaze({ ...ok, webgl: false })).toBe(false);
    expect(canWalkMaze({ ...ok, reducedMotion: true })).toBe(false);
  });

  it("keeps the cards where CSS :has() is missing — the column would hide the view (F-32); unknown does not block", () => {
    expect(canWalkMaze({ ...ok, cssHas: false })).toBe(false);
    expect(canWalkMaze({ ...ok, cssHas: true })).toBe(true);
  });

  it("keeps the cards on a low-end device (2 cores or less, 2 GB or less); unknown counts do not block", () => {
    expect(canWalkMaze({ ...ok, cores: 2 })).toBe(false);
    expect(canWalkMaze({ ...ok, memoryGb: 2 })).toBe(false);
    expect(canWalkMaze({ ...ok, cores: undefined, memoryGb: undefined })).toBe(true);
  });
});

describe("mazeOn — the switch in this browser (tests and checks)", () => {
  afterEach(() => window.localStorage.removeItem(MAZE_KEY));
  it("off keeps the cards, on walks wherever WebGL is, otherwise the device decides", () => {
    const low = { ...ok, cores: 2 };
    expect(mazeOn(ok)).toBe(true);
    expect(mazeOn(low)).toBe(false);
    window.localStorage.setItem(MAZE_KEY, "off");
    expect(mazeOn(ok)).toBe(false);
    window.localStorage.setItem(MAZE_KEY, "on");
    expect(mazeOn(low)).toBe(true);
    expect(mazeOn({ ...ok, webgl: false })).toBe(false);
    expect(mazeOn({ ...ok, cssHas: false })).toBe(false);
  });
  it("a blocked storage leaves it to the device", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(mazeOn(ok)).toBe(true);
  });
});
