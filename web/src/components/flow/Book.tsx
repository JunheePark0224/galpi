"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { LogoMark } from "@/components/Logo";
import { FLIP_PAGE, OPEN_COVER, SHUT_BOOK, SHUT_SETTLE_AFTER_MS, SHUT_SETTLE_MS } from "@/lib/motion";
import styles from "./Book.module.css";

interface Props {
  open: boolean;
  onPress?: () => void;   // S-03 only
  left?: ReactNode;       // inside of the cover once open
  right?: ReactNode;      // right-hand page
  tucked?: ReactNode;     // C-19: bookmark tips tucked into the closed book (CoverPeeks)
  /** S-11 (10-07): the round is over — the right-hand page shuts over the left, showing the back cover. */
  shut?: boolean;
  /** already shut (a resumed round): no animation */
  shutNow?: boolean;
  onShut?: () => void;
  /** what lies on the back cover once shut (S-11: today's bookmarks and the label) */
  backFace?: ReactNode;
  /** F-31 (12-03): opened from the maze's room — the cover swings open on mount instead of already lying open. */
  openOnMount?: boolean;
}

/**
 * C-01 — leather cover over a cream page (CSS 3D: perspective + backface), with a cloth rim around the open spread.
 * Closed, the cover is centred, lifted and zoomed by the scene (--cover-zoom, --cover-lift on the wrapper, a CSS transition
 * with the open-cover timing); on a phone the closed cover is a normal book (1 : 1.45) and the tall pages behind it stay
 * hidden until it opens. Opening swings the cover left around the spine (T-06) while the book settles to full size.
 * Transform and opacity only — no filter, no animated shadow. initial={false}: a resumed flow does not replay it.
 * `shut` (S-11, 10-07): the right half (back board + its page) turns over onto the left around the spine — the opening
 * reversed on the other side, so the back cover faces up — while the book slides to the middle and, like the closed front
 * on S-03, settles to a book's proportions (zoomed on a phone) — only once it is shut (10-08: zooming the open spread
 * sent its tall page off the screen) — then onShut. The back cover holds `backFace`.
 */
export function Book({ open, onPress, left, right, tucked, shut = false, shutNow = false, onShut, backFace, openOnMount = false }: Props) {
  const [settled, setSettled] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(false);
  const onShutLatest = useRef(onShut);
  useEffect(() => { onShutLatest.current = onShut; }, [onShut]);
  useEffect(() => () => clearTimeout(wait.current), []);
  // once per shut: when the turn is nearly flat (timer, SHUT_SETTLE_AFTER_MS) or done (onAnimationComplete), whichever first
  const turned = () => {
    if (done.current) return;
    done.current = true;
    setSettled(true);
    wait.current = setTimeout(() => onShutLatest.current?.(), SHUT_SETTLE_MS);   // the zoom (CSS, below) has landed
  };
  // [다시 뽑기] reuses this book for the next round: open again, it may shut (and settle) once more
  // F-10 (11-19): [다시 뽑기] from the back cover keeps the book open — the back half turns back the way it shut
  const [unshutting, setUnshutting] = useState(false);
  const [wasShut, setWasShut] = useState(shut);
  if (wasShut !== shut) {
    setWasShut(shut);
    if (!shut) {
      setSettled(false);
      setUnshutting(open);
    } else setUnshutting(false);
  }
  useEffect(() => {
    if (!shut || shutNow) return;
    done.current = false;   // a new shut (a round after [다시 뽑기] reuses this book)
    const early = setTimeout(turned, SHUT_SETTLE_AFTER_MS);
    return () => clearTimeout(early);
  }, [shut, shutNow]);   // turned runs once per shut (its own ref)
  const closed = !open || (shut && (settled || shutNow));
  return (
    <div className={styles.zoom} data-closed={closed ? "" : undefined} data-shut={shut ? "" : undefined} data-reopen={unshutting ? "" : undefined}>
      <motion.div
        className={styles.book}
        initial={false}
        animate={{ x: shut ? "25%" : open ? "0%" : "-25%" }}
        transition={shut ? SHUT_BOOK : OPEN_COVER}
      >
        <div className={styles.board} aria-hidden="true" data-under={shut ? "" : undefined} />
        <div className={styles.pageRight} data-under={shut ? "" : undefined}>{right}</div>
        {tucked}
        <motion.div className={styles.cover} initial={openOnMount ? { rotateY: 0 } : false} animate={{ rotateY: open ? -180 : 0 }} transition={OPEN_COVER}>
          <button
            type="button"
            className={styles.front}
            onClick={onPress}
            disabled={!onPress}
            aria-label="책 펼치기"
            aria-hidden={open || undefined}
            tabIndex={open ? -1 : undefined}
          >
            <span className={styles.spine} aria-hidden="true"><span className={styles.spineTitle}>갈피</span></span>
            <span className={styles.frame} aria-hidden="true">
              <span className={styles.plate}>
                <span className={styles.coverTitle}>갈피</span>
                <span className={styles.coverLine}>읽을 책, 갈피가 안 잡힐 때</span>
              </span>
              {/* C-01 tap cue (10-02, 5-friend test: "no sign to tap"): on the cover itself, in the foil mark's place, so a
                  browser bar over the bottom of the screen cannot hide it. The button's name stays "책 펼치기". */}
              {onPress && !open
                ? <span className={styles.tap}><span className={styles.tapHand}>👆</span> 눌러서 펼치기</span>
                : <LogoMark className={styles.coverMark} width={40} />}
            </span>
          </button>
          <div className={styles.back}><div className={styles.pageLeft}>{left}</div></div>
        </motion.div>
        {(shut || unshutting) && (
          <motion.div
            className={styles.backHalf}
            data-back-half=""
            initial={shutNow ? false : { rotateY: 0 }}
            animate={{ rotateY: shut ? -180 : 0 }}
            transition={shut ? SHUT_BOOK : OPEN_COVER}
            onAnimationComplete={() => (shut ? turned() : setUnshutting(false))}
          >
            <div className={styles.backInside} aria-hidden="true"><div className={styles.backPage}><RuledPage /></div></div>
            <div className={styles.backOutside}>
              <span className={styles.backStamp} aria-hidden="true" />
              {backFace}
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}

/** Lined paper. Each new `turn` (> 0) flips one sheet over the page once (T-06 flip-page). */
export function RuledPage({ turn = 0 }: { turn?: number }) {
  return (
    <div className={styles.ruled}>
      {turn > 0 && (
        <motion.div
          key={turn}
          className={styles.sheet}
          aria-hidden="true"
          initial={{ rotateY: 0, opacity: 1 }}
          animate={{ rotateY: -180, opacity: 0 }}
          transition={FLIP_PAGE}
        />
      )}
    </div>
  );
}
