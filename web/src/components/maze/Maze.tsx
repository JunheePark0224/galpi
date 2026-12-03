"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import type { Answer, AnswerChoice, QNode } from "@/lib/paths";
import { crossings } from "@/lib/maze/layout";
import { HoldButton } from "@/components/flow/HoldButton";
import { BACK, CHOSEN_BEFORE, HOLD_HINT, TAP_GUARD_MS, TAP_HINT, UNSURE } from "@/components/flow/Question";
import styles from "./Maze.module.css";

import type { Crossing } from "@/lib/maze/layout";
import type { MazeViewProps } from "./MazeView";

/** If the 3D part cannot be fetched (offline), it says so and Flow goes back to the cards. */
function Unloaded({ onBroken }: MazeViewProps) {
  useEffect(() => onBroken(), [onBroken]);
  return null;
}
/** three.js only on this screen (F-31): the first screens never load it. */
const MazeView = dynamic(() => import("./MazeView").catch(() => ({ default: Unloaded as ComponentType<MazeViewProps> })),
  { ssr: false, loading: () => <div className={styles.loading} aria-hidden="true" /> });

/** DESIGN C-36: said in the room at the end of the maze. */
export const ROOM_TITLE = "길 끝에서 책 한 권을 찾았어요";
export const LEFT_WAY = "← 왼쪽 길";
export const RIGHT_WAY = "오른쪽 길 →";
/** The room's book: the same name and words as S-03's closed book (C-01). */
export const OPEN_BOOK = "책 펼치기";
export const OPEN_HINT = "눌러서 펼치기";

interface Props {
  /** The question at the crossing ahead; null once the path is over (the room). */
  node: QNode | null;
  answers: readonly Answer[];
  /** C-23: the answer this question had before going back. */
  previous?: AnswerChoice;
  onAnswer: (choice: AnswerChoice, elapsedMs: number) => void;
  onHoldCancel: (heldMs: number) => void;
  onBack: () => void;
  onOpen: () => void;
  /** The 3D view cannot run here: back to the cards (Flow). */
  onBroken: () => void;
}

function Way({ side, label, chosen, disabled, onChoose }: { side: "left" | "right"; label: string; chosen: boolean; disabled: boolean; onChoose: () => void }) {
  const noteId = `maze-chosen-${side}`;
  return (
    <button
      type="button" className={styles.way} data-side={side} data-chosen={chosen ? "" : undefined} disabled={disabled} onClick={onChoose}
      {...(chosen ? { "aria-label": label, "aria-describedby": noteId } : {})}
    >
      <small aria-hidden="true">{side === "left" ? LEFT_WAY : RIGHT_WAY}</small>
      <span>{label}</span>
      {chosen && (
        <>
          <span className={styles.check} aria-hidden="true">✓</span>
          <span id={noteId} className={styles.srOnly}>{CHOSEN_BEFORE}</span>
        </>
      )}
    </button>
  );
}

/**
 * S-02 as the bookshelf maze (F-31 · DESIGN C-36, 12-03): the question over the 3D view, the two ways and the hold
 * button under it — the same presses as the cards (C-07, C-08, C-23), so the questions, answers and events stay those of
 * F-03. While the walker walks the buttons rest, and wake TAP_GUARD_MS after the arrival (a double tap's tail never answers). Once the path is over (Flow: the
 * book step) the walker reaches the room, and the book on the desk opens S-04.
 */
export function Maze({ node, answers, previous, onAnswer, onHoldCancel, onBack, onOpen, onBroken }: Props) {
  const choices = useMemo(() => answers.map((a) => a.choice), [answers]);
  const path = useMemo(() => crossings(choices), [choices]);
  const signs = node ? { left: node.a.label, right: node.b.label } : null;
  const [walkIn] = useState(() => answers.length === 0);
  const key = `${choices.join(",")}|${node ? node.id : "room"}`;
  // where the walker stands and since when; the buttons wake TAP_GUARD_MS later, so a press they take always counts.
  // A new key (an answer, a step back) forgets the old arrival at once — the walker is on its way again.
  const [arrival, setArrival] = useState<{ key: string; at: number } | null>(null);
  const [awake, setAwake] = useState<string | null>(null);
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setArrival(null);
    setAwake(null);
  }
  const heading = useRef<HTMLHeadingElement>(null);
  const arrived = arrival?.key === key && awake === key;

  // MazeView reports the path it arrived on; only the path now shown counts
  const onArrive = useCallback((at: readonly Crossing[]) => {
    if (at === path) setArrival({ key, at: performance.now() });
  }, [key, path]);
  useEffect(() => {
    if (arrival?.key !== key) return;
    heading.current?.focus({ preventScroll: true });
    const t = setTimeout(() => setAwake(key), TAP_GUARD_MS);
    return () => clearTimeout(t);
  }, [arrival, key]);

  const elapsed = () => Math.round(performance.now() - (arrival?.at ?? performance.now()));
  const choose = (choice: "A" | "B") => {
    if (arrived) onAnswer(choice, elapsed());
  };

  return (
    <section className={styles.maze} aria-labelledby="question-text" data-walking={arrived ? undefined : ""}>
      <h1 id="question-text" ref={heading} tabIndex={-1} className={styles.question}>{node ? node.question : ROOM_TITLE}</h1>
      <div className={styles.view}>
        <MazeView path={path} signs={signs} walkIn={walkIn} onArrive={onArrive} onBroken={onBroken} />
        <button type="button" className={styles.back} onClick={onBack}>
          <span aria-hidden="true">←</span> {BACK}
        </button>
      </div>
      {node ? (
        <div className={styles.controls}>
          <div className={styles.ways}>
            <Way side="left" label={node.a.label} chosen={previous === "A"} disabled={!arrived} onChoose={() => choose("A")} />
            <Way side="right" label={node.b.label} chosen={previous === "B"} disabled={!arrived} onChoose={() => choose("B")} />
          </div>
          <div className={styles.hold} inert={!arrived}>
            {/* a new hold per crossing (key): a hold begun on one question never answers the next */}
            <HoldButton key={key} label={UNSURE} hint={HOLD_HINT} tapHint={TAP_HINT} chosenNote={previous === "unsure" ? CHOSEN_BEFORE : undefined}
              onHold={() => { if (arrived) onAnswer("unsure", elapsed()); }} onCancel={onHoldCancel} />
          </div>
        </div>
      ) : (
        <button type="button" className={styles.open} aria-label={OPEN_BOOK} disabled={!arrived} onClick={onOpen}>{OPEN_HINT}</button>
      )}
    </section>
  );
}
