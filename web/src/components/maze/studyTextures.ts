import * as THREE from "three";
import { seeded } from "./textures";

/**
 * DESIGN C-37 · C-36 (12-04 3차, mockups/2026-12-04-winter-real): the richer pictures of the study and the end room, drawn
 * on canvases — brick with its relief, planks, gilt bookshelves, needles, feathers, plaid, knit, frost, the night sky and
 * the aurora, and the soft glow and flame sprites. The maze's corridors keep textures.ts.
 */
export interface StudyTextures {
  glow: THREE.CanvasTexture;
  flame: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  floor: THREE.CanvasTexture;
  shelf: (widthM: number) => THREE.CanvasTexture;
  needle: THREE.CanvasTexture;
  feather: (a: string, b: string) => THREE.CanvasTexture;
  plaid: (base: string, l1: string, l2: string) => THREE.CanvasTexture;
  knit: THREE.CanvasTexture;
  chevron: (lengthM: number) => THREE.CanvasTexture;
  plaster: THREE.CanvasTexture;
  frost: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  aurora: THREE.CanvasTexture;
  blob: THREE.CanvasTexture;
  /** Every texture made so far (the world disposes them). */
  readonly made: THREE.Texture[];
}

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function studyTextures(seed = 7): StudyTextures {
  const rnd = seeded(seed);
  const made: THREE.Texture[] = [];
  const tex = (w: number, h: number, draw: Draw, { repeat = [1, 1] as [number, number], srgb = true } = {}): THREE.CanvasTexture => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (g) draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = 8;
    t.userData.shared = true;   // the kit's: kept for the world's life, never freed with a room (world.drop)
    made.push(t);
    return t;
  };

  const glow = tex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const blob = tex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(0,0,0,.55)"); r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const flame = tex(128, 256, (g) => {
    g.save(); g.translate(64, 200); g.scale(1, 2.4);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 60);
    r.addColorStop(0, "rgba(255,250,220,1)"); r.addColorStop(0.3, "rgba(255,200,90,.95)"); r.addColorStop(0.65, "rgba(255,110,30,.55)"); r.addColorStop(1, "rgba(200,40,0,0)");
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, 60, 0, Math.PI * 2); g.fill(); g.restore();
  });
  const brick = tex(512, 512, (g) => {
    g.fillStyle = "#8C7A68"; g.fillRect(0, 0, 512, 512);
    const cols = ["#8E3F2C", "#7A3424", "#9C4A33", "#6E2E21", "#A4563C", "#83402E"];
    for (let r = 0; r < 16; r++) for (let k = -1; k < 5; k++) {
      const x = k * 128 + (r % 2) * 64 + 3, y = r * 32 + 3;
      g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fillRect(x, y, 122, 26);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.18})`; g.fillRect(x + rnd() * 120, y + rnd() * 24, 2 + rnd() * 6, 2 + rnd() * 3); }
      g.fillStyle = "rgba(255,220,190,.07)"; g.fillRect(x, y, 122, 4);
    }
  }, { repeat: [1.6, 3.2] });
  const brickBump = tex(512, 512, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, 512, 512); g.fillStyle = "#fff";
    for (let r = 0; r < 16; r++) for (let k = -1; k < 5; k++) g.fillRect(k * 128 + (r % 2) * 64 + 4, r * 32 + 4, 120, 24);
  }, { repeat: [1.6, 3.2], srgb: false });
  const floor = tex(512, 1024, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = ["#6B4126", "#5E3820", "#74472A", "#653D23"][i % 4]; g.fillRect(i * 64, 0, 64, 1024);
      for (let k = 0; k < 60; k++) {
        g.strokeStyle = `rgba(30,14,6,${0.08 + rnd() * 0.15})`; g.lineWidth = 1 + rnd(); g.beginPath();
        const x = i * 64 + rnd() * 64; g.moveTo(x, 0);
        for (let y = 0; y <= 1024; y += 64) g.lineTo(x + Math.sin(y * 0.01 + k) * 3, y);
        g.stroke();
      }
      g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(i * 64, 0, 2, 1024); g.fillRect(i * 64, (i * 377) % 1024, 64, 2);
    }
  }, { repeat: [3, 2] });
  // made once per argument: the end room is built again on every visit
  const memo = <A extends unknown[]>(make: (...a: A) => THREE.CanvasTexture) => {
    const seen = new Map<string, THREE.CanvasTexture>();
    return (...a: A) => { const k = a.join("|"); let t = seen.get(k); if (!t) { t = make(...a); seen.set(k, t); } return t; };
  };
  const shelf = memo((widthM: number) => tex(1024, 1024, (g) => {
    g.fillStyle = "#24150C"; g.fillRect(0, 0, 1024, 1024);
    const rowH = 170, pal = ["#7A2E2E", "#2F4A6E", "#3E5F44", "#8C6A2A", "#5A3A6A", "#2A5E62", "#6E3A22", "#3A2E28", "#8E7A5A", "#4A2420"];
    for (let r = 0; r < 6; r++) {
      const top = r * rowH, bottom = top + rowH - 22;
      let x = 6;
      while (x < 1018) {
        if (rnd() < 0.05) { x += 30 + rnd() * 40; continue; }
        const w = 14 + rnd() * 22, h = 100 + rnd() * 42;
        const lg = g.createLinearGradient(x, 0, x + w, 0);
        lg.addColorStop(0, "rgba(0,0,0,.55)"); lg.addColorStop(0.35, "rgba(255,255,255,.08)"); lg.addColorStop(1, "rgba(0,0,0,.5)");
        g.fillStyle = pal[Math.floor(rnd() * pal.length)]; g.fillRect(x, bottom - h, w, h); g.fillStyle = lg; g.fillRect(x, bottom - h, w, h);
        if (rnd() < 0.6) { g.fillStyle = "rgba(214,180,100,.75)"; g.fillRect(x + 2, bottom - h + 10, w - 4, 2); g.fillRect(x + 2, bottom - 14, w - 4, 2); }
        if (rnd() < 0.4) { g.fillStyle = "rgba(230,210,170,.5)"; g.fillRect(x + w * 0.3, bottom - h * 0.65, w * 0.4, h * 0.25); }
        x += w + 1;
      }
      const sh = g.createLinearGradient(0, top, 0, top + 60); sh.addColorStop(0, "rgba(0,0,0,.75)"); sh.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = sh; g.fillRect(0, top, 1024, 60);
      const bd = g.createLinearGradient(0, bottom, 0, bottom + 22); bd.addColorStop(0, "#7A4E30"); bd.addColorStop(0.3, "#5E3A22"); bd.addColorStop(1, "#2E1A0E");
      g.fillStyle = bd; g.fillRect(0, bottom, 1024, 22);
    }
    g.fillStyle = "#3A2214"; g.fillRect(0, 0, 12, 1024); g.fillRect(1012, 0, 12, 1024);
  }, { repeat: [widthM / 2.2, 1] }));
  const needle = tex(256, 256, (g) => {
    g.fillStyle = "#16301F"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      g.strokeStyle = ["#1E4029", "#25502F", "#2E5E38", "#123020", "#3A6B42"][i % 5]; g.lineWidth = 1.4;
      const x = rnd() * 256, y = rnd() * 256, a = Math.PI / 2 + (rnd() - 0.5) * 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke();
    }
  }, { repeat: [3, 2] });
  const feather = memo((a: string, b: string) => tex(256, 256, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = b; g.globalAlpha = 0.5; g.lineWidth = 2;
    for (let r = 0; r < 14; r++) for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(k * 20 + (r % 2) * 10, r * 20, 10, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    g.globalAlpha = 1;
  }, { repeat: [2, 2] }));
  const plaid = memo((base: string, l1: string, l2: string) => tex(256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    g.globalAlpha = 0.55; g.fillStyle = l1;
    for (let i = 0; i < 4; i++) { g.fillRect(i * 64 + 20, 0, 14, 256); g.fillRect(0, i * 64 + 20, 256, 14); }
    g.globalAlpha = 0.6; g.fillStyle = l2;
    for (let i = 0; i < 4; i++) { g.fillRect(i * 64 + 46, 0, 3, 256); g.fillRect(0, i * 64 + 46, 256, 3); }
    g.globalAlpha = 1;
  }, { repeat: [2, 2] }));
  const knit = tex(128, 128, (g) => {
    g.fillStyle = "#B3262E"; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) {
      g.fillStyle = (y / 8) % 6 < 1 ? "#F3E6CC" : "#C8333A";
      g.beginPath(); g.ellipse(x + 2, y + 4, 2.2, 3.6, 0.5, 0, 7); g.ellipse(x + 6, y + 4, 2.2, 3.6, -0.5, 0, 7); g.fill();
    }
  }, { repeat: [4, 1] });
  const chevron = memo((lengthM: number) => tex(128, Math.round(128 * lengthM), (g, w, h) => {
    g.fillStyle = "#7A2A26"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#B8912F"; g.fillRect(6, 0, 4, h); g.fillRect(w - 10, 0, 4, h);
    g.strokeStyle = "rgba(255,205,120,.95)"; g.lineWidth = 9; g.lineCap = "round";
    for (let y = 70; y < h; y += 150) { g.beginPath(); g.moveTo(34, y + 22); g.lineTo(64, y - 8); g.lineTo(94, y + 22); g.stroke(); }
  }));
  const plaster = tex(512, 512, (g) => {
    g.fillStyle = "#6E4A32"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,230,200"},${rnd() * 0.06})`; g.fillRect(rnd() * 512, rnd() * 512, 3, 3); }
  }, { repeat: [0.5, 0.5] });
  const frost = tex(256, 320, (g) => {
    for (const x of [0, 256]) {
      const gr = g.createRadialGradient(x, 320, 0, x, 320, 120);
      gr.addColorStop(0, "rgba(235,245,255,.55)"); gr.addColorStop(1, "rgba(235,245,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 256, 320);
    }
  });
  frost.wrapS = frost.wrapT = THREE.ClampToEdgeWrapping;
  const sky = tex(512, 1024, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 1024);
    gr.addColorStop(0, "#050A1C"); gr.addColorStop(0.55, "#10234A"); gr.addColorStop(0.85, "#2E4A74"); gr.addColorStop(1, "#5A6E92");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 380; i++) { const s = rnd() < 0.08 ? 2.4 : 1.2; g.fillStyle = `rgba(255,255,240,${0.3 + rnd() * 0.7})`; g.fillRect(rnd() * 512, rnd() * 760, s, s); }
  });
  const aurora = tex(512, 256, (g) => {
    for (let x = 0; x < 512; x += 2) {
      const h = 120 + Math.sin(x * 0.02) * 40 + Math.sin(x * 0.057) * 25;
      const gr = g.createLinearGradient(0, 256 - h, 0, 256);
      gr.addColorStop(0, "rgba(140,90,220,0)"); gr.addColorStop(0.35, "rgba(110,160,220,.35)"); gr.addColorStop(0.8, "rgba(90,240,170,.55)"); gr.addColorStop(1, "rgba(90,240,170,0)");
      g.fillStyle = gr; g.fillRect(x, 256 - h, 2, h);
    }
  });
  aurora.wrapT = THREE.ClampToEdgeWrapping;
  return { glow, flame, brick, brickBump, floor, shelf, needle, feather, plaid, knit, chevron, plaster, frost, sky, aurora, blob, made };
}
