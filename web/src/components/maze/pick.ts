import * as THREE from "three";
import type { PinName } from "./study";

/**
 * F-32 · DESIGN C-37 (12-04 4th pass, user): tapping a thing in the study is its button — the owl (소식통), the mailbox
 * (우체통), the box of bookmarks (책갈피 구경), the doorway or the carpet ([갈피 잡으러 가기]).
 * The first mesh the ray meets under `root` decides: a button's thing only when nothing stands in front of it.
 * `targets` maps each thing (any ancestor of the mesh hit) to its button.
 */
export function pickThing(ray: THREE.Raycaster, root: THREE.Object3D, targets: ReadonlyMap<THREE.Object3D, PinName>): PinName | null {
  const first = ray.intersectObject(root, true).find((h) => h.object instanceof THREE.Mesh);   // halos (points, sprites) are not things
  for (let o: THREE.Object3D | null = first?.object ?? null; o; o = o.parent) {
    const name = targets.get(o);
    if (name) return name;
  }
  return null;
}

/** What keeps its own taps: buttons, links and fields, the title plaque, the buttons' paper and posts, the header and the footer. */
const OWN_TAPS = "button, a, input, textarea, select, label, summary, [contenteditable], [role=dialog], [data-plaque], [data-pin], header, footer";

/**
 * Whether a tap on `target` (the page element under it) falls through to the 3D room behind the page: only on its empty
 * parts, and never while a sheet is open over it.
 */
export function tapsThrough(target: Element | null): boolean {
  // a target gone from the page (a sheet's backdrop, closed by this very tap) never passes
  if (!target || !target.isConnected || target.closest(OWN_TAPS)) return false;
  return !target.ownerDocument.querySelector("[role=dialog]");
}
