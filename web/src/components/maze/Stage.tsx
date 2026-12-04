"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Crossing } from "@/lib/maze/layout";
import { MazeWorld, type Signs } from "./world";
import type { Outlined, PinName } from "./study";
import { tapsThrough } from "./pick";
import styles from "./Stage.module.css";

/** The framed animals hung along the shelves (public/animals, the bookmark art). */
const ANIMALS = ["fox", "owl", "rabbit", "whale", "bear", "cat", "otter", "panda"].map((a) => `/animals/${a}.svg`);
/** [← 이전 질문] and back home: the view fades to paper, then stands at the new place. */
export const BACK_FADE_MS = 350;
/** The home's buttons keep this far from the screen's sides and the footer (CSS px). */
const PIN_EDGE = 6;
/** The home's tags keep this far under the title plaque (CSS px). */
const PLAQUE_GAP = 10;
/** A lost GPU context (a phone tab sent to the background) is rebuilt this many times a visit before the cards take over. */
const REBUILDS = 3;

export interface StageProps {
  /** home: in the study (C-37); maze: at a crossing or in the end room (C-36). */
  mode: "home" | "maze";
  /** The crossings walked so far; the last is the one ahead (or the room). Always at least the first crossing. */
  path: readonly Crossing[];
  /** The signs on the last crossing; null: the end room. At home: the first question's (seen through the door). */
  signs: Signs | null;
  /** Winter decorations in the study (F-32: December to February). */
  winter: boolean;
  /** The walker has arrived where `path` leads in maze mode (only for the newest path). */
  onArrive: (path: readonly Crossing[]) => void;
  /** The study's first frame is drawn (the home can show it). */
  onReady?: () => void;
  /** The 3D view cannot run here: Flow goes back to the cards and the plain home. */
  onBroken: () => void;
  /** The home's buttons: children with `data-pin="door|owl|mail|tree"` are moved onto their things every frame. */
  pins?: RefObject<HTMLElement | null>;
  /** Flow's handle to skip the walk in progress (C-36, 12-04): the Stage fills it while its world lives. */
  skipRef?: RefObject<(() => void) | null>;
}

function fontOf(name: string, fallback: string): string {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  return v ? `${v}, ${fallback}` : fallback;
}

/**
 * DESIGN C-36 · C-37: the one 3D view under the home and the maze (three.js, loaded with next/dynamic by Flow, after
 * S-01 is drawn). It follows `mode` and `path`: home → maze walks through the door; one more crossing walks the answer;
 * any other change (back, home again) fades and stands there. A newer change cuts a walk short; a failure → onBroken.
 */
