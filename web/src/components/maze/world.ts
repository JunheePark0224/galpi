import * as THREE from "three";
import { CONT, HALL_H, HALL_W, START, STUB, ahead, standBefore, turned, yawOf, type Crossing, type Heading, type Vec } from "@/lib/maze/layout";
import { floorTexture, frameTexture, shelfTexture, signTexture } from "./textures";
import { FRONT, HOME_AT, HOME_EYE, HOME_PITCH, PINS, buildStudy, type PinName, type StudyParts } from "./study";

/**
 * DESIGN C-36 (F-31, 12-03): the bookshelf maze in three.js — corridors of bookshelves with framed animals, a crossing
 * per question (pillars, a lantern, the two answer signs, a short corridor each way), the end room (window with snow,
 * the closed book on a desk). The camera walks it at eye height. Only what is near is kept: the way in, the crossing
 * ahead and its three short corridors (or the room). Draws only while something moves.
 */
export interface Signs { left: string; right: string }
export interface WorldOptions { fonts: { batang: string; dodum: string }; animals: readonly string[]; winter: boolean }

/** DESIGN C-36 walking times (보통 속도, 12-03 사용자), ms. */
/** The study at home is drawn at most this often (≈30 fps: the fire and the breathing need no more; phones keep cool). */
const HOME_FRAME_MS = 33;
/** The home's room never gives the plaque more than this share of the screen (a very short screen keeps a usable room). */
const MAX_TOP = 0.45;
/** C-36: the canvas's pixel density at most (phones are 2–3×; 2 keeps the answers sharp, 3 would cost the GPU too much). */
const PIXEL_RATIO = 2;

