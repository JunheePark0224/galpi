import { expect } from "@playwright/test";
import { DATA_PATH, MIXED_PATH } from "../src/lib/paths/__fixtures__/paths";
import { START, answerPath, named, recordEvents, specMismatches, test } from "./helpers";

// F-31 · DESIGN C-36 (12-03): the questions as a 3D bookshelf maze. The other specs answer on the cards (helpers turn
// the maze off); here it is on, with motion. The same names as the cards — the heading, the two answers, 갈피를 못
// 잡겠어요, 이전 질문 — so answerPath walks it; the buttons wake only once the walker has arrived.
test.use({ reducedMotion: "no-preference" });

const mazeOn = (page: import("@playwright/test").Page) =>
  page.addInitScript(() => { try { window.localStorage.setItem("galpi.maze", "on"); } catch { /* blocked */ } });

/** F-32: the plain home shows until the winter study is drawn, then the study's sign is the start — pressed where it hangs
 *  (it sways on its cords, never "stable" to Playwright). */
async function startFromStudy(page: import("@playwright/test").Page) {
  await expect(page.locator("[data-winter]")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: START }).click({ force: true });
}

test("the maze: walk every question, reach the room, open its book onto S-04 and the first bookmark — the same events as the cards", async ({ page }) => {
  test.setTimeout(150_000);
  await mazeOn(page);
  const { events } = await recordEvents(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await startFromStudy(page);

  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator("section[data-walking]")).toBeVisible();   // walking in: the buttons rest
  await answerPath(page, DATA_PATH);

  await expect(page.getByRole("heading", { level: 1, name: "길 끝에서 책 한 권을 찾았어요" })).toBeVisible();
  await expect(page.getByText("눌러서 펼치기")).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "책 펼치기" }).click();
  await expect(page.getByRole("heading", { name: "당신이 고른 길" })).toBeVisible();
  await page.getByRole("button", { name: "다음 장" }).click();
  await expect(page.getByText("1 / 5")).toBeVisible();

  expect(named(events, "question_answered")).toHaveLength(DATA_PATH.length);
  expect(named(events, "path_completed")).toHaveLength(1);
  expect(named(events, "book_opened")).toHaveLength(1);
  expect(specMismatches(events)).toEqual([]);
  expect(errors).toEqual([]);
});

test("the maze: [← 이전 질문] fades back to the crossing before, its earlier answer marked (C-23)", async ({ page }) => {
  test.setTimeout(90_000);
  await mazeOn(page);
  await page.goto("/");
  await startFromStudy(page);
  const q1 = page.getByRole("heading", { level: 1 });
  await expect(q1).toHaveText("오늘은 어느 쪽으로 걸어 볼까요?");
  await page.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로", exact: true }).click();
  await expect(q1).not.toHaveText("오늘은 어느 쪽으로 걸어 볼까요?");
  await expect(page.locator("section[data-walking]")).toHaveCount(0, { timeout: 10_000 });
  await page.getByRole("button", { name: "이전 질문" }).click();
  await expect(q1).toHaveText("오늘은 어느 쪽으로 걸어 볼까요?");
  await expect(page.locator('button[data-side="left"][data-chosen]')).toBeVisible({ timeout: 10_000 });
});

test("the maze: [← 이전 질문] in the middle of a walk cuts it short — back at the first crossing within a moment, ways awake", async ({ page }) => {
  test.setTimeout(90_000);
  await mazeOn(page);
  await page.goto("/");
  await startFromStudy(page);
  const q1 = page.getByRole("heading", { level: 1 });
  const left = page.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로", exact: true });
  await left.click();
  await page.waitForTimeout(600);                                   // walking to the next crossing
  await page.getByRole("button", { name: "이전 질문" }).click();
  await expect(q1).toHaveText("오늘은 어느 쪽으로 걸어 볼까요?");
  await expect(left).toBeEnabled({ timeout: 2_000 });              // the fade (0.35 s) + the tap guard, not the rest of the walk
  await expect(page.locator('button[data-side="left"][data-chosen]')).toBeVisible();
});

test("the maze: one tap while walking skips the walk — at the next crossing at once, the tap answers nothing (12-04)", async ({ page }) => {
  test.setTimeout(90_000);
  await mazeOn(page);
  const { events } = await recordEvents(page);
  await page.goto("/");
  await startFromStudy(page);
  await expect(page.locator("section[data-walking]")).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "왼쪽 길: 평소 끌리는 쪽으로", exact: true }).click();
  await page.waitForTimeout(200);                                   // walking (≈ 3 s to the next crossing)
  const t0 = Date.now();
  await page.getByRole("button", { name: "걸음 건너뛰기" }).click();
  await expect(page.locator("section[data-walking]")).toHaveCount(0, { timeout: 2_000 });
  expect(Date.now() - t0).toBeLessThan(1_500);
  await page.waitForTimeout(500);
  expect(named(events, "question_answered")).toHaveLength(1);       // the skipping tap was not an answer
});

test("the maze: 갈피를 못 잡겠어요 (hold) walks straight on, and the path ends in the room", async ({ page }) => {
  test.setTimeout(90_000);
  await mazeOn(page);
  await page.goto("/");
  await startFromStudy(page);
  await answerPath(page, MIXED_PATH);
  await expect(page.getByText("눌러서 펼치기")).toBeVisible({ timeout: 10_000 });
});

test("no maze when motion is reduced: the question cards, as before", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => { try { window.localStorage.removeItem("galpi.maze"); } catch { /* blocked */ } });
  await page.goto("/");
  await page.getByRole("button", { name: START }).click();
  await expect(page.getByRole("heading", { level: 1, name: "오늘은 어느 쪽으로 걸어 볼까요?" })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByText("vs")).toBeVisible();
});
