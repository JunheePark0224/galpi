import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { pickThing, tapsThrough } from "./pick";
import type { PinName } from "./study";

// F-32 · C-37 (12-04 4th pass): tapping a thing in the study is its button
const box = (x: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial());
  m.position.set(x, 0, z);
  return m;
};

const scene = () => {
  const root = new THREE.Group();
  const mail = new THREE.Group(); mail.add(box(-1, 0));                  // a thing made of parts
  const wall = box(1, 0);                                                   // not a button, in front of the door
  const door = box(1, -2);
  root.add(mail, wall, door);
  root.updateMatrixWorld(true);
  const targets = new Map<THREE.Object3D, PinName>([[mail, "mail"], [door, "door"]]);
  return { root, targets };
};

const rayAt = (x: number) => {
  const r = new THREE.Raycaster();
  r.set(new THREE.Vector3(x, 0, 5), new THREE.Vector3(0, 0, -1));
  return r;
};

describe("pickThing", () => {
  it("names the thing whose part is hit", () => {
    const { root, targets } = scene();
    expect(pickThing(rayAt(-1), root, targets)).toBe("mail");
  });

  it("a thing in front hides the one behind it: no button through a wall", () => {
    const { root, targets } = scene();
    expect(pickThing(rayAt(1), root, targets)).toBeNull();
  });

  it("nothing hit, nothing picked", () => {
    const { root, targets } = scene();
    expect(pickThing(rayAt(5), root, targets)).toBeNull();
  });

  it("an invisible hit shape still counts (the doorway, the carpet)", () => {
    const root = new THREE.Group();
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ visible: false }));
    root.add(hit);
    root.updateMatrixWorld(true);
    expect(pickThing(rayAt(0), root, new Map([[hit, "door" as PinName]]))).toBe("door");
  });
});

describe("tapsThrough", () => {
  const page = () => {
    document.body.innerHTML = `
      <header><a href="/">갈피</a></header>
      <main><div data-winter><section data-plaque><h1>갈피</h1></section><div id="open"><span id="deep"></span></div>
        <button id="btn"><span id="inner">우체통</span></button></div></main>
      <footer><a href="/privacy">처리방침</a></footer>`;
    return (id: string) => document.getElementById(id);
  };

  it("the open room (the page's empty parts) lets a tap through to the 3D things", () => {
    const $ = page();
    expect(tapsThrough($("open"))).toBe(true);
    expect(tapsThrough($("deep"))).toBe(true);
    expect(tapsThrough(document.querySelector("main"))).toBe(true);
    expect(tapsThrough(document.body)).toBe(true);
  });

  it("buttons, links, the plaque, the header and the footer keep their taps", () => {
    const $ = page();
    expect(tapsThrough($("btn"))).toBe(false);
    expect(tapsThrough($("inner"))).toBe(false);
    expect(tapsThrough(document.querySelector("[data-plaque] h1"))).toBe(false);
    expect(tapsThrough(document.querySelector("header a"))).toBe(false);
    expect(tapsThrough(document.querySelector("footer"))).toBe(false);
  });

  it("nothing passes while a sheet is open", () => {
    const $ = page();
    document.body.insertAdjacentHTML("beforeend", `<div role="dialog" aria-modal="true"></div>`);
    expect(tapsThrough($("open"))).toBe(false);
  });

  it("no target, no tap; nor one gone from the page (a sheet's backdrop closed by the tap)", () => {
    expect(tapsThrough(null)).toBe(false);
    expect(tapsThrough(document.createElement("div"))).toBe(false);
  });

  it("the buttons' paper and posts keep their taps", () => {
    page();
    document.querySelector("main")!.insertAdjacentHTML("beforeend", `<div data-pin="door"><div id="post"></div></div>`);
    expect(tapsThrough(document.getElementById("post"))).toBe(false);
  });
});
