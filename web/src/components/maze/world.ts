import * as THREE from "three";
import { CONT, HALL_H, HALL_W, START, STUB, ahead, standBefore, turned, yawOf, type Crossing, type Heading, type Vec } from "@/lib/maze/layout";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { floorTexture, frameTexture, shelfTexture, signTexture } from "./textures";
import { FRONT, HOME_AT, HOME_EYE, HOME_FOV, HOME_PITCH, PINS, buildStudy, type Outlined, type PinName, type StudyParts } from "./study";
import { studyTextures, type StudyTextures } from "./studyTextures";
import { goldShell, shellMaterial } from "./props";
import { pickThing } from "./pick";
import { buildEndRoom, type EndRoom } from "./endRoom";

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
/** The study and the end room through the bloom: at most this density (the glow softens edges anyway; phones keep cool). */
const FX_PIXEL_RATIO = 1.5;

export const WALK = { in: 1500, into: 700, turn: 560, on: 1800, last: 2300, fromHome: 4200 } as const;
const EYE = 1.55;
const BOB = 0.04;
const ROOM_GAP = 1.5;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/**
 * C-37 · C-36 (12-04 3차): the light of the maze (warm haze, bright sky light) and of the study and the end room (dark,
 * lit by fire, lamps and the moon). `k` runs 0 (maze) → 1 (dark); the walk through the door and into the room tweens it.
 */
const MAZE_AIR = { sky: new THREE.Color("#FFF1D6"), ground: new THREE.Color("#6B4A30"), hemi: 2.4, bg: new THREE.Color("#B8986F"), near: 4, far: 15 };
const DARK_AIR = { sky: new THREE.Color("#3A2A20"), ground: new THREE.Color("#120905"), hemi: 0.35, near: 30, far: 60 };
const HOME_BG = new THREE.Color("#120905");
/** The moon on the snow and the reindeer outside the end room's window (it lights them alone: no fill light). */
const MOON = 2.4;
const ROOM_BG = new THREE.Color("#0A1020");
/** Bloom (strength, radius, threshold) and exposure, as tuned in mockups/2026-12-04-winter-real. */
const FX = { home: { bloom: [0.42, 0.45, 0.86], exposure: 0.92, env: 0.12 }, room: { bloom: [0.5, 0.5, 0.84], exposure: 1.0, env: 0.2 } } as const;
/** C-37 12-04 (mockups/2026-12-04-in-world): the gold line around the things that are buttons — its width (m, before the
 *  thing's scale) and its breath (s), as the notes' CSS halo. */
const SHELL = { width: 0.012, period: 2.6 } as const;

export class MazeWorld {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(HOME_FOV, 1, 0.05, 60);
  private kept: THREE.Object3D[] = [];
  private shelf: THREE.CanvasTexture;
  private floor: THREE.CanvasTexture;
  private ceiling = new THREE.MeshLambertMaterial({ color: "#6B4027" });
  private wood = new THREE.MeshLambertMaterial({ color: "#5A3420" });
  private rug = new THREE.MeshLambertMaterial({ color: "#9C4F42" });
  private frames = 0;
  private kit: StudyTextures;
  private hemi = new THREE.HemisphereLight(MAZE_AIR.sky, MAZE_AIR.ground, MAZE_AIR.hemi);
  private fog = new THREE.Fog(MAZE_AIR.bg, MAZE_AIR.near, MAZE_AIR.far);
  private bg = MAZE_AIR.bg.clone();
  // the end room's moonlight (on the snow and the reindeer): in the scene from the start at 0 (a fixed light count)
  private moon = new THREE.DirectionalLight("#AFC4F0", 0);
  private endRoom: EndRoom | null = null;
  private env: THREE.Texture;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private shell = shellMaterial(SHELL.width);
  private shells: Record<Outlined, THREE.Mesh[]>;
  /** Draw through the bloom (the study and the end room); the corridors are drawn plain. */
  private fx: "home" | "room" | null = null;
  private studyShown = false;
  private busy = 0;
  private readonly ray = new THREE.Raycaster();
  private gen = 0;          // a newer path cuts the walk in progress short (interrupt)
  private skipping = false; // 12-04: one tap ends the walk in progress at its end (skip)
  private lights: THREE.PointLight[] = [];
  private light = 0;
  private raf = 0;
  private dirty = true;
  private gone = false;
  private study: StudyParts;
  private atHome = false;   // C-37: the room breathes, the fire flickers — drawn at HOME_FRAME_MS, paused under a sheet
  private animDrawn = 0;
  private homeTop = 0;      // C-37: CSS px at the top the home's room leaves to the title plaque (Stage measures it)
  private viewTop = 0;      // the part of homeTop applied now (eases to 0 on the walk through the door)

