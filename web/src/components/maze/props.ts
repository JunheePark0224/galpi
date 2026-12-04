import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { seeded } from "./textures";
import type { StudyTextures } from "./studyTextures";

/**
 * DESIGN C-37 · C-36 (12-04 3차, mockups/2026-12-04-winter-real): the things of the study and the end room — the owl
 * (owl.svg in the round), trees, presents, candles, garlands, stockings and the red-nosed reindeer. Standard materials
 * (lit as the real things are), glows as additive sprites the bloom picks up.
 */
const rnd = seeded(23);

export const std = (color: THREE.ColorRepresentation, roughness = 0.8, map: THREE.Texture | null = null, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, map, ...extra });
/** A light's own colour, brighter than white so the bloom catches it. */
export const lit = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, p: readonly [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(p[0], p[1], p[2]);
  return m;
}
export const rounded = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);

export function sprite(map: THREE.Texture, color: THREE.ColorRepresentation, size: number, p: readonly [number, number, number], opacity = 1): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(size, size, 1);
  s.position.set(p[0], p[1], p[2]);
  return s;
}

/** A soft dark round on the floor under a thing (no real-time shadows on phones). */
export function blobShadow(t: StudyTextures, w: number, d: number, p: readonly [number, number, number]): THREE.Mesh {
  const m = mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: t.blob, transparent: true, depthWrite: false }), p);
  m.rotation.x = -Math.PI / 2;
  return m;
}

export interface Owl { group: THREE.Group; head: THREE.Group; eyes: THREE.Group[] }

/** 갈피 부엉이 (assets/animals/owl.svg): one round body, cream eye discs, orange beak, two tufts — big shining eyes, rosy cheeks, a red knitted scarf. */
export function buildOwl(t: StudyTextures): Owl {
  const g = new THREE.Group(), head = new THREE.Group();
  const fur = std("#A7876B", 0.95, t.feather("#A7876B", "#8E7058"));
  const cream = std("#F5EEDD", 0.9), beak = std("#E39A4E", 0.6), wingM = std("#8A6A50", 0.95);
  const body = mesh(new THREE.SphereGeometry(0.2, 40, 30), fur, [0, 0.2, 0]); body.scale.set(1, 0.97, 0.9); g.add(body);
  const belly = mesh(new THREE.SphereGeometry(0.14, 30, 20), std("#EFE3CB", 0.95, t.feather("#EFE3CB", "#D9C6A4")), [0, 0.12, 0.1]); belly.scale.set(1, 0.95, 0.55); g.add(belly);
  const eyes: THREE.Group[] = [];
  const pupil = std("#2B2724", 0.12, null, { envMapIntensity: 2 });
  ([-1, 1] as const).forEach((s) => {
    const disc = mesh(new THREE.SphereGeometry(0.078, 30, 20), cream, [s * 0.072, 0.245, 0.135]); disc.scale.set(1, 1, 0.4); head.add(disc);
    const eye = new THREE.Group(); eye.position.set(s * 0.07, 0.245, 0.165);
    eye.add(mesh(new THREE.SphereGeometry(0.047, 28, 20), pupil));
    eye.add(mesh(new THREE.SphereGeometry(0.014, 12, 8), lit(1.4, 1.4, 1.4), [-0.016 * s + 0.008, 0.018, 0.04]));
    eye.add(mesh(new THREE.SphereGeometry(0.007, 10, 8), lit(1.2, 1.2, 1.2), [0.012 * s, -0.016, 0.043]));
    head.add(eye); eyes.push(eye);
    const blush = mesh(new THREE.CircleGeometry(0.028, 24), new THREE.MeshBasicMaterial({ color: "#F29C94", transparent: true, opacity: 0.55 }), [s * 0.125, 0.18, 0.165]);
    blush.rotation.y = s * 0.55; head.add(blush);
    const ear = mesh(new THREE.ConeGeometry(0.04, 0.1, 16), fur, [s * 0.115, 0.39, 0.02]); ear.rotation.z = -s * 0.45; head.add(ear);
    const wing = mesh(new THREE.SphereGeometry(0.1, 20, 14), wingM, [s * 0.185, 0.15, 0]); wing.scale.set(0.38, 0.95, 0.8); wing.rotation.z = s * 0.25; g.add(wing);
    const foot = mesh(new THREE.SphereGeometry(0.032, 14, 10), beak, [s * 0.06, 0.012, 0.12]); foot.scale.set(1.2, 0.5, 1.3); g.add(foot);
  });
  const b = mesh(new THREE.ConeGeometry(0.024, 0.055, 16), beak, [0, 0.19, 0.185]); b.rotation.x = Math.PI * 0.82; head.add(b);
  g.add(head);
  const knit = std("#ffffff", 0.95, t.knit);
  const scarf = mesh(new THREE.TorusGeometry(0.17, 0.034, 12, 40), knit, [0, 0.105, 0]); scarf.rotation.x = Math.PI / 2; scarf.scale.set(1, 0.92, 1); g.add(scarf);
  const tail = mesh(rounded(0.07, 0.17, 0.03, 0.012), knit, [0.075, 0.03, 0.16]); tail.rotation.set(-0.2, 0, 0.25); g.add(tail);
  return { group: g, head, eyes };
}