export default function Stage({ mode, path, signs, winter, onArrive, onReady, onBroken, pins, skipRef }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<MazeWorld | null>(null);
  const shown = useRef<{ mode: StageProps["mode"]; path: readonly Crossing[] } | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ onArrive, onReady, onBroken, signs });
  const [fading, setFading] = useState(false);
  const [ready, setReady] = useState(false);
  // a new canvas and world after a lost context (the old canvas keeps its dead context)
  const [canvasKey, setCanvasKey] = useState(0);
  const rebuilds = useRef(0);
  // the study is in view at its home place: only then do the home's buttons follow their things
  const [homeShown, setHomeShown] = useState(false);
  useEffect(() => { latest.current = { onArrive, onReady, onBroken, signs }; }, [onArrive, onReady, onBroken, signs]);
  useEffect(() => {
    if (!skipRef) return;
    skipRef.current = () => world.current?.skip();
    return () => { skipRef.current = null; };
  }, [skipRef]);

  useEffect(() => {
    let live = true;
    const el = canvas.current;
    const fonts = { batang: fontOf("--font-batang", "serif"), dodum: fontOf("--font-dodum", "sans-serif") };
    // lost (12-03 review): wait until the page is seen again, then a fresh canvas — the cards only if it keeps failing
    let waiting = false;
    const rebuild = () => {
      if (!waiting || document.visibilityState !== "visible") return;
      waiting = false;
      setCanvasKey((k) => k + 1);
    };
    const lost = (e: Event) => {
      e.preventDefault();
      setReady(false);
      setHomeShown(false);
      rebuilds.current += 1;
      if (rebuilds.current > REBUILDS) { latest.current.onBroken(); return; }
      waiting = true;
      rebuild();
    };
    const make = () => {
      if (!live || !el) return;
      try {
        const w = new MazeWorld(el, { fonts, animals: ANIMALS, winter });
        w.resize();
        world.current = w;
        setReady(true);
      } catch {
        latest.current.onBroken();
      }
    };
    Promise.all([document.fonts.load(`bold 46px ${fonts.batang}`), document.fonts.load(`28px ${fonts.dodum}`)]).catch(() => undefined).then(make);
    el?.addEventListener("webglcontextlost", lost);
    document.addEventListener("visibilitychange", rebuild);
    const sized = new ResizeObserver(() => world.current?.resize());
    if (el) sized.observe(el);
    return () => {
      live = false;
      el?.removeEventListener("webglcontextlost", lost);
      document.removeEventListener("visibilitychange", rebuild);
      sized.disconnect();
      world.current?.dispose();
      world.current = null;
      shown.current = null;   // a rebuilt world stands at the current place, no walk
    };
    // the decorations are chosen once per stage; canvasKey: a rebuild after a lost context
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasKey]);

  // follow mode and path
  useEffect(() => {
    const w = world.current;
    if (!ready || !w) return;
    const before = shown.current;
    shown.current = { mode, path };
    w.interrupt();
    const now = shown.current;
    setHomeShown(false);
    // a newer change is already queued (a quick second back, an answer right after a back): this run does nothing
    const stale = () => w.disposed || shown.current !== now;
    const run = async () => {
      if (stale()) return;
      const signsNow = latest.current.signs;
      if (mode === "home") {
        if (before) {
          setFading(true);
          await new Promise((r) => setTimeout(r, BACK_FADE_MS));
          if (stale()) return;
        }
        if (signsNow) w.showHome(path[0], signsNow);
        setFading(false);
        setHomeShown(true);
        latest.current.onReady?.();
        return;
      }
      if (before?.mode === "home" && path.length === 1 && signsNow) {
        await w.walkFromHome(path[0], signsNow);
      } else if (!before) {
        w.show(path, signsNow);
      } else if (path.length === before.path.length + 1 && sameStart(before.path, path)) {
        await w.step(path[path.length - 2], path[path.length - 1], signsNow);
      } else {
        setFading(true);
        await new Promise((r) => setTimeout(r, BACK_FADE_MS));
        if (stale()) return;
        w.show(path, signsNow);
        setFading(false);
      }
      if (!stale()) latest.current.onArrive(path);
    };
    queue.current = queue.current.then(run).catch(() => latest.current.onBroken());
  }, [ready, mode, path]);

  // the home's buttons ride on their things
  useEffect(() => {
    if (!homeShown || !pins) return;
    let raf = 0, asked = -1, lit = "";
    const follow = () => {
      const w = world.current, host = pins.current;
      if (w && host) {
        const at = w.pins();
        const width = host.clientWidth, height = host.clientHeight, top = w.frameTop;
        // a short screen (a phone with the browser's bars): the room steps down under the title plaque, tags and all.
        // A pin's place is top + f·(height − top), f fixed by the scene — so the top that clears the plaque is solved here.
        const plaque = document.querySelector("[data-plaque]")?.getBoundingClientRect().bottom ?? 0;
        let need = 0;
        host.querySelectorAll<HTMLElement>("[data-pin]").forEach((el) => {
          const p = at[el.dataset.pin as keyof typeof at], inner = el.firstElementChild as HTMLElement | null;
          if (!p || height <= top) return;
          const f = (p[1] - top) / (height - top), lift = anchor(inner)[1] * (inner?.offsetHeight ?? 0);
          if (f < 1) need = Math.max(need, (plaque + PLAQUE_GAP + lift - f * height) / (1 - f));
        });
        // C-37 12-04: the things whose buttons are here are outlined in gold (no 책갈피 구경 → no outline on its box)
        const shown = Array.from(host.querySelectorAll<HTMLElement>("[data-pin]"))
          .filter((el) => el.dataset.pin !== "door" && el.querySelector("button"))
          .map((el) => el.dataset.pin as Outlined);
        if (shown.join() !== lit) { lit = shown.join(); w.setOutlined(shown); }
        need = Math.round(need);
        if (Math.abs(need - asked) > 2) { asked = need; w.setHomeTop(need); }
        // the tags stay above the footer's band (C-37: the footer is on its own strip at the bottom)
        const floor = height - (document.querySelector("footer")?.offsetHeight ?? 0) - PIN_EDGE;
        // the door's signpost first, then each note: one that would lie over a button already placed steps down below it
        // (short screens crowd the room), or above it when that would run under the footer
        const placed: Rect[] = [];
        const els = Array.from(host.querySelectorAll<HTMLElement>("[data-pin]"))
          .sort((a, b) => Number(b.dataset.pin === "door") - Number(a.dataset.pin === "door"));
        els.forEach((el) => {
          const p = at[el.dataset.pin as keyof typeof at];
          el.style.visibility = p ? "" : "hidden";
          if (!p) return;
          // the pin's anchor point (data-ax, data-ay) sits on its thing; on a narrow screen the box slides to stay whole
          const inner = el.firstElementChild as HTMLElement | null;
          const box = inner?.offsetWidth ?? 0, tall = inner?.offsetHeight ?? 0, [ax, ay] = anchor(inner);
          // whole pixels keep the notes' text crisp
          const x = Math.round(Math.max(PIN_EDGE, Math.min(p[0] - ax * box, width - box - PIN_EDGE)));   // too wide: the left edge wins
          let y = Math.round(p[1] - ay * tall);
          if (el.dataset.pin !== "door" && box > 0) y = clear({ l: x, r: x + box, t: y, b: y + tall }, placed, floor);
          y = Math.min(y, floor - tall);
          const board = el.dataset.pin === "door" ? inner?.querySelector("button") : null;   // the signpost's board only: a note may pass its post
          placed.push(board ? { l: x + board.offsetLeft, r: x + board.offsetLeft + board.offsetWidth, t: y + board.offsetTop, b: y + board.offsetTop + board.offsetHeight }
            : { l: x, r: x + box, t: y, b: y + tall });
          el.style.transform = `translate(${x}px, ${y}px)`;
        });
      }
      raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(raf);
  }, [homeShown, pins]);

  // F-32 · C-37 (12-04 4th pass, user): a tap on a thing in the room presses its button — the same button, so the same
  // sheet and the same event; a pointer cursor over it. The page lies over the canvas, so taps are read on the document.
  useEffect(() => {
    if (!homeShown || !pins) return;
    const under = (e: MouseEvent): HTMLButtonElement | null => {
      const w = world.current, host = pins.current, c = canvas.current;
      if (!w || !host || !c || !tapsThrough(e.target as Element | null)) return null;
      const r = c.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
      const name: PinName | null = w.pick(e.clientX - r.left, e.clientY - r.top);
      const button = name ? host.querySelector<HTMLButtonElement>(`[data-pin="${name}"] button`) : null;
      return button && !button.disabled ? button : null;
    };
    // a tap counts only if it also began on the open room: a tap that closes a sheet (on its backdrop, gone by the click)
    // or a drag from the plaque's text is not a tap on the room
    let armed = false, moved: PointerEvent | null = null, raf = 0;
    const arm = (e: PointerEvent) => { armed = tapsThrough(e.target as Element | null); };
    const press = (e: MouseEvent) => {
      const button = armed ? under(e) : null;
      armed = false;
      if (!button) return;
      document.body.style.cursor = "";
      button.focus({ preventScroll: true });   // the sheet gives focus back to it on close, as when the button is pressed
      button.click();
    };
    // the pointer cursor over a thing: one look per frame, however fast the mouse moves
    const look = () => { raf = 0; if (moved) document.body.style.cursor = under(moved) ? "pointer" : ""; };
    const hover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      moved = e;
      if (!raf) raf = requestAnimationFrame(look);
    };
    document.addEventListener("pointerdown", arm, true);
    document.addEventListener("click", press);
    document.addEventListener("pointermove", hover);
    return () => {
      document.removeEventListener("pointerdown", arm, true);
      document.removeEventListener("click", press);
      document.removeEventListener("pointermove", hover);
      cancelAnimationFrame(raf);
      document.body.style.cursor = "";
    };
  }, [homeShown, pins]);

  return (
    <div className={styles.stage} data-stage="">
      <canvas key={canvasKey} ref={canvas} className={styles.canvas} aria-hidden="true" />
      <div className={styles.fade} data-on={fading ? "" : undefined} aria-hidden="true" />
    </div>
  );
}

interface Rect { l: number; r: number; t: number; b: number }
const meets = (a: Rect, b: Rect) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const NOTE_GAP = 4;

/** The top of `r` moved off every rect in `placed`: below the one it meets, or above it if below runs past `floor`. */
function clear(r: Rect, placed: readonly Rect[], floor: number): number {
  const tall = r.b - r.t;
  let top = r.t;
  for (let i = 0; i < placed.length; i++) {
    const hit = placed.find((o) => meets({ ...r, t: top, b: top + tall }, o));
    if (!hit) break;
    top = hit.b + NOTE_GAP + tall <= floor ? hit.b + NOTE_GAP : hit.t - NOTE_GAP - tall;
  }
  return top;
}

/** Which point of a pin (0–1 of its width and height) sits on its thing: data-ax / data-ay, the top centre by default. */
function anchor(el: HTMLElement | null): readonly [number, number] {
  return [Number(el?.dataset.ax ?? 0.5), Number(el?.dataset.ay ?? 0)];
}

function sameStart(a: readonly Crossing[], b: readonly Crossing[]): boolean {
  return a.every((c, i) => c.at[0] === b[i].at[0] && c.at[1] === b[i].at[1] && c.heading === b[i].heading);
}
