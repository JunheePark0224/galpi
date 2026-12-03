import { describe, expect, it } from "vitest";
import { CROSS_STEP, FIRST_CROSS, STAND, crossings, standBefore, turnOf, yawOf } from "./layout";

describe("maze layout (F-31 · DESIGN C-36)", () => {
  it("A is the left way, B the right way, 갈피를 못 잡겠어요 straight on", () => {
    expect(turnOf("A")).toBe(-1);
    expect(turnOf("B")).toBe(1);
    expect(turnOf("unsure")).toBe(0);
  });

  it("the first crossing is straight ahead, facing on (heading 0 = −z)", () => {
    expect(crossings([])).toEqual([{ at: FIRST_CROSS, heading: 0 }]);
  });

  it("each answer turns that way at the crossing and walks one step to the next crossing", () => {
    const [, right] = crossings(["B"]);
    expect(right).toEqual({ at: [FIRST_CROSS[0] + CROSS_STEP, FIRST_CROSS[1]], heading: 1 });
    const [, left] = crossings(["A"]);
    expect(left).toEqual({ at: [FIRST_CROSS[0] - CROSS_STEP, FIRST_CROSS[1]], heading: 3 });
    const [, on] = crossings(["unsure"]);
    expect(on).toEqual({ at: [FIRST_CROSS[0], FIRST_CROSS[1] - CROSS_STEP], heading: 0 });
  });

  it("turns add up (right, right = turned round) and a crossing per answer plus the first", () => {
    const path = crossings(["B", "B", "A", "unsure"]);
    expect(path).toHaveLength(5);
    expect(path.map((c) => c.heading)).toEqual([0, 1, 2, 1, 1]);
  });

  it("going back is the same path one answer shorter — a resumed round lands where it was", () => {
    expect(crossings(["A", "B", "unsure"]).slice(0, 3)).toEqual(crossings(["A", "B"]));
  });

  it("the walker stands STAND before a crossing, facing it; yaw turns a quarter per heading", () => {
    expect(standBefore({ at: [0, -10], heading: 0 })).toEqual([0, -10 + STAND]);
    expect(standBefore({ at: [5, 0], heading: 1 })).toEqual([5 - STAND, 0]);
    expect(yawOf(0)).toBe(0);
    expect(yawOf(1)).toBeCloseTo(-Math.PI / 2);
    expect(yawOf(3)).toBeCloseTo(-3 * Math.PI / 2);
  });
});