export interface TreeOptions { h?: number; r?: number; snow?: boolean; lights?: number; ornaments?: number; bookmarks?: number }
export interface Tree { group: THREE.Group; twinkle: THREE.Sprite[] }

const SPINES = ["#A94C60", "#44548F", "#4A7456", "#B8912F", "#7E5595"];

/** A fir: nine needle tiers, 420 branch tips, gold/red/cream balls, bookmarks, a spiral of lights and a star (or snow on every tier). */
export function buildTree(t: StudyTextures, { h = 2.4, r = 0.78, snow = false, lights = 110, ornaments = 44, bookmarks = 10 }: TreeOptions = {}): Tree {
  const g = new THREE.Group(), twinkle: THREE.Sprite[] = [];
  const needle = std("#ffffff", 0.88, t.needle, { side: THREE.DoubleSide });
  const snowM = std("#F4F8FF", 0.7, null, { side: THREE.DoubleSide });
  const tiers = 9, ch = 0.55 * (h / 2.4);
  for (let i = 0; i < tiers; i++) {
    const y = 0.35 + (i / tiers) * (h - 0.45), rad = r * (1 - (y - 0.3) / h) + 0.05;
    const geo = new THREE.ConeGeometry(rad, ch, 32, 3, true);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      if (pos.getY(k) < ch / 2 - 0.01) { const f = 1 + (rnd() - 0.5) * 0.28; pos.setX(k, pos.getX(k) * f); pos.setZ(k, pos.getZ(k) * f); pos.setY(k, pos.getY(k) - rnd() * 0.06); }
    }
    geo.computeVertexNormals();
    g.add(mesh(geo, needle, [0, y + ch / 2 - 0.08, 0]));
    if (snow) g.add(mesh(new THREE.ConeGeometry(rad * 0.9, ch * 0.55, 28, 1, true), snowM, [0, y + ch / 2 + 0.02, 0]));
  }
  const onSurface = (u: number, a: number, out = 0) => {
    const y = 0.35 + u * (h - 0.5), rad = r * (1 - (y - 0.3) / h) + 0.05 + out;
    return new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad);
  };
  const tipGeo = new THREE.ConeGeometry(0.04 * (h / 2.4 + 0.4), 0.16 * (h / 2.4 + 0.2), 6); tipGeo.rotateX(Math.PI / 2);
  const tips = new THREE.InstancedMesh(tipGeo, std("#ffffff", 0.9), 420);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  const greens = ["#1E4029", "#25502F", "#2E5E38", "#173624"].map((c) => new THREE.Color(c)), white = new THREE.Color("#EEF4FF");
  for (let i = 0; i < 420; i++) {
    const a = rnd() * Math.PI * 2;
    e.set(0.5, -a + Math.PI / 2, 0); q.setFromEuler(e); sc.setScalar(0.7 + rnd() * 0.6);
    m4.compose(onSurface(rnd(), a, -0.02), q, sc); tips.setMatrixAt(i, m4);
    tips.setColorAt(i, snow && rnd() < 0.45 ? white : greens[i % 4]);
  }
  g.add(tips);
  const ball = new THREE.SphereGeometry(1, 18, 12);
  const balls = [std("#D9A84A", 0.22, null, { metalness: 1, envMapIntensity: 3 }), std("#A8262E", 0.18, null, { metalness: 0.3, envMapIntensity: 2.5 }), std("#EFE4CF", 0.3, null, { metalness: 0.2, envMapIntensity: 2 })];
  for (let i = 0; i < ornaments; i++) {
    const p = onSurface(0.05 + rnd() * 0.85, rnd() * Math.PI * 2, 0.03);
    const o = mesh(ball, balls[i % 5 < 3 ? 0 : i % 5 === 3 ? 1 : 2], [p.x, p.y, p.z]); o.scale.setScalar(0.04 + rnd() * 0.025); g.add(o);
  }
  const paper = std("#FBF4E4", 0.8);
  for (let i = 0; i < bookmarks; i++) {
    const p = onSurface(0.12 + rnd() * 0.7, rnd() * Math.PI * 2, 0.04);
    const bm = new THREE.Group(); bm.position.copy(p); bm.lookAt(p.x * 3, p.y, p.z * 3);
    bm.add(mesh(new THREE.PlaneGeometry(0.07, 0.16), paper, [0, -0.08, 0]));
    bm.add(mesh(new THREE.PlaneGeometry(0.07, 0.035), std(SPINES[i % SPINES.length], 0.8), [0, -0.015, 0.001]));
    g.add(bm);
  }
  const bulb = new THREE.SphereGeometry(0.016, 8, 6), warm = lit(2.2, 1.6, 0.8), red = lit(2.2, 0.8, 0.4);
  for (let i = 0; i < lights; i++) {
    const u = i / lights, p = onSurface(u * 0.95, u * Math.PI * 2 * 9, 0.02);
    g.add(mesh(bulb, i % 7 === 0 ? red : warm, [p.x, p.y, p.z]));
    const s = sprite(t.glow, new THREE.Color(1, 0.75, 0.4), 0.09, [p.x, p.y, p.z], 0.3); g.add(s); twinkle.push(s);
  }
  if (!snow) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const rr = i % 2 ? 0.055 : 0.13, a = Math.PI / 2 + (i * Math.PI) / 5; if (i) shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 }),
      new THREE.MeshStandardMaterial({ color: "#E8B84A", emissive: "#FFC860", emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3 }), [0, h + 0.05, 0]));
    g.add(sprite(t.glow, new THREE.Color(1, 0.8, 0.45), 0.5, [0, h + 0.1, 0.02], 0.5));
  }
  return { group: g, twinkle };
}

