import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * C-37 · C-36 (12-04 3차): the study and the end room are hundreds of small still things (garland leaves, tree lights,
 * books) — one draw call each was too many for phones and for the outline's extra passes. Every still mesh under `root`
 * (not inside `keep`: the things that move or are outlined) is merged with the others that look the same into one mesh.
 * Returns how many meshes were merged away.
 */
export function mergeStatic(root: THREE.Object3D, keep: readonly THREE.Object3D[] = []): number {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const kept = new Set(keep);
  type Batch = { material: THREE.Material; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] };
  const groups = new Map<string, Batch>();
  const visit = (o: THREE.Object3D) => {
    if (kept.has(o)) return;
    if (o instanceof THREE.Mesh && !Array.isArray(o.material) && !(o instanceof THREE.InstancedMesh)) {
      const key = materialKey(o.material);
      const g: Batch = groups.get(key) ?? { material: o.material, geos: [], meshes: [] };
      const geo = flat(o.geometry).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, o.matrixWorld));
      if (o.matrixWorld.determinant() < 0) flipWinding(geo);   // mirrored (scale −1): keep its faces facing out
      g.geos.push(geo);
      g.meshes.push(o);
      groups.set(key, g);
    }
    o.children.forEach(visit);
  };
  root.children.forEach(visit);
  let merged = 0;
  groups.forEach(({ material, geos, meshes }) => {
    if (meshes.length < 2) { geos.forEach((g) => g.dispose()); return; }
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!geo) return;
    meshes.forEach((m) => {
      m.removeFromParent();
      m.geometry.dispose();
      if (m.material !== material) (m.material as THREE.Material).dispose();
    });
    root.add(new THREE.Mesh(geo, material));
    merged += meshes.length - 1;
  });
  pruneEmpty(root, kept);
  return merged;
}

/** Non-indexed, with position, normal and uv only (merging needs every geometry alike). */
function flat(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", g.attributes.position);
  out.setAttribute("normal", g.attributes.normal);
  out.setAttribute("uv", g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (g !== src) g.dispose();
  return out;
}

function flipWinding(g: THREE.BufferGeometry): void {
  (["position", "normal", "uv"] as const).forEach((name) => {
    const a = g.attributes[name] as THREE.BufferAttribute, s = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) {
      const t = a.array[(i + 1) * s + k];
      a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k];
      a.array[(i + 2) * s + k] = t;
    }
  });
}

const id = (t: THREE.Texture | null | undefined) => t?.uuid ?? "-";
const rgb = (c: THREE.Color | undefined) => (c ? c.toArray().map((v) => v.toFixed(4)).join(",") : "-");

/** Two materials that draw the same, the same key. */
function materialKey(m: THREE.Material): string {
  const s = m as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
  return [m.type, rgb(s.color), rgb(s.emissive), s.emissiveIntensity, s.roughness, s.metalness, s.envMapIntensity,
    id(s.map), id(s.emissiveMap), id(s.bumpMap), s.bumpScale, m.side, m.transparent, m.opacity, m.depthWrite, m.blending,
    (m as THREE.MeshBasicMaterial).fog, m.toneMapped, m.vertexColors, s.flatShading].join("|");
}

/** Groups left with nothing in them go. */
function pruneEmpty(o: THREE.Object3D, kept: Set<THREE.Object3D>): void {
  [...o.children].forEach((c) => {
    if (kept.has(c)) return;
    pruneEmpty(c, kept);
    if (c.type === "Group" && c.children.length === 0) c.removeFromParent();
  });
}

/** A light's halo that breathes: a sprite, or a batch of small ones drawn as points. */
export type Glow = THREE.Sprite | THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;

/** Small halos (tree and garland lights) become points: under this size (m) a halo stays well inside any GPU's point size. */
const POINT_MAX = 0.2;
/** How many groups the small halos twinkle in (each group is one draw call). */
const PHASES = 6;

/**
 * The small glow sprites under `root` (all of `glows`) drawn as a few point batches, one per twinkle phase, instead of
 * one draw call each (C-37 12-04: a tree has over a hundred lights). Big halos (candles, the fire) stay sprites.
 * Returns the halos to breathe: the batches first (index = phase), then the sprites left.
 */
export function batchGlows(root: THREE.Object3D, glows: readonly THREE.Sprite[], fov: number): Glow[] {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const small = glows.filter((s) => s.scale.x <= POINT_MAX && s.material.map);
  const big = glows.filter((s) => !small.includes(s));
  // a sprite of size s fills s / (2·tan(fov/2)) of the screen's height; a point of size s fills s / 2 (sizeAttenuation)
  const k = 1 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const buckets = new Map<string, THREE.Sprite[]>();
  small.forEach((s, i) => {
    const key = `${i % PHASES}|${s.scale.x.toFixed(3)}|${s.material.map?.uuid}|${s.material.fog}`;
    buckets.set(key, [...(buckets.get(key) ?? []), s]);
  });
  const batches: Glow[][] = Array.from({ length: PHASES }, () => []);
  buckets.forEach((sprites, key) => {
    const phase = Number(key.split("|")[0]);
    const pos: number[] = [], col: number[] = [], v = new THREE.Vector3();
    sprites.forEach((s) => {
      s.getWorldPosition(v).applyMatrix4(toRoot);
      pos.push(v.x, v.y, v.z);
      col.push(s.material.color.r, s.material.color.g, s.material.color.b);
      s.removeFromParent();
      s.material.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const first = sprites[0].material;
    const p = new THREE.Points(geo, new THREE.PointsMaterial({
      size: sprites[0].scale.x * k, map: first.map, vertexColors: true, transparent: true, opacity: first.opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: first.fog,
    }));
    root.add(p);
    batches[phase].push(p);
  });
  return [...batches.flat(), ...big];
}
