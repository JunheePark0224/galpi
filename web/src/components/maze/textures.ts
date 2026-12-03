import * as THREE from "three";

/**
 * DESIGN C-36: the maze's pictures, drawn on canvases — bookshelf walls (spines in the genre tones), a plank floor, the
 * bookmark-shaped signs with an answer, and an animal in a gilt arched frame. No image files except the animal art.
 */
const SPINES = ["#A94C60", "#7E5595", "#44548F", "#3E474C", "#4A7456", "#A0593F", "#7D6337", "#2B7178",
  "#B8912F", "#8E3A3A", "#5E6A2B", "#6B2F5B", "#9E6232", "#3A6684"];

/** A small fixed-seed random, so the shelves look the same every visit. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d") as CanvasRenderingContext2D];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function shelfTexture(seed = 11): THREE.CanvasTexture {
  const rnd = seeded(seed);
  const [c, g] = canvas(512, 512);
  g.fillStyle = "#4A2C1A";
  g.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    const y0 = r * 128 + 10, h = 104;
    let x = 4;
    g.fillStyle = "#3A2214";
    g.fillRect(0, y0, 512, h);
    while (x < 508) {
      const w = 9 + rnd() * 14, top = y0 + 8 + rnd() * 26;
      g.fillStyle = SPINES[Math.floor(rnd() * SPINES.length)];
      g.fillRect(x, top, w, y0 + h - top);
      g.fillStyle = "rgba(255,255,255,.18)";
      g.fillRect(x + 2, top + 10, w - 4, 3);
      g.fillRect(x + 2, y0 + h - 18, w - 4, 2);
      g.fillStyle = "rgba(0,0,0,.18)";
      g.fillRect(x + w - 2, top, 2, y0 + h - top);
      x += w + 1 + (rnd() < 0.08 ? 18 : 0);
    }
    g.fillStyle = "#6B4027";
    g.fillRect(0, y0 + h, 512, 14);
  }
  const t = texture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function floorTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? "#A9835A" : "#A07A52";
    g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = "rgba(0,0,0,.12)";
    g.fillRect(0, i * 32, 256, 2);
    g.fillRect((i * 97) % 256, i * 32, 2, 32);
  }
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Split a label into at most two lines that fit `max` px. */
export function wrapLines(words: string[], fits: (line: string) => boolean): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (!fits(next) && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length > 2 ? [lines[0], lines.slice(1).join(" ")] : lines;
}

/** C-36 sign: a bookmark (swallowtail, stitched line) with "← 왼쪽 길" / "오른쪽 길 →" and the answer. */
export function signTexture(text: string, sub: string, fonts: { batang: string; dodum: string }): THREE.CanvasTexture {
  const [c, g] = canvas(512, 300);
  g.fillStyle = "#FBF7EE";
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(512, 0); g.lineTo(512, 270); g.lineTo(256, 230); g.lineTo(0, 270);
  g.closePath();
  g.fill();
  g.strokeStyle = "#A0593F";
  g.setLineDash([10, 8]);
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(30, 215); g.lineTo(482, 215); g.stroke();
  g.textAlign = "center";
  g.fillStyle = "#7A6048";
  g.font = `28px ${fonts.dodum}`;
  g.fillText(sub, 256, 52);
  g.fillStyle = "#2B2724";
  g.font = `bold 46px ${fonts.batang}`;
  const lines = wrapLines(text.split(" "), (l) => g.measureText(l).width <= 440);
  lines.forEach((l, i) => g.fillText(l, 256, (lines.length > 1 ? 112 : 140) + i * 58));
  return texture(c);
}

const images = new Map<string, Promise<HTMLImageElement>>();
/** Each animal picture is fetched once for the whole maze. */
function image(src: string): Promise<HTMLImageElement> {
  let p = images.get(src);
  if (!p) {
    p = new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = fail;
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}

/** An animal (assets/animals) in an arched window inside a gilt frame — loads by itself, the scene redraws on `onLoad`. */
export function frameTexture(src: string, onLoad: () => void): THREE.CanvasTexture {
  const [c, g] = canvas(256, 320);
  g.fillStyle = "#FBF7EE";
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = "#B8912F";
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 310);
  g.fillStyle = "#EFE4CF";
  g.beginPath(); g.moveTo(30, 290); g.lineTo(30, 130); g.arc(128, 130, 98, Math.PI, 0); g.lineTo(226, 290); g.fill();
  const t = texture(c);
  image(src).then((img) => {
    g.drawImage(img, 38, 70, 180, 180);
    t.needsUpdate = true;
    onLoad();
  }, () => { /* the frame stays an empty arch */ });
  return t;
}
