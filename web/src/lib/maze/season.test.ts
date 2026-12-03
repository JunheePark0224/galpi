import { describe, expect, it } from "vitest";
import { winterDecor } from "./season";

describe("winterDecor (F-32: the tree, garland and snow from December to February)", () => {
  it("is on from 1 December to the end of February, Korean time", () => {
    expect(winterDecor(new Date("2026-12-01T00:00:00+09:00"))).toBe(true);
    expect(winterDecor(new Date("2027-01-15T12:00:00+09:00"))).toBe(true);
    expect(winterDecor(new Date("2027-02-28T23:59:00+09:00"))).toBe(true);
  });

  it("is off the rest of the year, at the edges by Korean time", () => {
    expect(winterDecor(new Date("2027-03-01T00:00:00+09:00"))).toBe(false);
    expect(winterDecor(new Date("2026-11-30T23:59:00+09:00"))).toBe(false);
    expect(winterDecor(new Date("2026-11-30T15:30:00Z"))).toBe(true);   // already 1 December in Seoul
    expect(winterDecor(new Date("2026-07-01T12:00:00+09:00"))).toBe(false);
  });
});