export function present(w: number, h: number, d: number, paper: string, ribbon: string): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(rounded(w, h, d, 0.012), std(paper, 0.55, null, { envMapIntensity: 0.6 }), [0, h / 2, 0]));
  const rib = std(ribbon, 0.35, null, { metalness: 0.4 });
  g.add(mesh(new THREE.BoxGeometry(w + 0.006, h + 0.006, 0.035), rib, [0, h / 2, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.035, h + 0.006, d + 0.006), rib, [0, h / 2, 0]));
  ([-1, 1] as const).forEach((s) => { const loop = mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 20), rib, [s * 0.035, h + 0.03, 0]); loop.rotation.set(0, Math.PI / 2, s * 0.6); loop.scale.set(1, 0.7, 1); g.add(loop); });
  return g;
}

/** A candle with its flame and halo (both sprites — they flicker with the twinkle). */
export function candle(t: StudyTextures, h: number, color: string, p: readonly [number, number, number], glows: THREE.Sprite[]): THREE.Group {
  const g = new THREE.Group(); g.position.set(p[0], p[1], p[2]);
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.048, h, 18), std(color, 0.55, null, { emissive: "#FF9A4A", emissiveIntensity: 0.06 }), [0, h / 2, 0]));
  const f = sprite(t.flame, new THREE.Color(1, 0.8, 0.5), 1, [0, h + 0.05, 0]); f.scale.set(0.045, 0.1, 1); g.add(f);
  const halo = sprite(t.glow, new THREE.Color(1, 0.6, 0.3), 0.22, [0, h + 0.05, 0], 0.3); g.add(halo);
  glows.push(halo);
  return g;
}

/** Leafy garland along `points`, with berries and small lights. */
export function garland(t: StudyTextures, points: THREE.Vector3[], lights: number, berries: number, glows: THREE.Sprite[]): THREE.Group {
  const g = new THREE.Group(), curve = new THREE.CatmullRomCurve3(points);
  const leaf = new THREE.IcosahedronGeometry(1, 0);
  const greens = ["#1E4029", "#25502F", "#2E5E38", "#173624"].map((c) => std(c, 0.85));
  for (let i = 0; i < 120; i++) {
    const p = curve.getPoint(i / 119);
    const m = mesh(leaf, greens[i % 4], [p.x + (rnd() - 0.5) * 0.08, p.y + (rnd() - 0.5) * 0.08, p.z + (rnd() - 0.5) * 0.06]);
    m.scale.set(0.05 + rnd() * 0.03, 0.03, 0.05 + rnd() * 0.03); m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); g.add(m);
  }
  const berry = new THREE.SphereGeometry(0.018, 10, 8), berryM = std("#B01E28", 0.3);
  for (let i = 0; i < berries; i++) { const p = curve.getPoint(rnd()); g.add(mesh(berry, berryM, [p.x, p.y + 0.02, p.z + 0.04])); }
  const bulb = new THREE.SphereGeometry(0.014, 8, 6), bulbM = lit(2.2, 1.5, 0.7);
  for (let i = 0; i < lights; i++) {
    const p = curve.getPoint((i + 0.5) / lights);
    g.add(mesh(bulb, bulbM, [p.x, p.y - 0.03, p.z + 0.05]));
    const s = sprite(t.glow, new THREE.Color(1, 0.72, 0.38), 0.09, [p.x, p.y - 0.03, p.z + 0.06], 0.3); g.add(s); glows.push(s);
  }
  return g;
}

