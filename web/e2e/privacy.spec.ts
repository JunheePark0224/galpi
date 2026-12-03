import { expect } from "@playwright/test";
import { START, test } from "./helpers";

test.use({ reducedMotion: "reduce" });

test("S-02 → 처리방침 link → /privacy → 처음으로", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: START }).click();
  await page.getByRole("link", { name: "처리방침" }).first().click();

  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "개인정보 처리방침" })).toBeVisible();
  await expect(page.getByText("수집일로부터 1년이 지나면 자동으로 지워져요.")).toBeVisible();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(14);   // header + 13 (v2: no written-goal row; 도감 v1 adds one; taxonomy v1.4 the link tags; v1.7 로그인 전 저장; v2.0 공유하기)
  // the home visit already created this browser's id; /privacy only shows it
  const stored = await page.evaluate(() => localStorage.getItem("galpi.anon"));
  expect(stored).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.getByText(stored ?? "")).toBeVisible();

  await page.locator("main").getByRole("link", { name: "처음으로" }).click();
  await expect(page).toHaveURL(/\/$/);
  // 처음으로 is a fresh open: S-01, not the question it left
  await expect(page.getByRole("button", { name: START })).toBeVisible();
});

test("a first visit straight to /privacy records nothing and creates no id", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByText("아직 기록이 없어요")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("galpi.anon"))).toBeNull();
  // nothing stored by the site — the only keys are the ones the shared fixture sets (C-20 · C-21 guides marked as seen,
  // the F-31 maze switched off for the card specs)
  const fixture = ["galpi.hint.firstGuide", "galpi.hint.resultGuide", "galpi.hint.libraryGuide", "galpi.maze"];
  expect(await page.evaluate((keys) => Object.keys(localStorage).filter((k) => !keys.includes(k)), fixture)).toEqual([]);
});

test("footer links to the policy from the home page", async ({ page }) => {
  await page.goto("/");
  const link = page.locator("footer").getByRole("link", { name: "처리방침" });
  await expect(link).toHaveAttribute("href", "/privacy");
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "개인정보 처리방침" })).toBeVisible();
});

test("shows the stored anonymous id and offers copy", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  await page.addInitScript(() => localStorage.setItem("galpi.anon", "22222222-2222-4222-8222-222222222222"));
  await page.goto("/privacy");
  await expect(page.getByText("22222222-2222-4222-8222-222222222222")).toBeVisible();
  const copy = page.getByRole("button", { name: "복사", exact: true });
  const box = await copy.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await copy.click();
  await expect(page.getByRole("button", { name: /복사했어요|복사하지 못했어요/ }).or(page.getByText("복사하지 못했어요. 번호를 길게 눌러 복사해 주세요"))).toBeVisible();
});
