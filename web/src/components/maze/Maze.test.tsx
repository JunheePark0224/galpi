import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QNode } from "@/lib/paths";
import { TAP_GUARD_MS } from "@/components/flow/Question";

// The 3D view is three.js (not in jsdom): a stand-in that "arrives" as soon as it is given a path.
let arriveNow = true;
vi.mock("next/dynamic", () => ({
  default: () => function FakeView({ path, onArrive }: { path: readonly unknown[]; onArrive: (p: readonly unknown[]) => void }) {
    useEffect(() => { if (arriveNow) onArrive(path); }, [path, onArrive]);
    return <div data-testid="view" data-steps={path.length} />;
  },
}));

import { Maze, OPEN_BOOK, OPEN_HINT, ROOM_TITLE } from "./Maze";

const node: QNode = {
  id: "start", kind: "narrow", question: "오늘은 어느 쪽으로 걸어 볼까요?",
  a: { label: "평소 끌리는 쪽으로", effects: {}, next: "branch" }, b: { label: "오늘은 낯선 쪽으로 도전", effects: {}, next: "branch" }, unsureNext: "branch",
} as unknown as QNode;
const handlers = () => ({ onAnswer: vi.fn(), onHoldCancel: vi.fn(), onBack: vi.fn(), onOpen: vi.fn(), onBroken: vi.fn() });

beforeEach(() => { vi.useFakeTimers(); arriveNow = true; });
afterEach(() => vi.useRealTimers());

describe("Maze (F-31 · DESIGN C-36)", () => {
  it("shows the question over the view and the two ways under it — the same names as the cards", () => {
    render(<Maze node={node} answers={[]} {...handlers()} />);
    expect(screen.getByRole("heading", { level: 1, name: node.question })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "평소 끌리는 쪽으로" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "오늘은 낯선 쪽으로 도전" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "갈피를 못 잡겠어요" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "이전 질문" })).toBeInTheDocument();
    expect(screen.getByText("← 왼쪽 길")).toBeInTheDocument();
    expect(screen.getByText("오른쪽 길 →")).toBeInTheDocument();
  });

  it("the ways rest while walking and wake TAP_GUARD_MS after the arrival; then A is the left way, B the right", () => {
    arriveNow = false;
    const h = handlers();
    const { rerender } = render(<Maze node={node} answers={[]} {...h} />);
    const left = screen.getByRole("button", { name: "평소 끌리는 쪽으로" });
    expect(left).toBeDisabled();
    arriveNow = true;
    rerender(<Maze node={{ ...node }} answers={[]} {...h} />);
    expect(left).toBeDisabled();
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS); });
    expect(left).toBeEnabled();
    fireEvent.click(left);
    fireEvent.click(screen.getByRole("button", { name: "오늘은 낯선 쪽으로 도전" }));
    expect(h.onAnswer.mock.calls.map((c) => c[0])).toEqual(["A", "B"]);
    expect(h.onAnswer.mock.calls[0][1]).toBeGreaterThanOrEqual(TAP_GUARD_MS);
  });

  it("a new crossing forgets the last arrival at once: the ways rest until the walker gets there (review 12-03)", () => {
    const h = handlers();
    const { rerender } = render(<Maze node={node} answers={[]} {...h} />);
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS); });
    expect(screen.getByRole("button", { name: "평소 끌리는 쪽으로" })).toBeEnabled();
    arriveNow = false;
    rerender(<Maze node={{ ...node, id: "branch" }} answers={[{ node: "start", choice: "A" }]} {...h} />);
    expect(screen.getByRole("button", { name: "평소 끌리는 쪽으로" })).toBeDisabled();
    rerender(<Maze node={node} answers={[]} {...h} />);   // back while still walking: the old arrival does not count
    expect(screen.getByRole("button", { name: "평소 끌리는 쪽으로" })).toBeDisabled();
  });

  it("marks the answer given before going back (C-23) and says so to screen readers", () => {
    render(<Maze node={node} answers={[]} previous="B" {...handlers()} />);
    const right = screen.getByRole("button", { name: "오늘은 낯선 쪽으로 도전" });
    expect(right).toHaveAttribute("data-chosen");
    expect(right).toHaveAccessibleDescription("아까 고른 답");
  });

  it("[← 이전 질문] goes back at once, walking or not", () => {
    arriveNow = false;
    const h = handlers();
    render(<Maze node={node} answers={[{ node: "start", choice: "A" }]} {...h} />);
    fireEvent.click(screen.getByRole("button", { name: "이전 질문" }));
    expect(h.onBack).toHaveBeenCalledTimes(1);
  });

  it("the walked path follows the answers: one crossing more per answer", () => {
    render(<Maze node={node} answers={[{ node: "start", choice: "A" }, { node: "branch", choice: "unsure" }]} {...handlers()} />);
    expect(screen.getByTestId("view")).toHaveAttribute("data-steps", "3");
  });

  it("at the end of the path: the room, and its book opens S-04 (named like S-03's cover)", () => {
    const h = handlers();
    render(<Maze node={null} answers={[{ node: "start", choice: "A" }]} {...h} />);
    expect(screen.getByRole("heading", { level: 1, name: ROOM_TITLE })).toBeInTheDocument();
    const book = screen.getByRole("button", { name: OPEN_BOOK });
    expect(book).toHaveTextContent(OPEN_HINT);
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS); });
    fireEvent.click(book);
    expect(h.onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "갈피를 못 잡겠어요" })).toBeNull();
  });
});
