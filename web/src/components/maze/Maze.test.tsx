import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QNode } from "@/lib/paths";
import { TAP_GUARD_MS } from "@/components/flow/Question";
import { crossings, type Crossing } from "@/lib/maze/layout";
import { SKIP_GUIDE_KEY, skipGuide } from "@/lib/flow/firstGuide";

import { Maze, OPEN_BOOK, OPEN_HINT, ROOM_TITLE, SKIP_HINT, SKIP_HINT_AFTER_MS, SKIP_NAME } from "./Maze";

const node: QNode = {
  id: "start", kind: "narrow", question: "오늘은 어느 쪽으로 걸어 볼까요?",
  a: { label: "평소 끌리는 쪽으로", effects: {}, next: "branch" }, b: { label: "오늘은 낯선 쪽으로 도전", effects: {}, next: "branch" }, unsureNext: "branch",
} as unknown as QNode;
const handlers = () => ({ onAnswer: vi.fn(), onHoldCancel: vi.fn(), onBack: vi.fn(), onOpen: vi.fn(), onSkip: vi.fn() });
// Flow gives the Maze the path the Stage walks and the Stage's last arrival (the 3D view itself is not in jsdom)
const P0 = crossings([]);
const P1 = crossings(["A"]);
const P2 = crossings(["A", "unsure"]);
const at = (path: readonly Crossing[]) => ({ arrival: { path, at: 0 }, path });
const walking = (path: readonly Crossing[]) => ({ arrival: null, path });

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); window.localStorage.clear(); skipGuide.forgetForTests(); });

