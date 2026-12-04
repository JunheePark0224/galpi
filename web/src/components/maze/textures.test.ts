import { describe, expect, it } from "vitest";
import { balanceLines } from "./textures";

// C-36 (12-04 user, mockups/2026-12-04-fork-signs-2 E안): a sign's answer in lines of about the same length
const width = (s: string) => [...s].length * 10;   // every character 10px

describe("balanceLines", () => {
  it("one line when it fits", () => {
    expect(balanceLines("클로드", width, 100)).toEqual(["클로드"]);
    expect(balanceLines("평소 끌리는 쪽으로", width, 100)).toEqual(["평소 끌리는 쪽으로"]);
  });

  it("two lines of about the same length, not one word left alone", () => {
    expect(balanceLines("오늘은 낯선 쪽으로 도전", width, 100)).toEqual(["오늘은 낯선", "쪽으로 도전"]);
    expect(balanceLines("가볍게 읽히는 얇은 책", width, 100)).toEqual(["가볍게 읽히는", "얇은 책"]);
  });

  it("an even split keeps the longer line first", () => {
    expect(balanceLines("평소 끌리는 쪽으로", width, 80)).toEqual(["평소 끌리는", "쪽으로"]);
  });

  it("a single word too long stays one line", () => {
    expect(balanceLines("읽는시간자체를즐기기", width, 50)).toEqual(["읽는시간자체를즐기기"]);
  });
});
