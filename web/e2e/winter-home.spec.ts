import { expect, type Page } from "@playwright/test";
import { START, named, recordEvents, test } from "./helpers";

// F-32 · DESIGN C-37 (12-03): S-01 as the 3D winter study. The other specs see the plain home (helpers turn the maze
// off); here it is on. The home's buttons are things in the room, moved onto them every frame — the same names, sheets
// and events as the plain S-01.
test.use({ reducedMotion: "no-preference" });

const mazeOn = (page: Page) =>
  page.addInitScript(() => { try { window.localStorage.setItem("galpi.maze", "on"); } catch { /* blocked */ } });

const PINS = [
  { name: START },
  { name: /^갈피 소식통 — 이번 주에 바뀐 것/ },
  { name: "갈피 우체통 — 써 보고 느낀 점을 넣어 주세요" },
  { name: "책갈피 구경 — 갈피 운영자의 책갈피함" },
];

async function studyHome(page: Page) {
  await mazeOn(page);
  await page.goto("/");
  await expect(page.locator("[data-winter]")).toBeVisible({ timeout: 15_000 });
}

// 12-03: on a phone with the browser's bars the screen is short — the room steps down under the title plaque, and no
// button lies on the plaque or on another button. And the home hydrates cleanly (a header mismatch threw React #418).
for (const [width, height] of [[390, 664], [375, 548]] as const) {
  test(`the winter study on a short ${width}×${height} screen: no button on the plaque or on another, no page error`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height });
    await studyHome(page);
    await page.waitForTimeout(800);   // the room has stepped down and the pins have followed
    const plaque = (await page.locator("[data-plaque]").boundingBox())!;
    const boxes = await Promise.all(PINS.map((pin) => page.getByRole("button", pin).boundingBox()));
    boxes.forEach((b, i) => {
      expect(b, String(PINS[i].name)).not.toBeNull();
      expect(b!.y, `${String(PINS[i].name)} under the plaque`).toBeGreaterThanOrEqual(plaque.y + plaque.height);
      boxes.slice(i + 1).forEach((o, k) => {
        const apart = b!.x + b!.width <= o!.x || o!.x + o!.width <= b!.x || b!.y + b!.height <= o!.y || o!.y + o!.height <= b!.y;
        expect(apart, `${String(PINS[i].name)} / ${String(PINS[i + 1 + k].name)}`).toBe(true);
      });
    });
    expect(errors).toEqual([]);
  });
}

for (const width of [320, 390]) {
  test(`the winter study at ${width}px: four buttons on their things, on screen and 44px, the footer readable`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await studyHome(page);
    await page.waitForTimeout(500);   // a few frames: the pins are on their things
    const view = page.viewportSize()!;
    for (const pin of PINS) {
      const box = await page.getByRole("button", pin).boundingBox();
      expect(box, String(pin.name)).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(view.width);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(view.height);
    }
    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText("정보 제공: 예스24");
    await expect(footer.getByRole("link", { name: "처리방침" })).toBeVisible();
  });
}

test("the sign walks through the door to the first question — E-02 from home, as the plain home", async ({ page }) => {
  test.setTimeout(60_000);
  const { events } = await recordEvents(page);
  await studyHome(page);
  // the sign sways on its cords (C-37): never "stable" to Playwright — pressed where it hangs
  await page.getByRole("button", { name: START }).click({ force: true });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("오늘은 어느 쪽으로 걸어 볼까요?");
  await expect(page.locator("section[data-walking]")).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => named(events, "entry_selected").map((e) => e.props.source)).toEqual(["home"]);
  // [처음으로] fades back into the study
  await page.locator("header").getByRole("link", { name: "처음으로" }).click();
  await expect(page.locator("[data-winter]")).toBeVisible({ timeout: 15_000 });
});

test("the tags open their sheets over the room", async ({ page }) => {
  await studyHome(page);
  for (const [name, title] of [
    [/^갈피 소식통/, "갈피 소식통"],
    ["갈피 우체통 — 써 보고 느낀 점을 넣어 주세요", "갈피 우체통"],
    ["책갈피 구경 — 갈피 운영자의 책갈피함", "갈피 운영자의 책갈피함"],
  ] as const) {
    await page.getByRole("button", { name }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name: title })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  }
});
