import * as THREE from "three";
import type { StudyTextures } from "./studyTextures";
import { batchGlows, mergeStatic } from "./merge";
import { buildReindeer, buildTree, candle, garland, lit, mesh, rounded, sprite, std } from "./props";

/**
 * DESIGN C-36 (F-31, 12-04 3차, mockups/2026-12-04-winter-real ②): the end room — an arched window in the back wall
 * (frame, mullions, frost), red curtains, a garland over it, candles, the found book glowing on the desk with sparkles
 * around it; outside the starry sky, the aurora, the moon, snowy hills, a snowy fir with lights, a red-nosed reindeer,
 * a lit cabin and falling snow. Built in the mockup's frame (window wall at z = 0) and moved so the walker, standing
 * ROOM_GAP before the crossing, is where the mockup's camera was.
 */
const RW = 4.4, RD = 5.2, RH = 3.3, WY = 0.95, WW = 1.7, WH = 2.05;
/** The window wall, in the room group's frame (the walker stands at z = +1.5, the mockup's camera 4.3 from the wall). */
const WALL_Z = -2.8;
const FLAKES = 900, SPARKS = 26;
/** The walker's field of view (world.ts camera). */
const FOV = 80;

export interface RoomLights {
  /** Where the world's two lamps go (room frame): the desk lamp and the book's glow. */
  lamps: readonly { at: THREE.Vector3; intensity: number }[];
  moon: { at: THREE.Vector3; target: THREE.Vector3 };
}

export interface EndRoom {
  group: THREE.Group;
  lights: RoomLights;
  /** Move what moves (s = seconds). */
  update(s: number): void;
}

type V3 = readonly [number, number, number];

function archPath(w: number, bottom: number, height: number): THREE.Path {
  const p = new THREE.Path(), r = w / 2;
  p.moveTo(-r, bottom); p.lineTo(-r, bottom + height - r); p.absarc(0, bottom + height - r, r, Math.PI, 0, true); p.lineTo(r, bottom); p.lineTo(-r, bottom);
  return p;
}

