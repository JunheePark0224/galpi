import * as THREE from "three";
import type { StudyTextures } from "./studyTextures";
import { batchGlows, mergeStatic, type Glow } from "./merge";
import { blobShadow, bookmarkBox, bow, buildOwl, buildTree, candle, garland, lit, mesh, present, rounded, sprite, std, stocking, type Owl } from "./props";

/**
 * DESIGN C-37 (F-32, 12-03 · 12-04 3차 mockups/2026-12-04-winter-real · in-world): the study the walk starts in — its front
 * wall (z = FRONT) has the doorway onto the maze's first corridor (x = 0). Left of the door the brick fireplace (fire and
 * embers, a mantel with the owl on two books, candles, stockings, a garland with lights, the wreath), right the tree with
 * gold balls, bookmarks and lights (winter only; otherwise a stand of bookmarks), presents and the box of bookmarks; the
 * mailbox by the hearth, an armchair, a plaid rug, and a red carpet with gold chevrons from the rug through the door.
 * The home's buttons are parts of their things (PINS): the signpost by the carpet, the owl's newspaper, the letter on the
 * mailbox post, the tag on the box of bookmarks.
 */
export const FRONT = 2.6;
const DEPTH = 7.2, WIDTH = 6.4, HEIGHT = 3.3;
const FX = -1.5, DOOR_W = 1.3, DOOR_H = 2.3, TX = 1.3, TZ = FRONT + 0.95;
const MAIL: readonly [number, number] = [-0.75, FRONT + 3.0];
const BOX: readonly [number, number] = [0.3, FRONT + 3.0];

/** Where the home's buttons are (DESIGN C-37 12-04; 4th pass: the mailbox and the box out front either side of the carpet,
 * the signpost alone by the door): the signpost's foot, beside the owl, the mailbox post, the box's tag. */
export const PINS = {
  door: new THREE.Vector3(0.95, 0, FRONT + 0.45),
  owl: new THREE.Vector3(FX + 0.5, 1.72, FRONT + 0.95),
  mail: new THREE.Vector3(MAIL[0], 0.52, MAIL[1] + 0.05),
  tree: new THREE.Vector3(BOX[0] - 0.16, 0.2, BOX[1] + 0.16),
} as const;
export type PinName = keyof typeof PINS;
/** The things that are buttons: outlined in gold while their button is there (C-37 12-04). */
export type Outlined = Exclude<PinName, "door">;

/** The camera at home: in the room, facing the door, a little toward the fireplace. */
export const HOME_AT: readonly [number, number] = [-0.4, FRONT + 5.2];
export const HOME_EYE = 1.5;
export const HOME_PITCH = -0.1;
/** The camera's field of view (world.ts): the halos drawn as points are sized for it. */
export const HOME_FOV = 80;

export interface Flame { sprite: THREE.Sprite; x: number; w: number; h: number; ph: number }

export interface StudyParts {
  group: THREE.Group;
  lights: THREE.Light[];
  flames: Flame[];
  /** Halos of the lights and candles: they breathe. */
  glows: Glow[];
  owl: Owl;
  fire: THREE.PointLight;
  things: Record<Outlined, THREE.Object3D>;
  /** F-32 12-04 4th pass: what a tap on each thing presses (pick.ts) — the things, and unseen shapes over the doorway and the carpet. */
  hits: ReadonlyMap<THREE.Object3D, PinName>;
}

