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

/**
 * A sign's answer in one line if it fits `max` px, else two lines of about the same length (12-04 user: "오늘은 낯선 /
 * 쪽으로 도전", never one word left alone). On a tie the longer line goes first.
 */
export function balanceLines(text: string, width: (line: string) => number, max: number): string[] {
  const words = text.split(" ");
  if (words.length < 2 || width(text) <= max) return [text];
  let best: string[] = [text], bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const w = Math.max(...pair.map(width));
    if (w <= bestW) { bestW = w; best = pair; }
  }
  return best;
}

/** The signs' canvas is drawn at this multiple of its layout size: a phone (2–3× pixels) reads the answers sharp (12-03 user). */
const SIGN_SCALE = 2;

/** C-36 sign (12-04 user, mockups/2026-12-04-fork-signs-2 E안): not bold — a plain sans answer, a red-brown edge and way. */
const SIGN = { edge: "#A0593F", ink: "#1A1612", answer: 60, way: 34, line: 68 } as const;

/**
 * C-36 sign: a bookmark (swallowtail, stitched line, red-brown edge) with "← 왼쪽 길" / "오른쪽 길 →" and the answer. The
 * fonts come in slices by character (unicode-range): a slice this answer needs may still be on its way — then the sign
 * is drawn again once it has come (`onLoad`: the scene redraws), never left in the fallback font (12-04).
 */
export function signTexture(text: string, sub: string, fonts: { batang: string; dodum: string }, onLoad: () => void): THREE.CanvasTexture {
  const [c, g] = canvas(512 * SIGN_SCALE, 300 * SIGN_SCALE);
  const answerFont = `${SIGN.answer}px ${fonts.dodum}`, wayFont = `${SIGN.way}px ${fonts.dodum}`;
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.scale(SIGN_SCALE, SIGN_SCALE);   // drawn in the 512×300 layout below
    const outline = () => {
      g.beginPath();
      g.moveTo(4, 4); g.lineTo(508, 4); g.lineTo(508, 266); g.lineTo(256, 227); g.lineTo(4, 266);
      g.closePath();
    };
    g.fillStyle = "#FBF7EE";
    outline();
    g.fill();
    g.strokeStyle = SIGN.edge;
    g.lineWidth = 8;
    g.lineJoin = "round";
    outline();
    g.stroke();
    g.setLineDash([10, 8]);
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(30, 218); g.lineTo(482, 218); g.stroke();
    g.setLineDash([]);
    g.textAlign = "center";
    g.fillStyle = SIGN.edge;
    g.font = wayFont;
    g.fillText(sub, 256, 50);
    g.fillStyle = SIGN.ink;
    g.font = answerFont;
    const lines = balanceLines(text, (l) => g.measureText(l).width, 456);
    const y0 = (64 + 210) / 2 - ((lines.length - 1) * SIGN.line) / 2 + 21;
    lines.forEach((l, i) => g.fillText(l, 256, y0 + i * SIGN.line));
  };
  draw();
  const t = texture(c);
  const faces = [answerFont, wayFont] as const;
  const fs = typeof document !== "undefined" ? document.fonts : undefined;
  if (fs && !(fs.check(faces[0], text) && fs.check(faces[1], sub))) {
    Promise.all([fs.load(faces[0], text), fs.load(faces[1], sub)]).then(() => {
      draw();
      t.needsUpdate = true;
      onLoad();
    }, () => undefined);
  }
  return t;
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
