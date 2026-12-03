import type { AnswerChoice } from "@/lib/paths";

/**
 * F-31 · DESIGN C-36 (12-03): where the bookshelf maze puts each crossing. Pure — the scene (components/maze) draws it.
 * The maze is laid out on a flat floor, x right and z towards the walker at the start; heading 0 looks along −z, each
 * step clockwise (1 = +x, 2 = +z, 3 = −x). A crossing has a way left, right and straight on; an answer turns that way
 * (A left, B right, 갈피를 못 잡겠어요 straight) and walks one step to the next crossing. The path is the answers, so going
 * back or resuming a round is the same layout one answer shorter.
 */
export type Vec = readonly [number, number];
export type Heading = 0 | 1 | 2 | 3;
export interface Crossing { at: Vec; heading: Heading }

/** Corridor width and height. */
export const HALL_W = 2.2;
export const HALL_H = 2.8;
/** The short corridors seen from a crossing, and the rest of the way to the next crossing. */
export const STUB = 3;
export const CONT = 3;
/** From one crossing's centre to the next. */
export const CROSS_STEP = HALL_W / 2 + STUB + CONT + HALL_W / 2;
/** The walker stands this far before a crossing, so both signs are in view (the view is the whole screen, 12-03). */
export const STAND = HALL_W / 2 + 2.6;
/** The walk in starts here and the first crossing is ahead. */
export const START: Vec = [0, 1.5];
export const FIRST_CROSS: Vec = [0, -5 - HALL_W / 2];

const DIRS: readonly Vec[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function turnOf(choice: AnswerChoice): -1 | 0 | 1 {
  return choice === "A" ? -1 : choice === "B" ? 1 : 0;
}

export function turned(h: Heading, t: -1 | 0 | 1): Heading {
  return ((h + t + 4) % 4) as Heading;
}

/** `d` from `p` along heading `h`. */
export function ahead(p: Vec, h: Heading, d: number): Vec {
  return [p[0] + DIRS[h][0] * d, p[1] + DIRS[h][1] * d];
}

/** The first crossing, then one per answer. */
export function crossings(choices: readonly AnswerChoice[]): Crossing[] {
  return choices.reduce<Crossing[]>((path, choice) => {
    const last = path[path.length - 1];
    const heading = turned(last.heading, turnOf(choice));
    return [...path, { at: ahead(last.at, heading, CROSS_STEP), heading }];
  }, [{ at: FIRST_CROSS, heading: 0 }]);
}

/** Where to stand before a crossing, facing it (`gap` from its centre). */
export function standBefore(c: Crossing, gap = STAND): Vec {
  return ahead(c.at, ((c.heading + 2) % 4) as Heading, gap);
}

/** The camera's turn for a heading (radians, about the vertical axis). */
export function yawOf(h: number): number {
  return 0 - (h * Math.PI) / 2;   // 0, not -0, for heading 0
}