export function buildStudy(t: StudyTextures, winter: boolean): StudyParts {
  const g = new THREE.Group();
  const glows: THREE.Sprite[] = [], flames: Flame[] = [];
  const zc = FRONT + DEPTH / 2;
  const wood = std("#5A3420", 0.6, null, { envMapIntensity: 0.5 });
  const plane = (w: number, h: number, m: THREE.Material, p: readonly [number, number, number]) => mesh(new THREE.PlaneGeometry(w, h), m, p);

  // floor, ceiling and beams, the shelf walls
  const F = plane(WIDTH, DEPTH, std("#ffffff", 0.62, t.floor, { envMapIntensity: 0.4 }), [0, 0, zc]); F.rotation.x = -Math.PI / 2; g.add(F);
  const C = plane(WIDTH, DEPTH, std("#2E1B10", 0.9), [0, HEIGHT, zc]); C.rotation.x = Math.PI / 2; g.add(C);
  const beam = std("#3A2214", 0.8);
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(WIDTH, 0.18, 0.24), beam, [0, HEIGHT - 0.1, FRONT + 0.8 + i * 1.5]));
  ([[-WIDTH / 2, Math.PI / 2], [WIDTH / 2, -Math.PI / 2]] as const).forEach(([x, r]) => {
    const w = plane(DEPTH, HEIGHT, std("#ffffff", 0.85, t.shelf(DEPTH)), [x, HEIGHT / 2, zc]); w.rotation.y = r; g.add(w);
  });
  const back = plane(WIDTH, HEIGHT, std("#ffffff", 0.85, t.shelf(WIDTH)), [0, HEIGHT / 2, FRONT + DEPTH]); back.rotation.y = Math.PI; g.add(back);
  const side = (WIDTH - DOOR_W) / 2;
  ([-1, 1] as const).forEach((s) => g.add(plane(side, HEIGHT, std("#ffffff", 0.85, t.shelf(side)), [s * (DOOR_W / 2 + side / 2), HEIGHT / 2, FRONT])));
  g.add(plane(DOOR_W, HEIGHT - DOOR_H, wood, [0, DOOR_H + (HEIGHT - DOOR_H) / 2, FRONT]));
  ([-1, 1] as const).forEach((s) => g.add(mesh(rounded(0.16, DOOR_H, 0.22, 0.03), wood, [s * (DOOR_W / 2 + 0.08), DOOR_H / 2, FRONT + 0.06])));
  g.add(mesh(rounded(DOOR_W + 0.5, 0.18, 0.28, 0.04), wood, [0, DOOR_H + 0.09, FRONT + 0.07]));

  // the red carpet from the rug through the door, gold chevrons pointing in (C-37 12-04: the way to 갈피 잡으러 가기)
  const runMap = t.chevron(3.6);
  const runner = plane(0.6, 3.6, new THREE.MeshStandardMaterial({ map: runMap, emissiveMap: runMap, emissive: "#FFB860", emissiveIntensity: 0.55, roughness: 0.95 }), [0, 0.012, FRONT + 0.2]);
  runner.rotation.x = -Math.PI / 2; g.add(runner);

  // the fireplace: brick breast, stone surround, mantel, firebox glowing, logs, embers, flames
  g.add(mesh(new THREE.BoxGeometry(1.7, HEIGHT, 0.5), new THREE.MeshStandardMaterial({ map: t.brick, bumpMap: t.brickBump, bumpScale: 2, roughness: 0.92 }), [FX, HEIGHT / 2, FRONT + 0.25]));
  const stone = std("#D8CBB2", 0.75);
  ([-1, 1] as const).forEach((s) => g.add(mesh(rounded(0.2, 1.24, 0.16, 0.02), stone, [FX + s * 0.66, 0.62, FRONT + 0.56])));
  g.add(mesh(rounded(1.5, 0.2, 0.14, 0.02), stone, [FX, 1.16, FRONT + 0.56]));
  g.add(mesh(rounded(1.95, 0.1, 0.46, 0.03), std("#4A2A18", 0.45, null, { envMapIntensity: 0.6 }), [FX, 1.31, FRONT + 0.6]));
  g.add(mesh(new THREE.BoxGeometry(1.12, 0.96, 0.3), std("#0E0704", 1), [FX, 0.48, FRONT + 0.36]));
  g.add(plane(1.1, 0.95, new THREE.MeshStandardMaterial({ map: t.brick, color: "#5A2A1A", roughness: 1, emissive: "#FF6A20", emissiveIntensity: 0.18, emissiveMap: t.brick }), [FX, 0.48, FRONT + 0.52]));
  g.add(mesh(rounded(2.0, 0.1, 0.62, 0.03), stone, [FX, 0.05, FRONT + 0.78]));
  const bark = std("#3E2616", 1);
  ([[-0.2, 0.15, 0.1], [0.18, 0.15, -0.12], [0, 0.27, 0.3]] as const).forEach(([dx, y, ry]) => {
    const l = mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.78, 12), bark, [FX + dx, y, FRONT + 0.68]); l.rotation.set(0, ry, Math.PI / 2); g.add(l);
  });
  const ember = new THREE.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 26; i++) {
    const e = mesh(ember, lit(3 + (i % 5) * 0.4, 0.9, 0.15), [FX + ((i * 0.37) % 1 - 0.5) * 0.8, 0.12 + ((i * 0.53) % 1) * 0.06, FRONT + 0.62 + ((i * 0.71) % 1) * 0.15]);
    e.scale.setScalar(0.02 + ((i * 0.29) % 1) * 0.02); g.add(e);
  }
  for (let i = 0; i < 9; i++) {
    const x = FX + (i - 4) * 0.09;
    const s = sprite(t.flame, new THREE.Color(1, 0.75, 0.45), 1, [x, 0.42, FRONT + 0.7 + (i % 3) * 0.03]);
    g.add(s); flames.push({ sprite: s, x, w: 0.22 + ((i * 0.41) % 1) * 0.12, h: 0.42 + ((i * 0.67) % 1) * 0.3, ph: i * 1.3 });
  }
  g.add(sprite(t.glow, new THREE.Color(1, 0.5, 0.2), 1.1, [FX, 0.45, FRONT + 0.75], 0.3));

  // the mantel: garland and lights, candles on the right, the owl on two books, the wreath upper left, two stockings
  g.add(garland(t, [new THREE.Vector3(FX - 0.98, 1.0, FRONT + 0.84), new THREE.Vector3(FX - 0.9, 1.38, FRONT + 0.82), new THREE.Vector3(FX, 1.4, FRONT + 0.84),
    new THREE.Vector3(FX + 0.9, 1.38, FRONT + 0.82), new THREE.Vector3(FX + 0.98, 1.0, FRONT + 0.84)], winter ? 16 : 0, winter ? 14 : 0, glows));
  ([[0.3, "#9E1E26", 0.78], [0.22, "#B3262E", 0.65], [0.16, "#9E1E26", 0.55], [0.36, "#EFE4CF", 0.3]] as const).forEach(([h, c, dx]) => g.add(candle(t, h, c, [FX + dx, 1.36, FRONT + 0.6], glows)));
  g.add(mesh(rounded(0.46, 0.06, 0.3, 0.01), std("#2F4A6E", 0.7), [FX + 0.05, 1.39, FRONT + 0.62]));
  g.add(mesh(rounded(0.42, 0.06, 0.28, 0.01), std("#7A2E2E", 0.7), [FX + 0.05, 1.45, FRONT + 0.62]));
  const owl = buildOwl(t);
  owl.group.scale.setScalar(2.1); owl.group.position.set(FX + 0.05, 1.48, FRONT + 0.62); owl.group.rotation.y = 0.25; g.add(owl.group);
  ([[-1, 1.24, FRONT + 0.66], [1, 1.24, FRONT + 0.66]] as const).forEach(([s, y, z]) => g.add(stocking(t, [FX + s * 0.64, y, z], s > 0)));
  if (winter) {
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; ring.push(new THREE.Vector3(FX - 0.45 + Math.cos(a) * 0.24, 2.1 + Math.sin(a) * 0.24, FRONT + 0.56)); }
    g.add(garland(t, ring, 10, 10, glows));
    const b = bow(); b.position.set(FX - 0.45, 1.86, FRONT + 0.6); g.add(b);
    // candles on the hearth
    ([[0.34, -1.05, 0.98], [0.24, -0.92, 1.06], [0.16, -1.12, 1.1]] as const).forEach(([h, dx, z]) => g.add(candle(t, h, "#9E1E26", [FX + dx, 0.1, FRONT + z], glows)));
    // garland and lights over the door, bows at its ends
    const arch: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12; arch.push(new THREE.Vector3(-DOOR_W / 2 - 0.3 + u * (DOOR_W + 0.6), DOOR_H + 0.25 - Math.sin(u * Math.PI) * 0.22 + (i === 0 || i === 12 ? -0.4 : 0), FRONT + 0.24)); }
    g.add(garland(t, arch, 18, 12, glows));
    ([-1, 1] as const).forEach((s) => { const d = bow(); d.position.set(s * (DOOR_W / 2 + 0.28), DOOR_H + 0.08, FRONT + 0.3); g.add(d); });
  }

  // the mailbox (우체통) by the hearth
  const mail = new THREE.Group(), red = std("#B3263A", 0.4, null, { envMapIntensity: 0.8 });
  mail.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.75, 14), std("#2E1A0E", 0.6), [0, 0.37, 0]));
  mail.add(mesh(rounded(0.42, 0.34, 0.3, 0.04), red, [0, 0.88, 0]));
  const roof = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 24, 1, false, 0, Math.PI), red, [0, 1.05, 0]); roof.rotation.z = Math.PI / 2; mail.add(roof);
  mail.add(mesh(new THREE.BoxGeometry(0.22, 0.03, 0.012), std("#C9A24A", 0.3, null, { metalness: 1 }), [0, 0.95, 0.152]));
  mail.add(mesh(new THREE.SphereGeometry(0.045, 14, 10), std("#B01E28", 0.3), [0.12, 1.2, 0.05]));
  mail.position.set(MAIL[0], 0, MAIL[1]); mail.rotation.y = 0.25; g.add(mail);
  g.add(blobShadow(t, 0.7, 0.6, [MAIL[0], 0.006, MAIL[1]]));

  // the rug and the armchair
  const rug = mesh(new THREE.CircleGeometry(0.95, 56), std("#ffffff", 0.95, t.plaid("#6E2A26", "#C9A24A", "#2A1A10")), [-0.2, 0.008, FRONT + 1.9]); rug.rotation.x = -Math.PI / 2; g.add(rug);
  const chair = new THREE.Group(), velvet = std("#5E2230", 0.9);
  chair.add(mesh(rounded(0.95, 0.44, 0.9, 0.08), velvet, [0, 0.24, 0]));
  chair.add(mesh(rounded(0.95, 0.95, 0.22, 0.09), velvet, [0, 0.66, 0.36]));
  ([-1, 1] as const).forEach((s) => chair.add(mesh(rounded(0.18, 0.62, 0.9, 0.08), velvet, [s * 0.46, 0.44, 0])));
  chair.add(mesh(rounded(0.6, 0.05, 0.55, 0.02), std("#ffffff", 1, t.plaid("#D9C49A", "#8E3A3A", "#3A2A1A")), [0.05, 0.5, 0.05]));
  chair.position.set(-1.6, 0, FRONT + 3.0); chair.rotation.y = -2.4; g.add(chair);
  g.add(blobShadow(t, 1.4, 1.4, [-1.6, 0.005, FRONT + 3.0]));

  // the tree (winter) or a stand of bookmarks; the box of bookmarks (책갈피 구경) in front of it
  if (winter) {
    const tree = buildTree(t); tree.group.position.set(TX, 0.18, TZ); g.add(tree.group); glows.push(...tree.twinkle);
    g.add(mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.36, 24), std("#8A6A3A", 0.6, null, { metalness: 0.5 }), [TX, 0.18, TZ]));
    const skirt = mesh(new THREE.CircleGeometry(0.9, 48), std("#ffffff", 0.95, t.plaid("#E8DCC4", "#A8262E", "#2E5E38")), [TX, 0.006, TZ]); skirt.rotation.x = -Math.PI / 2; g.add(skirt);
    ([[0.3, 0.24, 0.28, "#8E1C24", "#E8C46A", -0.55, 0.55, 0.3], [0.22, 0.3, 0.22, "#1F4A30", "#E8C46A", -0.2, 0.75, -0.2], [0.34, 0.16, 0.26, "#E9DFC9", "#A8202A", 0.25, 0.62, 0.5],
      [0.18, 0.18, 0.18, "#C9A24A", "#7A1C22", 0.0, 0.95, 0.9], [0.26, 0.2, 0.2, "#2F4A6E", "#E9DFC9", -0.75, 0.85, -0.5]] as const).forEach(([w, h, d, p, r, dx, dz, ry]) => {
      const gift = present(w, h, d, p, r); gift.position.set(TX + dx, 0, TZ + dz); gift.rotation.y = ry; g.add(gift);
    });
  } else {
    const pole = mesh(new THREE.BoxGeometry(0.08, 1.8, 0.08), wood, [TX, 0.9, TZ]); g.add(pole);
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), wood, [TX, 1.75, TZ]));
    const paper = std("#FBF4E4", 0.8);
    ["#A94C60", "#44548F", "#4A7456", "#B8912F", "#7E5595"].forEach((c, i) => {
      g.add(mesh(new THREE.PlaneGeometry(0.12, 0.3), paper, [TX - 0.36 + i * 0.18, 1.52, TZ + 0.04]));
      g.add(mesh(new THREE.PlaneGeometry(0.12, 0.08), std(c, 0.8), [TX - 0.36 + i * 0.18, 1.62, TZ + 0.045]));
    });
  }
  const box = bookmarkBox(winter); box.position.set(BOX[0], 0, BOX[1]); box.rotation.y = 0.35; g.add(box);
  g.add(blobShadow(t, 0.7, 0.6, [BOX[0], 0.007, BOX[1]]));

  // lights: the fire (flickers, and lights the owl above it), the tree or stand, the room — every light in the scene is
  // paid for on every pixel of the maze too (a fixed count, world.ts), so no more than these
  const fire = new THREE.PointLight("#FF8A3A", 6, 8, 1.8); fire.position.set(FX, 0.6, FRONT + 1.1); g.add(fire);
  const treeLight = new THREE.PointLight("#FFC07A", winter ? 2.5 : 1.2, 4, 1.8); treeLight.position.set(TX - 0.3, 1.4, TZ + 0.9); g.add(treeLight);
  const room = new THREE.PointLight("#FFCF8A", 1.6, 9, 1.6); room.position.set(0, 2.7, FRONT + 4.6); g.add(room);
  mergeStatic(g, [owl.group, mail, box]);   // the still things in a few draw calls; the owl moves, the buttons' things are outlined
  const halos = batchGlows(g, glows, HOME_FOV);
  // the doorway and the carpet are [갈피 잡으러 가기] too (12-04 4th pass): unseen shapes over them, added after the merge
  const unseen = new THREE.MeshBasicMaterial({ visible: false });
  const doorway = plane(DOOR_W, DOOR_H, unseen, [0, DOOR_H / 2, FRONT + 0.05]); g.add(doorway);
  const carpet = plane(0.6, 3.6, unseen, [0, 0.02, FRONT + 0.2]); carpet.rotation.x = -Math.PI / 2; g.add(carpet);
  const hits = new Map<THREE.Object3D, PinName>([[owl.group, "owl"], [mail, "mail"], [box, "tree"], [doorway, "door"], [carpet, "door"]]);
  return { group: g, lights: [fire, treeLight, room], flames, glows: halos, owl, fire, things: { owl: owl.group, mail, tree: box }, hits };
}
