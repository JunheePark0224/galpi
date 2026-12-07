"use client";
import { useEffect, useRef, useState } from "react";
import type { Answer, AnswerChoice, QNode } from "@/lib/paths";
import type { Crossing } from "@/lib/maze/layout";
import { HoldButton } from "@/components/flow/HoldButton";
import { BACK, CHOSEN_BEFORE, HOLD_HINT, TAP_GUARD_MS, TAP_HINT, UNSURE } from "@/components/flow/Question";
import { skipGuide } from "@/lib/flow/firstGuide";
import styles from "./Maze.module.css";

/** DESIGN C-36: said in the room at the end of the maze. */
export const ROOM_TITLE = "길 끝에서 책 한 권을 찾았어요";
export const LEFT_WAY = "← 왼쪽 길";
export const RIGHT_WAY = "오른쪽 길 →";
/** The ways' names read out (12-04 user: the buttons show only the way — the answer is on the 3D sign, and in the name). */
const WAY_NAME = { left: "왼쪽 길", right: "오른쪽 길" } as const;
/** The room's book: the same name and words as S-03's closed book (C-01). */
export const OPEN_BOOK = "책 펼치기";
export const OPEN_HINT = "눌러서 펼치기";
/** C-36 (12-04 user): one tap while walking skips the walk — the scene-wide button's name, and its small hint. */
export const SKIP_NAME = "걸음 건너뛰기";
export const SKIP_HINT = "화면을 누르면 바로 가요";
export const SKIP_HINT_AFTER_MS = 600;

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
  /** A tap while walking: the Stage ends the walk at once (12-04). */
  onSkip: () => void;
  /** The crossings of `answers` (Flow gives the same object to the 3D Stage, which walks them). */
  path: readonly Crossing[];
  /** The Stage's last arrival: which path and when. */
  arrival: { path: readonly Crossing[]; at: number } | null;
}

function Way({ side, label, chosen, disabled, onChoose }: { side: "left" | "right"; label: string; chosen: boolean; disabled: boolean; onChoose: () => void }) {
  const noteId = `maze-chosen-${side}`;
  return (
    <button
      type="button" className={styles.way} data-side={side} data-chosen={chosen ? "" : undefined} disabled={disabled} onClick={onChoose}
      aria-label={`${WAY_NAME[side]}: ${label}`} aria-describedby={chosen ? noteId : undefined}
    >
      <span aria-hidden="true">{side === "left" ? LEFT_WAY : RIGHT_WAY}</span>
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
 * S-02 as the bookshelf maze (F-31 · DESIGN C-36, 12-03): the words and buttons over the 3D Stage (Flow) — the question
 * at the top, the two ways (only "← 왼쪽 길" / "오른쪽 길 →", the answers are on the 3D signs) and the hold button at the bottom — the same presses as the cards (C-07, C-08, C-23), so the questions, answers and events stay those of
 * F-03. While the walker walks the buttons rest, and wake TAP_GUARD_MS after the arrival (a double tap's tail never answers). Once the path is over (Flow: the
 * book step) the walker reaches the room, and the book on the desk opens S-04.
 */
export function Maze({ node, answers, previous, onAnswer, onHoldCancel, onBack, onOpen, onSkip, path, arrival }: Props) {
  const key = `${answers.map((a) => a.choice).join(",")}|${node ? node.id : "room"}`;
  // the buttons wake TAP_GUARD_MS after the walker arrives on this very path (an older arrival never counts)
  const here = arrival?.path === path ? arrival : null;
  const [awake, setAwake] = useState<string | null>(null);
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {   // a new crossing (an answer, a step back): asleep until this arrival's guard has passed
    setSeenKey(key);
    setAwake(null);
  }
  const heading = useRef<HTMLHeadingElement>(null);
  const arrived = here !== null && awake === key;
  useEffect(() => {
    if (!here) return;
    heading.current?.focus({ preventScroll: true });
    const t = setTimeout(() => setAwake(key), TAP_GUARD_MS);
    return () => clearTimeout(t);
  }, [here, key]);

  // walking (not yet arrived on this path): one tap anywhere skips; its hint shows once the walk has gone on a little —
  // on the first walk only, once per browser (12-07 user: on every walk it got in the way)
  const walking = here === null;
  const [hintKey, setHintKey] = useState<string | null>(null);
  useEffect(() => {
    if (!walking || skipGuide.hasSeen()) return;
    const t = setTimeout(() => { skipGuide.markSeen(); setHintKey(key); }, SKIP_HINT_AFTER_MS);
    return () => clearTimeout(t);
  }, [walking, key]);

  const elapsed = () => Math.round(performance.now() - (here?.at ?? performance.now()));
  const choose = (choice: "A" | "B") => {
    if (arrived) onAnswer(choice, elapsed());
  };

  return (
    <section className={styles.maze} aria-labelledby="question-text" data-maze="" data-walking={arrived ? undefined : ""}>
      {/* the question on a wooden plaque hung from the ceiling, like the home's title (C-36, 12-03 user: A) */}
      <div className={styles.plaque}>
        <h1 id="question-text" ref={heading} tabIndex={-1} className={styles.question}>{node ? node.question : ROOM_TITLE}</h1>
      </div>
      <div className={styles.gap} />
      {walking && (
        <button type="button" className={styles.skip} aria-label={SKIP_NAME} onClick={onSkip}>
          {hintKey === key && <span className={styles.skipHint} aria-hidden="true">{SKIP_HINT}</span>}
        </button>
      )}
      <button type="button" className={styles.back} onClick={onBack}>
        <span aria-hidden="true">←</span> {BACK}
      </button>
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
        <div className={styles.roomBand}>
          <button type="button" className={styles.open} aria-label={OPEN_BOOK} disabled={!arrived} onClick={onOpen}>{OPEN_HINT}</button>
        </div>
      )}
    </section>
  );
}
