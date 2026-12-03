"use client";
import { useEffect, useRef, useState } from "react";
import type { Crossing } from "@/lib/maze/layout";
import { MazeWorld, type Signs } from "./world";
import styles from "./Maze.module.css";

/** The framed animals hung along the shelves (public/animals, the bookmark art). */
const ANIMALS = ["fox", "owl", "rabbit", "whale", "bear", "cat", "otter", "panda"].map((a) => `/animals/${a}.svg`);
/** [← 이전 질문]: the view fades to paper, then stands at the crossing before. */
export const BACK_FADE_MS = 350;

export interface MazeViewProps {
  /** The crossings walked so far; the last is the one ahead (or the room). */
  path: readonly Crossing[];
  /** The answers on the last crossing's signs; null: the path is over and the last "crossing" is the end room. */
  signs: Signs | null;
  /** Walk in from the start (a new round) instead of standing there already (a resumed one). */
  walkIn: boolean;
  /** The walker has arrived where `path` leads (only for the newest path — an older walk that ends says nothing). */
  onArrive: (path: readonly Crossing[]) => void;
  /** The 3D view cannot run here (no context, lost context, a failure): Flow goes back to the cards. */
  onBroken: () => void;
}

function fontOf(name: string, fallback: string): string {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  return v ? `${v}, ${fallback}` : fallback;
}

/**
 * DESIGN C-36: the 3D view of the maze (three.js, loaded only here — Maze imports this with next/dynamic). It follows
 * `path`: one more crossing walks the answer; a shorter or other path fades and stands there; the first time it walks in.
 * A newer path cuts a walk in progress short. Any failure hands over to the cards (onBroken).
 */
export default function MazeView({ path, signs, walkIn, onArrive, onBroken }: MazeViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<MazeWorld | null>(null);
  const shown = useRef<readonly Crossing[] | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ onArrive, onBroken });
  const [fading, setFading] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { latest.current = { onArrive, onBroken }; }, [onArrive, onBroken]);

  useEffect(() => {
    let live = true;
    const el = canvas.current;
    const fonts = { batang: fontOf("--font-batang", "serif"), dodum: fontOf("--font-dodum", "sans-serif") };
    const lost = (e: Event) => { e.preventDefault(); latest.current.onBroken(); };
    const make = () => {
      if (!live || !el) return;
      try {
        const w = new MazeWorld(el, { fonts, animals: ANIMALS });
        w.resize();
        world.current = w;
        setReady(true);
      } catch {
        latest.current.onBroken();
      }
    };
    Promise.all([document.fonts.load(`bold 46px ${fonts.batang}`), document.fonts.load(`28px ${fonts.dodum}`)]).catch(() => undefined).then(make);
    el?.addEventListener("webglcontextlost", lost);
    const sized = new ResizeObserver(() => world.current?.resize());
    if (el) sized.observe(el);
    return () => {
      live = false;
      el?.removeEventListener("webglcontextlost", lost);
      sized.disconnect();
      world.current?.dispose();
      world.current = null;
    };
  }, []);

  useEffect(() => {
    const w = world.current;
    if (!ready || !w) return;
    const before = shown.current;
    shown.current = path;
    w.interrupt();   // a walk still going is cut short: this path is the one that counts
    const run = async () => {
      if (w.disposed) return;
      if (!before) {
        if (walkIn && path.length === 1 && signs) await w.walkIn(path[0], signs);
        else w.show(path, signs);
      } else if (path.length === before.length + 1 && sameStart(before, path)) {
        await w.step(path[path.length - 2], path[path.length - 1], signs);
      } else {
        setFading(true);
        await new Promise((r) => setTimeout(r, BACK_FADE_MS));
        if (w.disposed) return;
        w.show(path, signs);
        setFading(false);
      }
      if (!w.disposed && shown.current === path) latest.current.onArrive(path);
    };
    queue.current = queue.current.then(run).catch(() => latest.current.onBroken());
    // signs follow path (the same answer list) — a change of signs alone never moves the walker
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, path]);

  return (
    <>
      <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
      <div className={styles.fade} data-on={fading ? "" : undefined} aria-hidden="true" />
    </>
  );
}

function sameStart(a: readonly Crossing[], b: readonly Crossing[]): boolean {
  return a.every((c, i) => c.at[0] === b[i].at[0] && c.at[1] === b[i].at[1] && c.heading === b[i].heading);
}
