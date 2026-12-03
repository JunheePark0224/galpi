"use client";
import type { RefObject } from "react";
import type { LibraryCount } from "@/lib/books/library";
import { START_LABEL, START_NOTE, type StartSource } from "@/components/flow/Home";
import { Mailbox } from "@/components/feedback/Mailbox";
import { MakerShelf } from "@/components/maker/MakerShelf";
import { NewsOwl } from "@/components/news/NewsOwl";
import styles from "./WinterHome.module.css";

interface Props {
  onStart: (source: StartSource) => void;
  library?: LibraryCount | null;
  /** The pins host: the Stage moves each `data-pin` child onto its thing in the study, every frame. */
  pins: RefObject<HTMLDivElement | null>;
}

const books = (n: number) => `${n.toLocaleString("ko-KR")}권`;
const NOTE_ID = "winter-start-note";

/**
 * S-01 as the winter study (F-32 · DESIGN C-37, 12-03): the title over the 3D room (Stage, behind), and the home's buttons
 * as things in it — the title on a wooden plaque from the beam, the paper sign in the doorway is [갈피 잡으러 가기], paper
 * tags hang on the owl (소식통), the mailbox
 * (우체통) and the tree (책갈피 구경). The same names, sheets and events as the plain S-01 (Home), which shows until the
 * study's first frame is drawn and whenever the 3D view cannot run.
 */
export function WinterHome({ onStart, library = null, pins }: Props) {
  const news = library && library.today > 0 ? `오늘 ${books(library.today)}이 새로 꽂혔어요` : null;
  return (
    <div className={styles.winter} data-winter="">
      <section className={styles.title} data-plaque="">
        <span className={styles.plaqueCords} aria-hidden="true" />
        <h1 className={styles.logo}>갈피</h1>
        <p className={styles.tagline}>읽을 책, 갈피가 안 잡힐 때</p>
        {library && (
          <p className={styles.lib}>
            갈피의 서재 · <b>{library.total.toLocaleString("ko-KR")}</b>권
            {news && <span className={styles.today}>{news}</span>}
          </p>
        )}
      </section>
      <div ref={pins} className={styles.pins}>
        <div className={styles.pin} data-pin="door">
          <div className={styles.at}>
            <div className={styles.sign}>
              <span className={styles.cords} aria-hidden="true" />
              <button type="button" className={styles.go} aria-label={START_LABEL} aria-describedby={NOTE_ID} onClick={() => onStart("home")}>
                <span aria-hidden="true">{START_LABEL}</span>
                <small id={NOTE_ID}>{START_NOTE}</small>
              </button>
            </div>
          </div>
        </div>
        <div className={styles.pin} data-pin="owl">
          <div className={styles.at} data-up=""><NewsOwl look="tag" /></div>
        </div>
        <div className={styles.pin} data-pin="mail">
          <div className={styles.at}><Mailbox look="tag" /></div>
        </div>
        <div className={styles.pin} data-pin="tree">
          <div className={styles.at}><MakerShelf look="tag" onStart={() => onStart("maker_shelf")} /></div>
        </div>
      </div>
    </div>
  );
}