export const WALK = { in: 1500, into: 700, turn: 560, on: 1800, last: 2300, fromHome: 4200 } as const;
const EYE = 1.55;
const BOB = 0.04;
const ROOM_GAP = 1.5;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export class MazeWorld {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(80, 1, 0.05, 60);
  private kept: THREE.Object3D[] = [];
  private shelf: THREE.CanvasTexture;
  private floor: THREE.CanvasTexture;
  private ceiling = new THREE.MeshLambertMaterial({ color: "#6B4027" });
  private wood = new THREE.MeshLambertMaterial({ color: "#5A3420" });
  private rug = new THREE.MeshLambertMaterial({ color: "#9C4F42" });
  private frames = 0;
  private snow: THREE.Object3D[] = [];
  private book: THREE.Object3D | null = null;
  private busy = 0;
  private gen = 0;          // a newer path cuts the walk in progress short (interrupt)
  private skipping = false; // 12-04: one tap ends the walk in progress at its end (skip)
  private lights: THREE.PointLight[] = [];
  private light = 0;
  private raf = 0;
  private dirty = true;
  private gone = false;
  private study: StudyParts;
  private atHome = false;   // C-37: the room breathes, the fire flickers — drawn at HOME_FRAME_MS, paused under a sheet
  private homeDrawn = 0;
  private homeTop = 0;      // C-37: CSS px at the top the home's room leaves to the title plaque (Stage measures it)
  private viewTop = 0;      // the part of homeTop applied now (eases to 0 on the walk through the door)

  constructor(private canvas: HTMLCanvasElement, private opts: WorldOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIO));
    this.scene.background = new THREE.Color("#B8986F");
    this.scene.fog = new THREE.Fog("#B8986F", 4, 15);
    this.scene.add(new THREE.HemisphereLight("#FFF1D6", "#6B4A30", 2.4));
    // a fixed pair of lamps moved from crossing to crossing: a changing light count would recompile every material
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight("#FFD58A", 0, 7, 1.2);
      this.scene.add(l);
      this.lights.push(l);
    }
    this.shelf = shelfTexture();
    this.floor = floorTexture();
    // the study the walk starts in (C-37): always there, behind the first corridor — its lights keep the light count fixed
    this.study = buildStudy({ shelf: (l) => this.shelfMat(l), floor: (l) => this.floorMat(l) }, opts.winter);
    this.study.lights.forEach((l) => { l.userData.on = l.intensity; });
    this.scene.add(this.study.group);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  get disposed(): boolean { return this.gone; }

  /** C-37: at home in the study, facing the door; the first crossing waits beyond it. */
  showHome(first: Crossing, signs: Signs): void {
    if (this.gone) return;
    this.interrupt();
    this.show([first], signs);
    this.atHome = true;
    this.studyOn(true);
    this.frame(this.homeTop);
    this.setCam(HOME_AT, 0, 0, HOME_PITCH, HOME_EYE);
  }

  /** The top band (CSS px) the view leaves now — 0 in the maze. */
  get frameTop(): number { return Math.min(this.viewTop, this.canvas.clientHeight * MAX_TOP); }

  /**
   * C-37: frame the home's room in the screen below `top` CSS px (the title plaque's place), so on a short screen the room
   * and its tags sit under the plaque instead of behind it. The canvas still fills the screen: the ceiling runs up behind the plaque.
   */
  setHomeTop(top: number): void {
    this.homeTop = Math.max(0, top);
    if (this.atHome && !this.gone) this.frame(this.homeTop);
  }

  /** C-37 → C-36: through the door and down the first corridor to stand before the first crossing. */
  async walkFromHome(first: Crossing, signs: Signs): Promise<void> {
    if (this.gone) return;
    if (!this.atHome) this.showHome(first, signs);
    this.atHome = false;
    this.skipping = false;
    this.studyOn(true);   // seen behind on the way to the door; gone once past it (below)
    const from: Vec = [this.camera.position.x, this.camera.position.z];
    const y0 = this.camera.position.y, p0 = this.camera.rotation.x, yaw0 = this.camera.rotation.y;
    const to = standBefore(first), dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const top0 = this.viewTop;
    await this.animate(WALK.fromHome, (t) => {
      const e = ease(t), early = Math.min(1, t * 2);
      this.frame(top0 * (1 - ease(early)));
      this.setCam([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e], yaw0 * (1 - Math.min(1, t * 2.5)),
        Math.sin(dist * e * 4.2) * BOB * Math.sin(Math.PI * t), p0 + (-0.03 - p0) * early, y0 + (EYE - y0) * early);
    });
    if (!this.atHome) this.studyOn(false);
  }

  /**
   * The study is there only at home and on the walk to its door (12-04 user: a path turning back showed its door frame,
   * garland and tree inside the maze). Its lights stay in the scene at 0 — a changing light count recompiles every material.
   */
  private studyOn(on: boolean): void {
    this.study.group.children.forEach((o) => { if (!(o instanceof THREE.Light)) o.visible = on; });
    this.study.lights.forEach((l) => { l.intensity = on ? (l.userData.on as number) : 0; });
    this.dirty = true;
  }

  /** Where the home's buttons hang on screen now (CSS px in the canvas), or null behind the camera. */
  pins(): Record<PinName, readonly [number, number] | null> {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new THREE.Vector3();
    this.camera.updateMatrixWorld();
    const out = {} as Record<PinName, readonly [number, number] | null>;
    (Object.keys(PINS) as PinName[]).forEach((k) => {
      v.copy(PINS[k]).project(this.camera);
      out[k] = v.z > 1 ? null : [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    });
    return out;
  }

  /** End any walk now (a newer path is coming): its promise resolves at once. */
  interrupt(): void { this.gen++; }

  /** C-36 (12-04): one tap while walking — every part of the walk in progress (turns included) jumps to its end. */
  skip(): void {
    if (!this.busy) return;
    this.skipping = true;
    this.dirty = true;
  }

  /** Put the walker before the last crossing of `path` (or in the room when `signs` is null), no walking. */
  show(path: readonly Crossing[], signs: Signs | null): void {
    if (this.gone) return;
    this.atHome = false;
    this.frame(0);
    this.studyOn(false);
    this.clear();
    this.lights.forEach((l) => { l.intensity = 0; });
    const cur = path[path.length - 1];
    const prev = path[path.length - 2];
    if (prev) this.corridor(ahead(prev.at, cur.heading, HALL_W / 2), cur.heading, STUB + CONT);
    else this.corridor([START[0], FRONT - 0.02], 0, FRONT - 0.02 - (cur.at[1] + HALL_W / 2));   // from the study's door
    this.place(cur, signs);
    const at = standBefore(cur, signs ? undefined : ROOM_GAP);
    this.setCam(at, yawOf(cur.heading));
  }

  /** The first walk in, from the start to before the first crossing. */
  async walkIn(first: Crossing, signs: Signs): Promise<void> {
    this.show([first], signs);
    this.atHome = false;
    this.skipping = false;
    await this.walk(START, standBefore(first), 0, WALK.in);
  }

  /** One answer: into the crossing `from`, turn to `to`'s heading, walk on to before `to` (or into the room). */
  async step(from: Crossing, to: Crossing, signs: Signs | null): Promise<void> {
    if (this.gone) return;
    this.skipping = false;
    const before = this.kept.slice();
    const way = this.corridor(ahead(from.at, to.heading, HALL_W / 2 + STUB), to.heading, CONT);
    const next = this.place(to, signs);
    const gen = this.gen;   // an interrupt ends the whole step, not only the part walking now (the next run redraws)
    const here: Vec = [this.camera.position.x, this.camera.position.z];
    await this.walk(here, from.at, yawOf(from.heading), WALK.into);
    if (gen !== this.gen) return;
    if (to.heading !== from.heading) {
      const t = ((to.heading - from.heading + 4) % 4) === 1 ? 1 : -1;
      await this.turn(from.at, yawOf(from.heading), yawOf(from.heading) - (t * Math.PI) / 2, WALK.turn);
      if (gen !== this.gen) return;
    }
    await this.walk(from.at, standBefore(to, signs ? undefined : ROOM_GAP), yawOf(to.heading), signs ? WALK.on : WALK.last);
    if (gen !== this.gen) return;
    // keep only the way just walked and what lies ahead
    const stubWalked = before.find((o) => o.userData.stub === `${from.at}:${to.heading}`);
    for (const o of before) if (o !== stubWalked) this.drop(o);
    this.kept = [stubWalked, way, ...next].filter((o): o is THREE.Object3D => !!o);
  }

  resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.frame(this.viewTop);
  }

  /** The view as if the screen began `top` px down; the part above it shows more of the room over the same horizon. */
  private frame(top: number): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.viewTop = top;
    if (!w || !h) return;
    const full = h - Math.min(top, h * MAX_TOP);
    this.camera.aspect = w / full;
    if (full < h) this.camera.setViewOffset(w, full, 0, full - h, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  dispose(): void {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.clear();
    [this.shelf, this.floor].forEach((t) => t.dispose());
    [this.ceiling, this.wood, this.rug].forEach((m) => m.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();   // free the GPU context now (mobile Safari caps them), not at garbage collection
  }

  // ---- building ----

  private add<T extends THREE.Object3D>(o: T): T {
    this.scene.add(o);
    this.kept.push(o);
    this.dirty = true;
    return o;
  }

  private drop(o: THREE.Object3D): void {
    this.scene.remove(o);
    o.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.geometry.dispose();
        const m = c.material as THREE.MeshBasicMaterial;
        const shared: THREE.Material[] = [this.ceiling, this.wood, this.rug];
        if (!shared.includes(m)) {
          if (m.map && m.map !== this.shelf && m.map !== this.floor && !m.map.userData.shared) m.map.dispose();
          m.dispose();
        }
      }
    });
    if (o.userData.room) { this.snow = []; this.book = null; }
    this.dirty = true;
  }

  private clear(): void {
    this.kept.forEach((o) => this.drop(o));
    this.kept = [];
  }

  private plane(w: number, h: number, mat: THREE.Material): THREE.Mesh {
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  }

  private shelfMat(len: number): THREE.MeshLambertMaterial {
    const t = this.shelf.clone();
    t.userData.shared = false;
    t.repeat.set(len / 2.4, 1);
    t.needsUpdate = true;
    return new THREE.MeshLambertMaterial({ map: t });
  }

  private floorMat(len: number): THREE.MeshLambertMaterial {
    const t = this.floor.clone();
    t.repeat.set(1, len / 2);
    t.needsUpdate = true;
    return new THREE.MeshLambertMaterial({ map: t });
  }

  /** A corridor from `from` along heading `h`, `len` long: two shelf walls, floor and rug, ceiling, two framed animals. */
  private corridor(from: Vec, h: Heading, len: number): THREE.Group {
    const g = new THREE.Group();
    const mid = ahead(from, h, len / 2);
    g.position.set(mid[0], 0, mid[1]);
    g.rotation.y = yawOf(h);
    const W = HALL_W;
    const L = this.plane(len, HALL_H, this.shelfMat(len)); L.position.set(-W / 2, HALL_H / 2, 0); L.rotation.y = Math.PI / 2; g.add(L);
    const R = this.plane(len, HALL_H, this.shelfMat(len)); R.position.set(W / 2, HALL_H / 2, 0); R.rotation.y = -Math.PI / 2; g.add(R);
    const F = this.plane(W, len, this.floorMat(len)); F.rotation.x = -Math.PI / 2; g.add(F);
    const C = this.plane(W, len, this.ceiling); C.position.y = HALL_H; C.rotation.x = Math.PI / 2; g.add(C);
    const rug = this.plane(0.8, len, this.rug); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.01; g.add(rug);
    if (len >= 2.5) {
      ([[-1, -len / 4], [1, len / 5]] as const).forEach(([side, z]) => {
        const src = this.opts.animals[this.frames++ % this.opts.animals.length];
        const f = this.plane(0.5, 0.62, new THREE.MeshLambertMaterial({ map: frameTexture(src, () => { this.dirty = true; }) }));
        f.position.set(side * (W / 2 - 0.02), 1.55, z);
        f.rotation.y = -side * Math.PI / 2;
        g.add(f);
      });
    }
    return this.add(g);
  }

  /** A crossing and its three short corridors, or — with no signs — the end room. */
  private place(c: Crossing, signs: Signs | null): THREE.Object3D[] {
    if (!signs) return [this.room(c)];
    const out: THREE.Object3D[] = [this.crossing(c, signs)];
    ([-1, 0, 1] as const).forEach((t) => {
      const h = turned(c.heading, t);
      const stub = this.corridor(ahead(c.at, h, HALL_W / 2), h, STUB);
      stub.userData.stub = `${c.at}:${h}`;
      out.push(stub);
    });
    return out;
  }

  private crossing(c: Crossing, signs: Signs): THREE.Group {
    const g = new THREE.Group();
    g.position.set(c.at[0], 0, c.at[1]);
    g.rotation.y = yawOf(c.heading);
    const W = HALL_W;
    const F = this.plane(W, W, this.floorMat(W)); F.rotation.x = -Math.PI / 2; g.add(F);
    const C = this.plane(W, W, this.ceiling); C.position.y = HALL_H; C.rotation.x = Math.PI / 2; g.add(C);
    ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).forEach(([a, b]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, HALL_H, 0.18), this.wood);
      p.position.set((a * W) / 2, HALL_H / 2, (b * W) / 2);
      g.add(p);
    });
    this.lamp(c.at, 2.3, 6);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: "#FFE3A0" }));
    bulb.position.set(0, 2.45, 0);
    g.add(bulb);
    const sign = (text: string, sub: string, x: number, rot: number) => {
      // no fog on the signs (the corridor's haze greyed the ink) and the sharpest filtering the GPU has, seen at an angle
      const map = signTexture(text, sub, this.opts.fonts, () => { this.dirty = true; });
      map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      const s = this.plane(1.18, 0.7, new THREE.MeshBasicMaterial({ map, transparent: true, fog: false }));
      s.position.set(x, 1.72, 0.35);
      s.rotation.y = rot;
      g.add(s);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.45), this.wood);
      cord.position.set(x, 2.31, 0.35);
      g.add(cord);
    };
    // 12-04 user: bigger, turned less aside — the answers are read here (the buttons below say only the way)
    sign(signs.left, "← 왼쪽 길", -0.62, 0.38);
    sign(signs.right, "오른쪽 길 →", 0.62, -0.38);
    return this.add(g);
  }

  private room(c: Crossing): THREE.Group {
    const g = new THREE.Group();
    g.userData.room = true;
    g.position.set(c.at[0], 0, c.at[1]);
    g.rotation.y = yawOf(c.heading);
    const F = this.plane(4, 4, this.floorMat(4)); F.rotation.x = -Math.PI / 2; F.position.z = 0.4; g.add(F);
    const back = this.plane(4, HALL_H, new THREE.MeshLambertMaterial({ color: "#EFE4CF" })); back.position.set(0, HALL_H / 2, -1.6); g.add(back);
    ([[-2, Math.PI / 2], [2, -Math.PI / 2]] as const).forEach(([x, r]) => {
      const w = this.plane(4, HALL_H, this.shelfMat(4)); w.position.set(x, HALL_H / 2, 0.4); w.rotation.y = r; g.add(w);
    });
    const ceil = this.plane(4, 4, this.ceiling); ceil.position.set(0, HALL_H, 0.4); ceil.rotation.x = Math.PI / 2; g.add(ceil);
    const win = this.plane(1.1, 1.2, new THREE.MeshBasicMaterial({ color: "#B9CCDA" })); win.position.set(0, 1.75, -1.58); g.add(win);
    const flake = new THREE.SphereGeometry(0.018, 6, 4), white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    this.snow = [];
    for (let i = 0; i < 40; i++) {
      const f = new THREE.Mesh(flake, white);
      f.position.set(-0.5 + ((i * 37) % 100) / 100, 1.2 + ((i * 53) % 110) / 100, -1.57);
      g.add(f);
      this.snow.push(f);
    }
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.6), this.wood); desk.position.set(0, 0.8, -0.9); g.add(desk);
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.46), new THREE.MeshLambertMaterial({ color: "#7A4A2E" }));
    book.position.set(0, 0.88, -0.9);
    g.add(book);
    this.book = book;
    this.lamp(ahead(c.at, c.heading, 0.6), 1.5, 5);
    return this.add(g);
  }

  /** The next lamp of the pair, moved over `at`. */
  private lamp(at: Vec, y: number, intensity: number): void {
    const l = this.lights[this.light++ % this.lights.length];
    l.position.set(at[0], y, at[1]);
    l.intensity = intensity;
  }

  // ---- moving ----

  private setCam(p: Vec, yaw: number, bob = 0, pitch = -0.03, eye = EYE): void {
    this.camera.position.set(p[0], eye + bob, p[1]);
    this.camera.rotation.set(pitch, yaw, 0, "YXZ");
    this.dirty = true;
  }

  private animate(ms: number, fn: (t: number) => void): Promise<void> {
    this.busy++;
    const gen = this.gen;
    return new Promise((done) => {
      const t0 = performance.now();
      const tick = (now: number) => {
        if (this.gone || gen !== this.gen) { this.busy--; done(); return; }
        const t = this.skipping ? 1 : Math.min(1, (now - t0) / ms);
        fn(t);
        if (t < 1) requestAnimationFrame(tick);
        else { this.busy--; done(); }
      };
      requestAnimationFrame(tick);
    });
  }

  private walk(a: Vec, b: Vec, yaw: number, ms: number): Promise<void> {
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return this.animate(ms, (t) => {
      const e = ease(t);
      this.setCam([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e], yaw, Math.sin(dist * e * 4.2) * BOB * Math.sin(Math.PI * t));
    });
  }

  private turn(p: Vec, from: number, to: number, ms: number): Promise<void> {
    return this.animate(ms, (t) => this.setCam(p, from + (to - from) * ease(t)));
  }

  private loop(now: number): void {
    if (this.gone) return;
    if (this.atHome) {
      // a sheet (소식통, 우체통, 책갈피 구경) covers the room: it holds still until the sheet closes
      if (now - this.homeDrawn < HOME_FRAME_MS || document.querySelector("[aria-modal='true']")) {
        this.raf = requestAnimationFrame(this.loop);
        return;
      }
      this.homeDrawn = now;
      const s = now / 1000, st = this.study;
      this.setCam([HOME_AT[0] + Math.sin(s * 0.25) * 0.06, HOME_AT[1]], Math.sin(s * 0.2) * 0.03, 0, HOME_PITCH, HOME_EYE);
      st.flames.forEach((f, i) => { const k = 0.85 + 0.25 * Math.sin(s * (7 + i) + i) * Math.sin(s * 3.3 + i * 2); f.scale.set(1, k, 1); f.position.y = 0.2 + (f.userData.h * k) / 2; });
      st.fire.intensity = 6.5 + 1.5 * Math.sin(s * 9) * Math.sin(s * 4.7);
      st.twinkle.forEach((b, i) => { const v = 0.7 + 0.3 * Math.sin(s * 2.2 + i * 1.7); (b.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.85 * v + 0.1, 0.55 * v); });
      st.snow.forEach((f) => { f.position.y -= 0.0025; if (f.position.y < f.userData.bottom) f.position.y = f.userData.top; });
      st.owl.rotation.y = Math.sin(s * 0.6) * 0.35;
    }
    if (this.snow.length) {
      for (const f of this.snow) { f.position.y -= 0.004; if (f.position.y < 1.17) f.position.y = 2.3; }
      if (this.book) this.book.rotation.y = 0.25 + Math.sin(now / 900) * 0.05;
      this.dirty = true;
    }
    if (this.dirty || this.busy) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }
    this.raf = requestAnimationFrame(this.loop);
  }
}