describe("Maze (F-31 · DESIGN C-36)", () => {
  it("12-04: while walking one tap anywhere skips the walk (one scene-wide button); gone once arrived", () => {
    const h = handlers();
    const { rerender } = render(<Maze node={node} answers={[]} {...walking(P0)} {...h} />);
    fireEvent.click(screen.getByRole("button", { name: SKIP_NAME }));
    expect(h.onSkip).toHaveBeenCalledTimes(1);
    expect(h.onAnswer).not.toHaveBeenCalled();
    rerender(<Maze node={node} answers={[]} {...at(P0)} {...h} />);
    expect(screen.queryByRole("button", { name: SKIP_NAME })).toBeNull();
  });

  it("12-04: the skip's hint shows only once a walk has gone on SKIP_HINT_AFTER_MS", () => {
    render(<Maze node={node} answers={[]} {...walking(P0)} {...handlers()} />);
    expect(screen.queryByText(SKIP_HINT)).toBeNull();
    act(() => { vi.advanceTimersByTime(SKIP_HINT_AFTER_MS); });
    expect(screen.getByText(SKIP_HINT)).toBeInTheDocument();
  });

  it("12-07 user: the skip's hint shows on the first walk only (once per browser), not on every walk", () => {
    const h = handlers();
    const { rerender } = render(<Maze node={node} answers={[]} {...walking(P0)} {...h} />);
    act(() => { vi.advanceTimersByTime(SKIP_HINT_AFTER_MS); });
    expect(screen.getByText(SKIP_HINT)).toBeInTheDocument();
    rerender(<Maze node={node} answers={[]} {...at(P0)} {...h} />);
    rerender(<Maze node={node} answers={[{ node: "start", choice: "A" }]} {...walking(P1)} {...h} />);
    act(() => { vi.advanceTimersByTime(SKIP_HINT_AFTER_MS * 3); });
    expect(screen.queryByText(SKIP_HINT)).toBeNull();
    expect(window.localStorage.getItem(SKIP_GUIDE_KEY)).toBe("1");
  });

  it("12-07: a browser that has seen the hint never shows it", () => {
    skipGuide.markSeen();
    render(<Maze node={node} answers={[]} {...walking(P0)} {...handlers()} />);
    act(() => { vi.advanceTimersByTime(SKIP_HINT_AFTER_MS * 3); });
    expect(screen.queryByText(SKIP_HINT)).toBeNull();
  });

  it("12-04: the walk to the end room can be skipped too", () => {
    const h = handlers();
    render(<Maze node={null} answers={[{ node: "start", choice: "A" }]} {...walking(P1)} {...h} />);
    fireEvent.click(screen.getByRole("button", { name: SKIP_NAME }));
    expect(h.onSkip).toHaveBeenCalledTimes(1);
  });

  it("shows the question over the view and the two ways under it — the same names as the cards", () => {
    render(<Maze node={node} answers={[]} {...at(P0)} {...handlers()} />);
    expect(screen.getByRole("heading", { level: 1, name: node.question })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "오른쪽 길: 오늘은 낯선 쪽으로 도전" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "갈피를 못 잡겠어요" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "이전 질문" })).toBeInTheDocument();
    expect(screen.getByText("← 왼쪽 길")).toBeInTheDocument();
    expect(screen.getByText("오른쪽 길 →")).toBeInTheDocument();
  });

  it("the ways rest while walking and wake TAP_GUARD_MS after the arrival; then A is the left way, B the right", () => {
    const h = handlers();
    const { rerender } = render(<Maze node={node} answers={[]} {...walking(P0)} {...h} />);
    const left = screen.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로" });
    expect(left).toBeDisabled();
    rerender(<Maze node={node} answers={[]} {...at(P0)} {...h} />);
    expect(left).toBeDisabled();
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS); });
    expect(left).toBeEnabled();
    fireEvent.click(left);
    fireEvent.click(screen.getByRole("button", { name: "오른쪽 길: 오늘은 낯선 쪽으로 도전" }));
    expect(h.onAnswer.mock.calls.map((c) => c[0])).toEqual(["A", "B"]);
    expect(h.onAnswer.mock.calls[0][1]).toBeGreaterThanOrEqual(TAP_GUARD_MS);
  });

  it("a new crossing forgets the last arrival at once: the ways rest until the walker gets there (review 12-03)", () => {
    const h = handlers();
    const { rerender } = render(<Maze node={node} answers={[]} {...at(P0)} {...h} />);
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS); });
    expect(screen.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로" })).toBeEnabled();
    // answered: the Stage's last arrival is still the old path — it does not count for the new one
    rerender(<Maze node={{ ...node, id: "branch" }} answers={[{ node: "start", choice: "A" }]} path={P1} arrival={{ path: P0, at: 0 }} {...h} />);
    expect(screen.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로" })).toBeDisabled();
    rerender(<Maze node={node} answers={[]} path={crossings([])} arrival={{ path: P0, at: 0 }} {...h} />);   // back while walking: an equal but newer path is not arrived
    expect(screen.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로" })).toBeDisabled();
  });

  it("marks the answer given before going back (C-23) and says so to screen readers", () => {
    render(<Maze node={node} answers={[]} previous="B" {...at(P0)} {...handlers()} />);
    const right = screen.getByRole("button", { name: "오른쪽 길: 오늘은 낯선 쪽으로 도전" });
    expect(right).toHaveAttribute("data-chosen");
    expect(right).toHaveAccessibleDescription("아까 고른 답");
  });

  it("[← 이전 질문] goes back at once, walking or not", () => {
    const h = handlers();
    render(<Maze node={node} answers={[{ node: "start", choice: "A" }]} {...walking(P1)} {...h} />);
    fireEvent.click(screen.getByRole("button", { name: "이전 질문" }));
    expect(h.onBack).toHaveBeenCalledTimes(1);
  });

  it("an arrival only wakes the path it was for", () => {
    render(<Maze node={node} answers={[{ node: "start", choice: "A" }, { node: "branch", choice: "unsure" }]} path={P2} arrival={{ path: P1, at: 0 }} {...handlers()} />);
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS * 2); });
    expect(screen.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로" })).toBeDisabled();
  });

  it("at the end of the path: the room, and its book opens S-04 (named like S-03's cover)", () => {
    const h = handlers();
    render(<Maze node={null} answers={[{ node: "start", choice: "A" }]} {...at(P1)} {...h} />);
    expect(screen.getByRole("heading", { level: 1, name: ROOM_TITLE })).toBeInTheDocument();
    const book = screen.getByRole("button", { name: OPEN_BOOK });
    expect(book).toHaveTextContent(OPEN_HINT);
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS); });
    fireEvent.click(book);
    expect(h.onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "갈피를 못 잡겠어요" })).toBeNull();
  });
});