export function buildEndRoom(t: StudyTextures, seed = 11): EndRoom {
  let k = seed;
  const rnd = () => { k = (k * 16807) % 2147483647; return (k - 1) / 2147483646; };
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.z = WALL_Z;
  g.add(inner);
  const add = <T extends THREE.Object3D>(o: T, parent: THREE.Object3D = inner): T => { parent.add(o); return o; };
  const twinkle: THREE.Sprite[] = [], sparks: { s: THREE.Sprite; a: number; r: number; y: number; sp: number }[] = [];

  // the back wall with the arched hole, the frame and mullions, the sill, frost on the glass
  const wall = new THREE.Shape();
  wall.moveTo(-RW / 2, 0); wall.lineTo(RW / 2, 0); wall.lineTo(RW / 2, RH); wall.lineTo(-RW / 2, RH); wall.lineTo(-RW / 2, 0);
  wall.holes.push(archPath(WW, WY, WH));
  add(mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.3, bevelEnabled: false, curveSegments: 24 }), std("#ffffff", 0.95, t.plaster), [0, 0, -0.3]));
  const frame = new THREE.Shape(), fr = WW / 2 + 0.1;
  frame.moveTo(-fr, WY - 0.1); frame.lineTo(-fr, WY + WH - WW / 2); frame.absarc(0, WY + WH - WW / 2, fr, Math.PI, 0, true); frame.lineTo(fr, WY - 0.1); frame.lineTo(-fr, WY - 0.1);
  frame.holes.push(archPath(WW, WY, WH));
  const wood = std("#5A3420", 0.55, null, { envMapIntensity: 0.6 });
  add(mesh(new THREE.ExtrudeGeometry(frame, { depth: 0.08, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, curveSegments: 24 }), wood));
  add(mesh(new THREE.BoxGeometry(0.05, WH, 0.05), wood, [0, WY + WH / 2, -0.12]));
  add(mesh(new THREE.BoxGeometry(WW, 0.05, 0.05), wood, [0, WY + WH - WW / 2, -0.12]));
  add(mesh(rounded(WW + 0.5, 0.08, 0.42, 0.02), wood, [0, WY - 0.04, 0.12]));
  const glassGeo = new THREE.ShapeGeometry(new THREE.Shape(archPath(WW, WY, WH).getPoints(32)), 32);
  const pos = glassGeo.attributes.position, uv = glassGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + WW / 2) / WW, (pos.getY(i) - WY) / WH);
  add(mesh(glassGeo, new THREE.MeshBasicMaterial({ map: t.frost, transparent: true, depthWrite: false }), [0, 0, -0.14]));

  // curtains tied back, a brass rod, a garland with lights over the window
  ([-1, 1] as const).forEach((s) => {
    const geo = new THREE.PlaneGeometry(0.6, 2.9, 20, 16), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), tie = Math.exp(-Math.pow((y + 0.35) / 0.35, 2));
      p.setZ(i, Math.sin(x * 26) * 0.04 * (1 - tie * 0.6)); p.setX(i, x * (1 - tie * 0.55) - s * tie * 0.12);
    }
    geo.computeVertexNormals();
    add(mesh(geo, std("#6A1E26", 0.85, null, { side: THREE.DoubleSide }), [s * (WW / 2 + 0.35), 1.75, 0.2]));
  });
  add(mesh(new THREE.CylinderGeometry(0.025, 0.025, WW + 1.4, 12), std("#C9A24A", 0.3, null, { metalness: 1, envMapIntensity: 2 }), [0, 3.2, 0.2])).rotation.z = Math.PI / 2;
  const top: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; top.push(new THREE.Vector3(Math.cos(a) * (WW / 2 + 0.16), WY + WH - WW / 2 + Math.sin(a) * (WW / 2 + 0.16), 0.12)); }
  add(garland(t, top, 16, 10, twinkle));

  // shelf walls, floor, ceiling, rug
  const zc = RD / 2 - 0.3;
  ([[-RW / 2, Math.PI / 2], [RW / 2, -Math.PI / 2]] as const).forEach(([x, r]) => {
    add(mesh(new THREE.PlaneGeometry(RD, RH), std("#ffffff", 0.85, t.shelf(RD)), [x, RH / 2, zc])).rotation.y = r;
  });
  add(mesh(new THREE.PlaneGeometry(RW, RD), std("#ffffff", 0.6, t.floor, { envMapIntensity: 0.4 }), [0, 0, zc])).rotation.x = -Math.PI / 2;
  add(mesh(new THREE.PlaneGeometry(RW, RD), std("#2E1B10", 0.9), [0, RH, zc])).rotation.x = Math.PI / 2;
  add(mesh(new THREE.CircleGeometry(1.1, 48), std("#ffffff", 0.95, t.plaid("#6E2A26", "#C9A24A", "#2A1A10")), [0, 0.006, 1.6])).rotation.x = -Math.PI / 2;

  // the desk and the found book, glowing, sparkles circling it
  add(mesh(rounded(1.5, 0.08, 0.7, 0.02), wood, [0, 0.8, 1.05]));
  ([[-0.66, 0.78], [0.66, 0.78], [-0.66, 1.32], [0.66, 1.32]] as const).forEach(([x, z]) => add(mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.78, 10), wood, [x, 0.39, z])));
  const book = add(new THREE.Group());
  book.position.set(0, 0.86, 1.08); book.rotation.y = 0.2;
  book.add(mesh(rounded(0.4, 0.075, 0.52, 0.01), std("#6E3A22", 0.55, null, { envMapIntensity: 0.6 })));
  book.add(mesh(new THREE.BoxGeometry(0.37, 0.055, 0.5), std("#F3E8D0", 0.9), [0.012, 0, 0]));
  const brass = std("#D9A84A", 0.25, null, { metalness: 1, envMapIntensity: 3 });
  ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).forEach(([a, b]) => book.add(mesh(new THREE.BoxGeometry(0.05, 0.08, 0.05), brass, [a * 0.18, 0, b * 0.24])));
  const ribbon = mesh(new THREE.PlaneGeometry(0.03, 0.18), std("#A8262E", 0.6, null, { side: THREE.DoubleSide }), [0.06, -0.02, 0.3]);
  ribbon.rotation.x = -1.2;   // the ribbon hangs out of the pages (not the book: Object3D.add returns the parent)
  book.add(ribbon);
  const bookGlow = add(sprite(t.glow, new THREE.Color(1, 0.8, 0.45), 1.0, [0, 1.0, 1.08], 0.5));
  for (let i = 0; i < SPARKS; i++) {
    const s = add(sprite(t.glow, new THREE.Color(1, 0.85, 0.5), 0.05 + rnd() * 0.04, [0, 1, 1], 0.9));
    sparks.push({ s, a: rnd() * 7, r: 0.15 + rnd() * 0.35, y: rnd(), sp: 0.3 + rnd() * 0.5 });
  }
  ([[0.24, "#EFE4CF", -0.55, WY, 0.12], [0.16, "#9E1E26", -0.42, WY, 0.16], [0.3, "#9E1E26", 0.62, 0.84, 1.25]] as const)
    .forEach(([h, c, x, y, z]) => add(candle(t, h, c, [x, y, z], twinkle)));

  // ---- outside: none of it in the corridor's haze (fog: false) ----
  const out = add(new THREE.Group());
  const noFog = (o: THREE.Object3D) => o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.Material | undefined;
    if (m && "fog" in m) (m as THREE.MeshBasicMaterial).fog = false;
  });
  add(mesh(new THREE.PlaneGeometry(70, 46), new THREE.MeshBasicMaterial({ map: t.sky }), [0, 14, -30]), out);
  const aur = add(mesh(new THREE.PlaneGeometry(40, 9), new THREE.MeshBasicMaterial({ map: t.aurora, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), [-2, 10.5, -28]), out);
  aur.rotation.z = -0.12;
  add(sprite(t.glow, new THREE.Color(1, 0.97, 0.88), 2.0, [3.0, 7.6, -22], 1), out);
  add(sprite(t.glow, new THREE.Color(0.7, 0.8, 1), 7, [3.0, 7.6, -22.2], 0.35), out);
  const groundGeo = new THREE.PlaneGeometry(60, 40, 60, 40), gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), y = gp.getY(i);
    gp.setZ(i, Math.sin(x * 0.25) * 0.35 + Math.cos(y * 0.3 + x * 0.1) * 0.3 + (y > 8 ? (y - 8) * 0.12 : 0));
  }
  groundGeo.computeVertexNormals();
  add(mesh(groundGeo, std("#DCE6F4", 0.9), [0, -0.5, -18]), out).rotation.x = -Math.PI / 2;
  const fir = buildTree(t, { h: 3.4, r: 1.15, snow: true, lights: 70, ornaments: 0, bookmarks: 0 });
  fir.group.position.set(-1.25, -0.45, -7.5); out.add(fir.group); twinkle.push(...fir.twinkle);
  ([[-5.5, -14, 0.8], [4.8, -15, 0.7], [-3.4, -18, 0.55], [6.5, -19, 0.6], [1.5, -20, 0.45]] as const).forEach(([x, z, s]) => {
    const f = buildTree(t, { h: 3, r: 1, snow: true, lights: 0, ornaments: 0, bookmarks: 0 });
    f.group.position.set(x, -0.6, z); f.group.scale.setScalar(s); out.add(f.group);
  });
  const deer = buildReindeer(t);
  deer.group.position.set(0.5, -0.1, -5.4); deer.group.rotation.y = -0.5; deer.group.scale.setScalar(0.85); out.add(deer.group);
  const cabin = add(new THREE.Group(), out);
  cabin.position.set(-4.2, -0.4, -16);
  cabin.add(mesh(new THREE.BoxGeometry(1.2, 0.8, 0.9), std("#4A2E1E", 0.9), [0, 0.4, 0]));
  const roof = mesh(new THREE.CylinderGeometry(0.01, 0.8, 0.6, 4, 1), std("#EEF4FF", 0.8), [0, 1.08, 0]); roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 0.85); cabin.add(roof);
  cabin.add(mesh(new THREE.PlaneGeometry(0.22, 0.2), lit(3, 2, 0.9), [0.25, 0.45, 0.46]));
  cabin.add(sprite(t.glow, new THREE.Color(1, 0.7, 0.35), 0.9, [0.25, 0.45, 0.55], 0.6));
  const fp = new Float32Array(FLAKES * 3);
  for (let i = 0; i < FLAKES; i++) { fp[i * 3] = (rnd() - 0.5) * 12; fp[i * 3 + 1] = rnd() * 8 - 0.5; fp[i * 3 + 2] = -1 - rnd() * 14; }
  const snow = add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(fp, 3)),
    new THREE.PointsMaterial({ size: 0.06, map: t.glow, color: "#ffffff", transparent: true, depthWrite: false })), out);
  noFog(out);
  mergeStatic(inner, [aur]);   // the still things in a few draw calls (the aurora's opacity breathes)
  const halos = batchGlows(inner, twinkle, FOV);

  const local = (p: V3) => new THREE.Vector3(p[0], p[1], p[2] + WALL_Z);
  const lights: RoomLights = {
    lamps: [{ at: local([0.6, 1.4, 1.2]), intensity: 6 }, { at: local([0, 1.25, 1.2]), intensity: 2.5 }],
    moon: { at: local([6, 10, -14]), target: local([0, 0, -6]) },
  };

  const update = (s: number) => {
    halos.forEach((w, i) => { w.material.opacity = 0.22 + 0.12 * Math.sin(s * 2.2 + i * 1.7); });
    deer.nose.material.opacity = 0.7 + 0.3 * Math.sin(s * 2.6);
    t.aurora.offset.x = s * 0.01;
    (aur.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.12 * Math.sin(s * 0.5);
    const p = snow.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < FLAKES; i++) {
      let y = p.getY(i) - 0.008 - (i % 5) * 0.001;
      if (y < -0.5) y = 7.5;
      p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(s * 0.8 + i) * 0.002);
    }
    p.needsUpdate = true;
    sparks.forEach(({ s: sp, a, r, y, sp: v }) => {
      const ang = a + s * v;
      sp.position.set(Math.cos(ang) * r, 0.95 + ((y + s * 0.08 * v) % 1) * 0.7, 1.08 + Math.sin(ang) * r * 0.6);
      sp.material.opacity = 0.5 + 0.4 * Math.sin(s * 3 + a);
    });
    bookGlow.material.opacity = 0.42 + 0.1 * Math.sin(s * 1.4);
  };
  return { group: g, lights, update };
}