export function bow(color = "#A8202A"): THREE.Group {
  const g = new THREE.Group(), m = std(color, 0.35);
  ([-1, 1] as const).forEach((s) => { const l = mesh(new THREE.TorusGeometry(0.06, 0.02, 10, 24), m, [s * 0.06, 0, 0]); l.scale.set(1, 0.6, 1); g.add(l); });
  return g;
}

export function stocking(t: StudyTextures, p: readonly [number, number, number], flip = false): THREE.Group {
  const s = new THREE.Shape();
  s.moveTo(-0.07, 0); s.lineTo(0.07, 0); s.lineTo(0.07, -0.26); s.quadraticCurveTo(0.08, -0.33, 0.16, -0.34); s.quadraticCurveTo(0.22, -0.36, 0.2, -0.42);
  s.quadraticCurveTo(0.17, -0.47, 0.04, -0.46); s.quadraticCurveTo(-0.08, -0.45, -0.07, -0.33); s.lineTo(-0.07, 0);
  const g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); if (flip) g.scale.x = -1;
  g.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 12 }), std("#ffffff", 0.95, t.knit)));
  g.add(mesh(rounded(0.19, 0.08, 0.09, 0.03), std("#F3E6CC", 1), [0, -0.02, 0.025]));
  return g;
}

/** A box of bookmarks, its lid tipped open (책갈피 구경, C-37 12-04): a red gift box in winter, a wooden box otherwise. */
export function bookmarkBox(winter: boolean): THREE.Group {
  const g = new THREE.Group(), red = winter ? std("#8E1C24", 0.55) : std("#6B4128", 0.6);
  g.add(mesh(rounded(0.42, 0.24, 0.32, 0.012), red, [0, 0.12, 0]));
  if (winter) g.add(mesh(new THREE.BoxGeometry(0.035, 0.245, 0.325), std("#E8C46A", 0.35, null, { metalness: 0.4 }), [0, 0.12, 0]));
  const lid = mesh(rounded(0.45, 0.06, 0.35, 0.012), red, [0, 0.34, -0.22]); lid.rotation.x = -0.9; g.add(lid);
  const paper = std("#FBF4E4", 0.8, null, { side: THREE.DoubleSide });
  SPINES.forEach((c, i) => {
    const bm = new THREE.Group(); bm.position.set(-0.14 + i * 0.07, 0.3, 0.02 - (i % 2) * 0.05); bm.rotation.set(-0.15, 0, (i - 2) * 0.12);
    bm.add(mesh(new THREE.PlaneGeometry(0.055, 0.2), paper));
    bm.add(mesh(new THREE.PlaneGeometry(0.055, 0.05), std(c, 0.8, null, { side: THREE.DoubleSide }), [0, 0.075, 0.002]));
    g.add(bm);
  });
  return g;
}

export interface Reindeer { group: THREE.Group; nose: THREE.Sprite }

