/**
 * F-31 (12-03): the 3D maze only where it runs well — WebGL, motion allowed, not a low-end device (2 cores or less, or
 * 2 GB or less). Elsewhere the question cards (C-07) stay. An unknown count (browsers that do not tell) does not block.
 */
export interface MazeDevice {
  webgl: boolean;
  reducedMotion: boolean;
  cores?: number;
  memoryGb?: number;
}

export function canWalkMaze(d: MazeDevice): boolean {
  if (!d.webgl || d.reducedMotion) return false;
  if (d.cores !== undefined && d.cores <= 2) return false;
  if (d.memoryGb !== undefined && d.memoryGb <= 2) return false;
  return true;
}

/** This browser, read once on the client (false on the server). */
export function detectMazeDevice(): MazeDevice {
  if (typeof window === "undefined") return { webgl: false, reducedMotion: true };
  let webgl = false;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
    webgl = !!gl;
    gl?.getExtension?.("WEBGL_lose_context")?.loseContext();   // only a probe: give the context back
  } catch {
    webgl = false;
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    webgl,
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    cores: nav.hardwareConcurrency || undefined,
    memoryGb: nav.deviceMemory,
  };
}

/** "off" keeps the cards, "on" walks wherever WebGL is (e2e and checks set it; nobody else does). */
export const MAZE_KEY = "galpi.maze";

export function mazeOn(d: MazeDevice): boolean {
  let pinned: string | null = null;
  try {
    pinned = window.localStorage.getItem(MAZE_KEY);
  } catch {
    pinned = null;
  }
  if (pinned === "off") return false;
  if (pinned === "on") return d.webgl;
  return canWalkMaze(d);
}
