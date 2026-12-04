import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.fn();
vi.mock("@/lib/track/client", () => ({ track: (...a: unknown[]) => track(...a) }));
import { START_LABEL, START_NOTE } from "@/components/flow/Home";
import { WinterHome } from "./WinterHome";

const setup = (library = { total: 2003, today: 0 }) => {
  const onStart = vi.fn();
  const pins = createRef<HTMLDivElement>();
  const view = render(<WinterHome onStart={onStart} library={library} pins={pins} />);
  return { onStart, pins, ...view };
};

describe("WinterHome (S-01, PRD F-32, DESIGN C-37)", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.clearAllMocks());

  it("keeps S-01's title, tagline and library count", () => {
    setup({ total: 2003, today: 12 });
    expect(screen.getByRole("heading", { level: 1, name: "갈피" })).toBeInTheDocument();
    expect(screen.getByText("읽을 책, 갈피가 안 잡힐 때")).toBeInTheDocument();
    expect(screen.getByText("2,003")).toBeInTheDocument();
    expect(screen.getByText("오늘 12권이 새로 꽂혔어요")).toBeInTheDocument();
  });

  it("the sign in the doorway is the start button, named as on the plain home", () => {
    const { onStart } = setup();
    const go = screen.getByRole("button", { name: START_LABEL });
    expect(go).toHaveAccessibleDescription(START_NOTE);
    fireEvent.click(go);
    expect(onStart).toHaveBeenCalledWith("home");
  });

  it("hangs four pins for the Stage to move: door, owl, mail, tree — inside the pins host", () => {
    const { pins } = setup();
    const names = [...(pins.current?.querySelectorAll<HTMLElement>("[data-pin]") ?? [])].map((p) => p.dataset.pin);
    expect(names).toEqual(["door", "owl", "mail", "tree"]);
  });

  it("the three notes are tags with their own names; each still opens its sheet", () => {
    setup();
    for (const name of [/^갈피 소식통 — 이번 주에 바뀐 것/, /^갈피 우체통 — 써 보고 느낀 점을 넣어 주세요$/, /^책갈피 구경 — 갈피 운영자의 책갈피함$/]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    }
    expect(track.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(["news_opened", "maker_shelf_opened"]));
    vi.unstubAllGlobals();
  });

  it("the owl's newspaper carries the red 새 소식 stamp, and says so", () => {
    setup();
    expect(screen.getByTestId("news-dot")).toHaveTextContent("새 소식");
    expect(screen.getByRole("button", { name: /새 소식 있음$/ })).toBeInTheDocument();
  });

  // C-37 12-04 (mockups/2026-12-04-in-world): each button is a part of its thing
  it("each note looks like a part of its thing: the owl's newspaper, the letter on the post, the tag on the box", () => {
    setup();
    const kind = (name: RegExp) => screen.getByRole("button", { name }).dataset.kind;
    expect(kind(/^갈피 소식통/)).toBe("news");
    expect(kind(/^갈피 우체통/)).toBe("letter");
    expect(kind(/^책갈피 구경/)).toBe("gift");
    // the visible words are the names alone (the line is in the button's name)
    expect(screen.queryByText("써 보고 느낀 점")).toBeNull();
    expect(screen.getByText("갈피 우체통")).toBeInTheDocument();
  });

  it("the start is a wooden signpost standing on the floor by the carpet; the notes hang where their things are", () => {
    const { pins } = setup();
    const at = (pin: string) => pins.current?.querySelector<HTMLElement>(`[data-pin="${pin}"] > *`)?.dataset;
    expect(at("door")).toMatchObject({ ax: "0.5", ay: "1" });   // the post's foot on its point
    expect(at("owl")).toMatchObject({ ax: "0", ay: "0.5" });    // held out to the owl's right
    expect(at("mail")).toMatchObject({ ax: "0.5", ay: "0.5" });
    expect(at("tree")).toMatchObject({ ax: "0.78", ay: "0" });
    expect(screen.getByRole("button", { name: START_LABEL }).closest("[data-post]")).not.toBeNull();
  });
});
