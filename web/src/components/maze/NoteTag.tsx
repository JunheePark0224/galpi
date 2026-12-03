import styles from "./NoteTag.module.css";

interface Props {
  /** The button's name — the same as the card's (the note keeps its own aria-label). */
  label: string;
  name: string;
  line: string;
  /** The tag hangs above its thing (the owl on the mantel) instead of below. */
  up?: boolean;
  /** The small red dot (the news owl's "새 소식 있음"). */
  dot?: boolean;
  onClick: () => void;
}

/**
 * DESIGN C-37: a small paper tag on a string, hung on a thing in the winter study — the 소식통, 우체통 and 책갈피 구경 in
 * the room. Only the look: each note keeps its name, sheet and events.
 */
export function NoteTag({ label, name, line, up = false, dot = false, onClick }: Props) {
  return (
    <button type="button" className={styles.tag} data-up={up ? "" : undefined} aria-label={label} onClick={onClick}>
      <span className={styles.card} aria-hidden="true">
        {dot && <i className={styles.dot} data-testid="news-dot" />}
        <b className={styles.name}>{name}</b>
        {line}
      </span>
    </button>
  );
}
