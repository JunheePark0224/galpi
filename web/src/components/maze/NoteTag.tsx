import styles from "./NoteTag.module.css";

/** What the note is a part of (C-37 12-04, mockups/2026-12-04-in-world): the owl's newspaper, the letter on the mailbox post, the tag on the box of bookmarks. */
export type NoteKind = "news" | "letter" | "gift";

interface Props {
  /** The button's name — the same as the card's (the note keeps its own aria-label). */
  label: string;
  name: string;
  kind: NoteKind;
  /** The red 새 소식 stamp on the newspaper (the news owl's "새 소식 있음"). */
  dot?: boolean;
  onClick: () => void;
}

/**
 * DESIGN C-37 (12-04): the home's notes as parts of their things in the winter study — a small newspaper the owl holds
 * out (소식통), a letter tied to the mailbox post (우체통), a kraft tag on the box of bookmarks (책갈피 구경). 12-10 (mockups/2026-12-10-calm-home):
 * no gold outline or glow — the paper's shape says it can be pressed, a little dimmed into the room's light. Only the look: each note keeps its name, sheet and events.
 */
export function NoteTag({ label, name, kind, dot = false, onClick }: Props) {
  return (
    <button type="button" className={styles.note} data-kind={kind} aria-label={label} onClick={onClick}>
      {kind === "news" && (
        <span className={styles.paper} aria-hidden="true">
          <b>{name}</b><i /><i /><i className={styles.short} />
          {dot && <em className={styles.stamp} data-testid="news-dot">새 소식</em>}
        </span>
      )}
      {kind === "letter" && <span className={styles.env} aria-hidden="true">{name}</span>}
      {kind === "gift" && (
        <span className={styles.gift} aria-hidden="true">
          <span className={styles.twine} />
          <span className={styles.kraft}>{name}</span>
        </span>
      )}
    </button>
  );
}