  constructor(private canvas: HTMLCanvasElement, private opts: WorldOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.ray.params.Points.threshold = 0;   // F-32 4th pass: halos are not things (pick)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIO));
    this.scene.background = this.bg;
    this.scene.fog = this.fog;
    this.scene.add(this.hemi, this.moon, this.moon.target);
    // a soft studio reflection for the study's standard materials (the corridors' Lambert ones ignore it)
    const pm = new THREE.PMREMGenerator(this.renderer), roomEnv = new RoomEnvironment();
    this.env = pm.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pm.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = FX.home.env;
    // a fixed pair of lamps moved from crossing to crossing: a changing light count would recompile every material
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight("#FFD58A", 0, 7, 1.2);
      this.scene.add(l);
      this.lights.push(l);
    }
    this.shelf = shelfTexture();
    this.floor = floorTexture();
    // the study the walk starts in (C-37): always there, behind the first corridor — its lights keep the light count fixed
    this.kit = studyTextures();
    this.study = buildStudy(this.kit, opts.winter);
    this.study.lights.forEach((l) => { l.userData.on = l.intensity; });
    const t = this.study.things;
    this.shells = { owl: goldShell(t.owl, this.shell), mail: goldShell(t.mail, this.shell), tree: goldShell(t.tree, this.shell) };
    this.setOutlined([]);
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
    this.setFx("home");
    this.air(1, HOME_BG);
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
      this.air(1 - smooth(0.25, 0.6, e), HOME_BG);   // the maze's light comes in as the door is passed
      this.setCam([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e], yaw0 * (1 - Math.min(1, t * 2.5)),
        Math.sin(dist * e * 4.2) * BOB * Math.sin(Math.PI * t), p0 + (-0.03 - p0) * early, y0 + (EYE - y0) * early);
    });
    if (!this.atHome) {
      this.studyOn(false);
      this.setFx(null);   // standing still before the first crossing: the switch's one-off shader work is not seen
    }
  }

  /**
   * The study is there only at home and on the walk to its door (12-04 user: a path turning back showed its door frame,
   * garland and tree inside the maze). Its lights stay in the scene at 0 — a changing light count recompiles every material.
   */
  private studyOn(on: boolean): void {
    this.studyShown = on;
    this.study.group.children.forEach((o) => { if (!(o instanceof THREE.Light)) o.visible = on; });
    this.study.lights.forEach((l) => { l.intensity = on ? (l.userData.on as number) : 0; });
    this.dirty = true;
  }

  /** Where the home's buttons hang on screen now (CSS px in the canvas), or null behind the camera. */
  pins(): Record<PinName, readonly [number, number] | null> {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new THREE.Vector3();
    // at home, from where the camera rests (not its slow sway): the buttons hold still while the room breathes —
    // a tap target that keeps moving is hard to hit (12-04)
    const cam = this.camera, pos = cam.position.clone(), rot = cam.rotation.clone();
    if (this.atHome) { cam.position.set(HOME_AT[0], HOME_EYE, HOME_AT[1]); cam.rotation.set(HOME_PITCH, 0, 0, "YXZ"); }
    cam.updateMatrixWorld();
    const out = {} as Record<PinName, readonly [number, number] | null>;
    (Object.keys(PINS) as PinName[]).forEach((k) => {
      v.copy(PINS[k]).project(cam);
      out[k] = v.z > 1 ? null : [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    });
    if (this.atHome) { cam.position.copy(pos); cam.rotation.copy(rot); cam.updateMatrixWorld(); }
    return out;
  }

  /** F-32 12-04 4th pass: the study's thing under a point (CSS px in the canvas) at home, as its button's pin; else null. */
  pick(x: number, y: number): PinName | null {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!this.atHome || !this.studyShown || this.busy || w === 0 || h === 0) return null;
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), this.camera);
    return pickThing(this.ray, this.study.group, this.study.hits);
  }

  /** C-37 12-04: outline in gold the things whose buttons are on screen (no 책갈피 구경 → no outline on its box). */
  setOutlined(names: readonly Outlined[]): void {
    (Object.keys(this.shells) as Outlined[]).forEach((n) => this.shells[n].forEach((s) => { s.visible = names.includes(n); }));
    this.dirty = true;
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
    this.setFx(signs ? null : "room");
    this.air(signs ? 0 : 1, ROOM_BG);
    const cur = path[path.length - 1];
    const prev = path[path.length - 2];
    if (prev) this.corridor(ahead(prev.at, cur.heading, HALL_W / 2), cur.heading, STUB + CONT);
    else this.corridor([START[0], FRONT - 0.02], 0, FRONT - 0.02 - (cur.at[1] + HALL_W / 2));   // from the study's door
    this.place(cur, signs);
    if (!signs) this.moonlight(1);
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
    if (!signs) this.precompile();
    const gen = this.gen;   // an interrupt ends the whole step, not only the part walking now (the next run redraws)
    const here: Vec = [this.camera.position.x, this.camera.position.z];
    await this.walk(here, from.at, yawOf(from.heading), WALK.into);
    if (gen !== this.gen) return;
    if (to.heading !== from.heading) {
      const t = ((to.heading - from.heading + 4) % 4) === 1 ? 1 : -1;
      await this.turn(from.at, yawOf(from.heading), yawOf(from.heading) - (t * Math.PI) / 2, WALK.turn);
      if (gen !== this.gen) return;
    }
    // into the end room: the maze's light fades to the room's (the bloom comes in once it is dark enough to hide the change)
    const into = signs ? undefined : (e: number) => { const k = smooth(0.15, 0.75, e); this.air(k, ROOM_BG); this.moonlight(k); this.setFx(k > 0.5 ? "room" : null); };
    await this.walk(from.at, standBefore(to, signs ? undefined : ROOM_GAP), yawOf(to.heading), signs ? WALK.on : WALK.last, into);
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
    this.composer?.setSize(w, h);   // every pass resizes with it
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
    this.drop(this.study.group);   // its kit textures are shared: freed once, below
    [this.shelf, this.floor, this.env, ...this.kit.made].forEach((t) => t.dispose());
    this.composer?.passes.forEach((p) => p.dispose());
    this.composer?.dispose();
    this.shell.dispose();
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
      if (c instanceof THREE.Mesh || c instanceof THREE.Points || c instanceof THREE.Sprite) {
        if (!(c instanceof THREE.Sprite)) c.geometry.dispose();   // sprites share one quad
        const m = c.material as THREE.MeshBasicMaterial;
        const shared: THREE.Material[] = [this.ceiling, this.wood, this.rug];
        if (!shared.includes(m)) {
          if (m.map && m.map !== this.shelf && m.map !== this.floor && !m.map.userData.shared) m.map.dispose();
          m.dispose();
        }
      }
    });
    if (o.userData.room) {
      this.endRoom = null;
      this.moon.intensity = 0;
    }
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

  /** C-36 (12-04 3차): the end room — the window onto the snow, the reindeer and the aurora; the found book on the desk. */
  private room(c: Crossing): THREE.Group {
    const room = buildEndRoom(this.kit);
    const g = room.group;
    g.userData.room = true;
    g.position.set(c.at[0], 0, c.at[1]);
    g.rotation.y = yawOf(c.heading);
    g.updateMatrixWorld(true);
    const L = room.lights;
    L.lamps.slice(0, 1).forEach(({ at, intensity }) => {   // one lamp: the other still lights the crossing walked through
      const w = g.localToWorld(at.clone());
      this.lamp([w.x, w.z], w.y, intensity);
    });
    this.moon.position.copy(g.localToWorld(L.moon.at.clone()));
    this.moon.target.position.copy(g.localToWorld(L.moon.target.clone()));
    this.moon.target.updateMatrixWorld();
    this.endRoom = room;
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

  private walk(a: Vec, b: Vec, yaw: number, ms: number, also?: (e: number) => void): Promise<void> {
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return this.animate(ms, (t) => {
      const e = ease(t);
      also?.(e);
      this.setCam([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e], yaw, Math.sin(dist * e * 4.2) * BOB * Math.sin(Math.PI * t));
    });
  }

  private turn(p: Vec, from: number, to: number, ms: number): Promise<void> {
    return this.animate(ms, (t) => this.setCam(p, from + (to - from) * ease(t)));
  }

  /** The light between the maze's (k = 0) and the dark study's or end room's (k = 1, behind `bg`). */
  private air(k: number, bg: THREE.Color): void {
    this.hemi.color.copy(MAZE_AIR.sky).lerp(DARK_AIR.sky, k);
    this.hemi.groundColor.copy(MAZE_AIR.ground).lerp(DARK_AIR.ground, k);
    this.hemi.intensity = MAZE_AIR.hemi + (DARK_AIR.hemi - MAZE_AIR.hemi) * k;
    this.bg.copy(MAZE_AIR.bg).lerp(bg, k);
    this.fog.color.copy(this.bg);
    this.fog.near = MAZE_AIR.near + (DARK_AIR.near - MAZE_AIR.near) * k * k;
    this.fog.far = MAZE_AIR.far + (DARK_AIR.far - MAZE_AIR.far) * k * k;
    this.dirty = true;
  }

  /** The end room's moon through the window, faded in with the room's air (none in the corridor). */
  private moonlight(k: number): void {
    this.moon.intensity = MOON * k;
  }

  /**
   * The room's new materials also compiled for the bloom chain's target (linear, not the screen's sRGB) while the walk
   * starts, so the switch to the chain half way into the room does not stop the walk.
   */
  private precompile(): void {
    const c = this.chain(), prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(c.renderTarget1);
    this.renderer.compile(this.scene, this.camera);
    this.renderer.setRenderTarget(prev);
  }

  private setFx(fx: "home" | "room" | null): void {
    if (this.fx === fx) return;
    this.fx = fx;
    if (fx) {
      this.scene.environmentIntensity = FX[fx].env;
      if (this.bloom) [this.bloom.strength, this.bloom.radius, this.bloom.threshold] = FX[fx].bloom;
    }
    this.dirty = true;
  }

  /** The bloom chain, made the first time the study or the room is drawn. */
  private chain(): EffectComposer {
    if (this.composer) return this.composer;
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight), pr = Math.min(this.renderer.getPixelRatio(), FX_PIXEL_RATIO);
    const c = new EffectComposer(this.renderer);
    c.setPixelRatio(pr);
    c.setSize(w, h);
    c.addPass(new RenderPass(this.scene, this.camera));
    const [strength, radius, threshold] = FX[this.fx ?? "home"].bloom;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), strength, radius, threshold);
    c.addPass(this.bloom);
    c.addPass(new OutputPass());
    this.composer = c;
    return c;
  }

  private draw(): void {
    if (!this.fx) { this.renderer.render(this.scene, this.camera); return; }
    const c = this.chain();
    // tone mapping only for this chain's last pass to the screen
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = FX[this.fx].exposure;
    try { c.render(); } finally { this.renderer.toneMapping = THREE.NoToneMapping; }
  }

  private animateStudy(s: number): void {
    const st = this.study;
    st.flames.forEach((f) => {
      const k = 0.75 + 0.25 * Math.sin(s * 9 + f.ph) + 0.12 * Math.sin(s * 23 + f.ph * 2);
      f.sprite.scale.set(f.w * (0.85 + 0.15 * Math.sin(s * 7 + f.ph)), f.h * k, 1);
      f.sprite.position.x = f.x + Math.sin(s * 5 + f.ph) * 0.02;
      f.sprite.position.y = 0.2 + (f.h * k) / 2 - 0.02;
    });
    st.fire.intensity = 6 + Math.sin(s * 11) * 0.8 + Math.sin(s * 27) * 0.5;
    st.glows.forEach((g, i) => { g.material.opacity = 0.22 + 0.12 * Math.sin(s * 2.2 + i * 1.7); });
    const blink = (s % 4.2) < 0.13 ? 0.12 : 1;
    st.owl.eyes.forEach((e) => { e.scale.y = blink; });
    st.owl.head.rotation.z = Math.sin(s * 0.7) * 0.12;
    st.owl.head.rotation.y = Math.sin(s * 0.43) * 0.25;
    this.shell.opacity = 0.45 + 0.35 * Math.sin((s * 2 * Math.PI) / SHELL.period);
  }

  private loop(now: number): void {
    if (this.gone) return;
    const s = now / 1000;
    // standing still at home or in the end room: drawn at HOME_FRAME_MS; a sheet over it holds it still until it closes
    if (!this.busy && (this.atHome || this.endRoom)) {
      if (now - this.animDrawn < HOME_FRAME_MS || document.querySelector("[aria-modal='true']")) {
        this.raf = requestAnimationFrame(this.loop);
        return;
      }
      this.animDrawn = now;
    }
    if (this.atHome) this.setCam([HOME_AT[0] + Math.sin(s * 0.25) * 0.06, HOME_AT[1]], Math.sin(s * 0.2) * 0.03, 0, HOME_PITCH, HOME_EYE);
    if (this.studyShown) { this.animateStudy(s); this.dirty = true; }
    if (this.endRoom) { this.endRoom.update(s); this.dirty = true; }
    if (this.dirty || this.busy) {
      this.draw();
      this.dirty = false;
    }
    this.raf = requestAnimationFrame(this.loop);
  }
}