/** A reindeer in the snow — a red nose that glows (a plain red-nosed reindeer, no particular character). */
export function buildReindeer(t: StudyTextures): Reindeer {
  const g = new THREE.Group();
  const fur = std("#8A5A3A", 0.95), light = std("#E3D2B5", 0.95), hoof = std("#2A1A10", 0.7), horn = std("#D9C7A3", 0.8);
  const body = mesh(new THREE.CapsuleGeometry(0.26, 0.55, 8, 18), fur, [0, 1.0, 0]); body.rotation.z = Math.PI / 2; g.add(body);
  const belly = mesh(new THREE.SphereGeometry(0.22, 18, 12), light, [0, 0.9, 0]); belly.scale.set(1.6, 0.6, 0.9); g.add(belly);
  ([[0.3, 0.14], [0.3, -0.14], [-0.3, 0.14], [-0.3, -0.14]] as const).forEach(([x, z]) => {
    g.add(mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.78, 10), fur, [x, 0.5, z]));
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10), hoof, [x, 0.08, z]));
  });
  const neck = mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.5, 14), fur, [0.45, 1.28, 0]); neck.rotation.z = -0.65; g.add(neck);
  const collar = mesh(new THREE.TorusGeometry(0.15, 0.03, 10, 28), std("#B3262E", 0.5), [0.38, 1.2, 0]); collar.rotation.set(0, Math.PI / 2, -0.65); g.add(collar);
  g.add(mesh(new THREE.SphereGeometry(0.05, 14, 10), std("#D9A84A", 0.25, null, { metalness: 1, envMapIntensity: 3 }), [0.48, 1.08, 0]));
  const head = mesh(new THREE.SphereGeometry(0.17, 22, 16), fur, [0.66, 1.56, 0]); head.scale.set(1.15, 0.95, 0.9); g.add(head);
  const snout = mesh(new THREE.SphereGeometry(0.11, 18, 12), light, [0.82, 1.5, 0]); snout.scale.set(1.1, 0.85, 0.9); g.add(snout);
  g.add(mesh(new THREE.SphereGeometry(0.055, 18, 12), lit(3.5, 0.35, 0.3), [0.93, 1.53, 0]));
  const nose = sprite(t.glow, new THREE.Color(1, 0.25, 0.2), 0.55, [0.95, 1.53, 0], 0.9); g.add(nose);
  ([-1, 1] as const).forEach((s) => {
    g.add(mesh(new THREE.SphereGeometry(0.026, 12, 8), std("#1A100A", 0.15), [0.74, 1.63, s * 0.11]));
    g.add(mesh(new THREE.SphereGeometry(0.008, 8, 6), lit(1.3, 1.3, 1.3), [0.755, 1.645, s * 0.13]));
    const ear = mesh(new THREE.SphereGeometry(0.06, 12, 8), fur, [0.58, 1.7, s * 0.15]); ear.scale.set(0.5, 1.4, 0.7); ear.rotation.x = s * 0.9; g.add(ear);
    const main = new THREE.CatmullRomCurve3([new THREE.Vector3(0.62, 1.7, s * 0.07), new THREE.Vector3(0.58, 1.92, s * 0.16), new THREE.Vector3(0.48, 2.1, s * 0.26), new THREE.Vector3(0.4, 2.22, s * 0.3)]);
    g.add(mesh(new THREE.TubeGeometry(main, 14, 0.022, 8), horn));
    ([[0.35, [0.68, 2.02, s * 0.2]], [0.7, [0.55, 2.24, s * 0.34]], [0.55, [0.36, 2.06, s * 0.3]]] as const).forEach(([u, end]) => {
      const a = main.getPoint(u), b = new THREE.Vector3(end[0], end[1], end[2]);
      g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.03, 0)), b]), 6, 0.015, 6), horn));
    });
  });
  g.add(mesh(new THREE.SphereGeometry(0.07, 12, 8), light, [-0.5, 1.12, 0]));
  return { group: g, nose };
}

/**
 * C-37 12-04 (mockups/2026-12-04-in-world): the gold line around a thing that is a button — each of its meshes gets a
 * copy pushed out along its normals and drawn from behind (an inverted hull), in a soft gold under the bloom's threshold (12-04: brighter broke into a glare).
 * A few small draws, where a screen-space outline pass drew the whole room twice more each frame. One material for all
 * shells: its opacity breathes.
 */
export function goldShell(thing: THREE.Object3D, material: THREE.Material): THREE.Mesh[] {
  const shells: THREE.Mesh[] = [];
  const meshes: THREE.Mesh[] = [];
  thing.traverse((o) => { if (o instanceof THREE.Mesh && !o.userData.shell) meshes.push(o); });
  meshes.forEach((m) => {
    const s = new THREE.Mesh(m.geometry, material);
    s.userData.shell = true;
    s.renderOrder = -1;
    m.add(s);
    shells.push(s);
  });
  return shells;
}

/** The shells' gold: `width` (m) is how far the line stands out, before each thing's own scale. */
export function shellMaterial(width: number): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.76, 0.36), side: THREE.BackSide, transparent: true, opacity: 0.3, depthWrite: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.shellWidth = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float shellWidth;")
      .replace("#include <begin_vertex>", "vec3 transformed = vec3( position ) + normalize( normal ) * shellWidth;");
  };
  m.customProgramCacheKey = () => "gold-shell";
  return m;
}
