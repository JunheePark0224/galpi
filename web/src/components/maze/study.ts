import * as THREE from "three";

/**
 * DESIGN C-37 (F-32, 12-03): the study the walk starts in — its front wall (z = FRONT) has the doorway onto the maze's
 * first corridor (x = 0). Left of the door the brick fireplace (fire, mantel with candles, books and the owl), right the
 * tree hung with bookmarks (winter only; otherwise a stand of bookmarks), the red mailbox on the floor, an armchair and a
 * rug. Winter adds the garland and lights over the door, the wreath, and presents (12-03 user: no window over the door — the home's title plaque hangs there).
 */
export const FRONT = 2.6;
const DEPTH = 7.2, WIDTH = 6.4, HEIGHT = 3.3;
const FIRE_X = -1.5, FIRE_W = 1.45, DOOR_W = 1.3, DOOR_H = 2.3, TREE_X = 1.3;
const MAIL: readonly [number, number] = [-0.52, FRONT + 3.1];
const SPINES = ["#A94C60", "#44548F", "#4A7456", "#B8912F", "#7E5595", "#2B7178", "#8E3A3A"];

/** Where the home's buttons hang (DESIGN C-37): the door sign, the owl, the mailbox, the tree (or the bookmark stand). */
export const PINS = {
  door: new THREE.Vector3(0, 1.95, FRONT + 0.02),
  owl: new THREE.Vector3(FIRE_X + 0.38, 2.0, FRONT + 0.66),
  mail: new THREE.Vector3(MAIL[0], 0.86, MAIL[1]),
  tree: new THREE.Vector3(TREE_X - 0.3, 1.05, FRONT + 1.5),
} as const;
export type PinName = keyof typeof PINS;

/** The camera at home: in the room, facing the door. */
export const HOME_AT: readonly [number, number] = [0, FRONT + 5.3];
export const HOME_EYE = 1.5;
export const HOME_PITCH = -0.1;

export interface StudyParts {
  group: THREE.Group;
  lights: THREE.PointLight[];
  flames: THREE.Mesh[];
  twinkle: THREE.Mesh[];
  snow: THREE.Mesh[];
  owl: THREE.Object3D;
  fire: THREE.PointLight;
}

export interface StudyMaterials {
  shelf: (len: number) => THREE.Material;
  floor: (len: number) => THREE.Material;
}

function brickTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  g.fillStyle = "#6E3B2C";
  g.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 16; r++) {
    for (let k = -1; k < 5; k++) {
      g.fillStyle = ["#9A4E3A", "#8A4433", "#A65A43", "#7F3E2F"][(r * 7 + k * 3) & 3];
      g.fillRect(k * 64 + (r % 2) * 32 + 2, r * 16 + 2, 60, 12);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildStudy(mats: StudyMaterials, winter: boolean): StudyParts {
  const g = new THREE.Group();
  const lam = (c: string) => new THREE.MeshLambertMaterial({ color: c });
  const glow = (c: string) => new THREE.MeshBasicMaterial({ color: c });
  const box = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const plane = (w: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  const ball = (r: number, m: THREE.Material) => new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), m);
  const parts = { flames: [] as THREE.Mesh[], twinkle: [] as THREE.Mesh[], snow: [] as THREE.Mesh[] };
  const zc = FRONT + DEPTH / 2;
  const wood = lam("#5A3420"), dark = lam("#3A2214");

  // floor, ceiling and beams, the shelf walls
  const F = plane(WIDTH, DEPTH, mats.floor(DEPTH)); F.rotation.x = -Math.PI / 2; F.position.set(0, 0, zc); g.add(F);
  const C = plane(WIDTH, DEPTH, lam("#4A2C1A")); C.rotation.x = Math.PI / 2; C.position.set(0, HEIGHT, zc); g.add(C);
  for (let i = 0; i < 5; i++) { const b = box(WIDTH, 0.16, 0.22, dark); b.position.set(0, HEIGHT - 0.1, FRONT + 0.8 + i * 1.5); g.add(b); }
  ([[-WIDTH / 2, Math.PI / 2], [WIDTH / 2, -Math.PI / 2]] as const).forEach(([x, r]) => {
    const w = plane(DEPTH, HEIGHT, mats.shelf(DEPTH)); w.position.set(x, HEIGHT / 2, zc); w.rotation.y = r; g.add(w);
  });
  const back = plane(WIDTH, HEIGHT, mats.shelf(WIDTH)); back.position.set(0, HEIGHT / 2, FRONT + DEPTH); back.rotation.y = Math.PI; g.add(back);

  // the front wall: shelves either side of the doorway, the lintel, the frame
  const side = (WIDTH - DOOR_W) / 2;
  [-1, 1].forEach((s) => { const p = plane(side, HEIGHT, mats.shelf(side)); p.position.set(s * (DOOR_W / 2 + side / 2), HEIGHT / 2, FRONT); g.add(p); });
  const lintel = plane(DOOR_W, HEIGHT - DOOR_H, wood); lintel.position.set(0, DOOR_H + (HEIGHT - DOOR_H) / 2, FRONT); g.add(lintel);
  [-1, 1].forEach((s) => { const post = box(0.14, DOOR_H, 0.2, wood); post.position.set(s * (DOOR_W / 2 + 0.07), DOOR_H / 2, FRONT + 0.05); g.add(post); });
  const head = box(DOOR_W + 0.42, 0.16, 0.24, wood); head.position.set(0, DOOR_H + 0.08, FRONT + 0.06); g.add(head);

  // the fireplace
  const fireX = FIRE_X;
  const chim = box(FIRE_W, HEIGHT, 0.5, new THREE.MeshLambertMaterial({ map: brickTexture() })); chim.position.set(fireX, HEIGHT / 2, FRONT + 0.25); g.add(chim);
  const mouth = box(1.0, 0.8, 0.3, glow("#1A0E08")); mouth.position.set(fireX, 0.48, FRONT + 0.38); g.add(mouth);
  const hearth = box(FIRE_W + 0.3, 0.12, 0.5, lam("#4A2C1A")); hearth.position.set(fireX, 0.06, FRONT + 0.65); g.add(hearth);
  const mantel = box(FIRE_W + 0.3, 0.12, 0.62, wood); mantel.position.set(fireX, 1.3, FRONT + 0.55); g.add(mantel);
  ([[-0.18, 0.06], [0.16, 0.1]] as const).forEach(([dx, rot]) => {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 10), wood); log.rotation.z = Math.PI / 2; log.rotation.y = rot; log.position.set(fireX + dx * 0.3, 0.2, FRONT + 0.48); g.add(log);
  });
  ([["#FF8A2B", 0.3, 0.5, -0.12], ["#FFB347", 0.24, 0.42, 0.12], ["#FFE08A", 0.14, 0.3, 0], ["#FF7A1F", 0.18, 0.36, 0.28], ["#FF9A3C", 0.16, 0.32, -0.3]] as const).forEach(([c, r, h, dx]) => {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 }));
    fl.position.set(fireX + dx, 0.2 + h / 2, FRONT + 0.46); fl.userData.h = h; g.add(fl); parts.flames.push(fl);
  });
  [-0.65, 0.68].forEach((dx) => {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 10), lam("#F3E6CC")); candle.position.set(fireX + dx, 1.47, FRONT + 0.6); g.add(candle);
    const flame = ball(0.03, glow("#FFD27A")); flame.position.set(fireX + dx, 1.62, FRONT + 0.6); g.add(flame); parts.twinkle.push(flame);
  });
  ["#8E3A3A", "#44548F", "#4A7456"].forEach((c, i) => { const b = box(0.32, 0.06, 0.22, lam(c)); b.position.set(fireX - 0.35, 1.39 + i * 0.06, FRONT + 0.62); b.rotation.y = i * 0.2; g.add(b); });
  const gbook = box(0.3, 0.42, 0.06, lam("#7A4A2E")); gbook.position.set(fireX - 0.02, 1.57, FRONT + 0.4); gbook.rotation.y = -0.15; g.add(gbook);

  // the owl on the mantel (소식통)
  const owl = new THREE.Group(); const fur = lam("#8A6440"), pale = lam("#E8D6B0");
  const body = ball(0.13, fur); body.scale.set(1, 1.2, 0.9); owl.add(body);
  const belly = ball(0.09, pale); belly.position.set(0, -0.02, 0.07); belly.scale.set(1, 1.2, 0.6); owl.add(belly);
  const headM = ball(0.11, fur); headM.position.y = 0.18; owl.add(headM);
  [-1, 1].forEach((s) => {
    const eye = ball(0.035, pale); eye.position.set(s * 0.045, 0.2, 0.085); owl.add(eye);
    const pupil = ball(0.016, glow("#2A1208")); pupil.position.set(s * 0.045, 0.2, 0.115); owl.add(pupil);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 6), fur); ear.position.set(s * 0.07, 0.3, 0); owl.add(ear);
  });
  owl.scale.setScalar(1.5); owl.position.set(fireX + 0.38, 1.56, FRONT + 0.66); g.add(owl);

  // the mailbox (우체통)
  const mail = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 10), dark); post.position.y = 0.37; mail.add(post);
  const red = lam("#B3263A");
  const mbox = box(0.42, 0.34, 0.3, red); mbox.position.y = 0.88; mail.add(mbox);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 16, 1, false, 0, Math.PI), red); roof.rotation.z = Math.PI / 2; roof.position.y = 1.05; mail.add(roof);
  const slot = box(0.22, 0.03, 0.01, glow("#2A1208")); slot.position.set(0, 0.95, 0.152); mail.add(slot);
  const letter = box(0.2, 0.12, 0.005, lam("#FBF4E4")); letter.position.set(0.02, 1.0, 0.155); letter.rotation.z = 0.1; mail.add(letter);
  mail.position.set(MAIL[0], 0, MAIL[1]); mail.rotation.y = 0.35; g.add(mail);

  // the armchair, blanket and rug
  const chair = new THREE.Group(); const velvet = lam("#6B2F3A");
  const seat = box(0.9, 0.42, 0.85, velvet); seat.position.y = 0.21; chair.add(seat);
  const backr = box(0.9, 0.85, 0.2, velvet); backr.position.set(0, 0.62, 0.35); chair.add(backr);
  [-1, 1].forEach((s) => { const arm = box(0.16, 0.6, 0.85, velvet); arm.position.set(s * 0.45, 0.42, 0); chair.add(arm); });
  chair.position.set(-1.95, 0, FRONT + 2.9); chair.rotation.y = -2.5; g.add(chair);
  const blanket = box(0.6, 0.05, 0.5, lam("#D9C49A")); blanket.position.set(-1.9, 0.45, FRONT + 2.85); blanket.rotation.y = -2.2; g.add(blanket);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40), lam("#7E3B33")); rug.rotation.x = -Math.PI / 2; rug.position.set(-0.2, 0.012, FRONT + 1.9); g.add(rug);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.69, 40), lam("#B8912F")); rim.rotation.x = -Math.PI / 2; rim.position.set(-0.2, 0.014, FRONT + 1.9); g.add(rim);

  const tz = FRONT + 0.95;
  if (winter) {
    // garland and lights over the door, the wreath
    for (let i = 0; i <= 22; i++) {
      const t = i / 22, x = -DOOR_W / 2 - 0.25 + t * (DOOR_W + 0.5), y = DOOR_H + 0.18 - Math.sin(t * Math.PI) * 0.22;
      const leaf = ball(0.09, lam(i % 2 ? "#2F5E3A" : "#3D7148")); leaf.position.set(x, y, FRONT + 0.16); g.add(leaf);
      if (i % 2 === 0) { const b = ball(0.03, glow("#FFD9A0")); b.position.set(x, y - 0.08, FRONT + 0.24); g.add(b); parts.twinkle.push(b); }
    }
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 24), lam("#2F5E3A")); wreath.position.set(fireX, 2.1, FRONT + 0.51); g.add(wreath);
    const bow = ball(0.06, lam("#B3263A")); bow.position.set(fireX, 1.86, FRONT + 0.56); g.add(bow);
    // the tree, hung with bookmarks
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.34, 14), lam("#8E3A3A")); pot.position.set(TREE_X, 0.17, tz); g.add(pot);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.4, 8), wood); trunk.position.set(TREE_X, 0.45, tz); g.add(trunk);
    ([[0.66, 0.9, 0.95], [0.53, 0.8, 1.5], [0.39, 0.7, 2.0], [0.24, 0.55, 2.42]] as const).forEach(([r, h, y], i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), lam(i % 2 ? "#2F5E3A" : "#356B43")); cone.position.set(TREE_X, y, tz); g.add(cone);
    });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), glow("#FFD35A")); star.position.set(TREE_X, 2.78, tz); g.add(star); parts.twinkle.push(star);
    for (let i = 0; i < 38; i++) {
      const y = 0.75 + (i / 38) * 1.75, rad = 0.63 * (1 - (y - 0.6) / 2.2) + 0.03, a = i * 2.39;
      if (Math.sin(a) < -0.2) continue;
      const p = new THREE.Vector3(TREE_X + Math.cos(a) * rad, y, tz + Math.sin(a) * rad);
      if (i % 3 === 0) {
        const bm = plane(0.07, 0.15, lam(i % 2 ? "#F3E3C3" : "#FBF7EE")); bm.position.copy(p); bm.position.z += 0.02;
        bm.lookAt(TREE_X + Math.cos(a) * 3, y, tz + Math.sin(a) * 3); g.add(bm);
        const top = plane(0.07, 0.04, lam(SPINES[i % SPINES.length])); top.position.copy(bm.position); top.position.y += 0.055; top.quaternion.copy(bm.quaternion); top.translateZ(0.002); g.add(top);
      } else if (i % 3 === 1) {
        const o = ball(0.05, lam(["#B3263A", "#D4A23A", "#EFE4CF"][i % 3])); o.position.copy(p); g.add(o);
      } else {
        const l = ball(0.025, glow("#FFE3A0")); l.position.copy(p); g.add(l); parts.twinkle.push(l);
      }
    }
    ([["#B3263A", 0.3], ["#3A6684", 0.24], ["#D4A23A", 0.2]] as const).forEach(([c, s], i) => {
      const gift = box(s, s * 0.8, s, lam(c)); gift.position.set(TREE_X - 0.45 + i * 0.36, s * 0.4, tz + 0.55 + (i % 2) * 0.2); gift.rotation.y = i * 0.5; g.add(gift);
      const rib = box(s + 0.01, 0.03, 0.04, lam("#F3E6CC")); rib.position.copy(gift.position); rib.position.y += s * 0.4; rib.rotation.y = gift.rotation.y; g.add(rib);
    });
  } else {
    // out of season: a wooden stand of bookmarks where the tree stands
    const pole = box(0.08, 1.8, 0.08, wood); pole.position.set(TREE_X, 0.9, tz); g.add(pole);
    const bar = box(0.9, 0.06, 0.06, wood); bar.position.set(TREE_X, 1.75, tz); g.add(bar);
    for (let i = 0; i < 5; i++) {
      const bm = plane(0.12, 0.3, lam("#FBF7EE")); bm.position.set(TREE_X - 0.36 + i * 0.18, 1.52, tz + 0.04); g.add(bm);
      const top = plane(0.12, 0.08, lam(SPINES[i])); top.position.set(TREE_X - 0.36 + i * 0.18, 1.62, tz + 0.045); g.add(top);
    }
  }

  // lights: the fire (flickers), the tree or stand, and the room
  const fire = new THREE.PointLight("#FF9A4A", 7, 7, 1.4); fire.position.set(fireX, 0.7, FRONT + 1.1); g.add(fire);
  const treeLight = new THREE.PointLight("#FFC98A", 2.5, 4, 1.4); treeLight.position.set(TREE_X - 0.4, 1.4, tz + 0.7); g.add(treeLight);
  const room = new THREE.PointLight("#FFD58A", 2, 9, 1.2); room.position.set(0, 2.6, FRONT + 4.5); g.add(room);
  return { group: g, lights: [fire, treeLight, room], flames: parts.flames, twinkle: parts.twinkle, snow: parts.snow, owl, fire };
}
