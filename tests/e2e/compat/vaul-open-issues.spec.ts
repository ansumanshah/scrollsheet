import { type Page, expect, test } from "@playwright/test";
import { SPRING_TIMEOUT, openSheetByTrigger } from "../helpers";

const overlays = (page: Page) => page.locator(".scrollsheet-dialog");

/** Real touch pipeline (Chromium only): press at (x, ys[0]), move through ys, release. */
async function touchDrag(page: Page, x: number, ys: number[], holdMs = 0) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: y === undefined ? [] : [{ x, y }],
    });
  await send("touchStart", ys[0]);
  for (const y of ys.slice(1)) {
    await send("touchMove", y);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(holdMs); // a still finger at release carries no fling
  await send("touchEnd");
  await cdp.detach();
}

const range = (from: number, to: number, step: number) => {
  const out: number[] = [];
  for (let y = from; step > 0 ? y <= to : y >= to; y += step) out.push(y);
  return out;
};

test.describe("vaul open issues", () => {
  // https://github.com/emilkowalski/vaul/issues/497
  test("an always-open non-dismissible non-modal drawer lets Tab reach and type in page fields", async ({
    page,
  }) => {
    await page.goto("/?fixture=always-open-drawer");
    const inside = page.getByLabel("Always-open inside field");
    const outside = page.getByLabel("Always-open outside field");
    await expect(overlays(page).first()).toHaveAttribute("data-scrollsheet-state", "open", {
      timeout: SPRING_TIMEOUT,
    });

    // Focus starts in the drawer; Tab must be able to leave it for the page input.
    await inside.focus();
    let reached = false;
    for (let i = 0; i < 30 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await outside.evaluate((el) => el === document.activeElement);
    }
    expect(reached).toBe(true);
    await page.keyboard.type("typed outside");
    await expect(outside).toHaveValue("typed outside");
    await expect(overlays(page).first()).toHaveAttribute("data-scrollsheet-state", "open");
  });

  // https://github.com/emilkowalski/vaul/issues/492
  test("a controlled non-modal drawer opens from an outside button and leaves the page interactive after closing", async ({
    page,
  }) => {
    await page.goto("/");
    const pageButton = page.getByRole("button", { name: /^Controlled drawer page button/ });
    const bodyPointerEvents = () =>
      page.evaluate(() => [
        getComputedStyle(document.body).pointerEvents,
        getComputedStyle(document.documentElement).pointerEvents,
      ]);

    for (let cycle = 1; cycle <= 2; cycle++) {
      // The page button is the outside control: opening must not block it.
      await page.getByRole("button", { name: "Controlled drawer open", exact: true }).click();
      const overlay = page.locator(".scrollsheet-dialog", {
        has: page.getByRole("heading", { name: "Controlled non-modal", exact: true }),
      });
      await expect(overlay).toHaveAttribute("data-scrollsheet-state", "open", {
        timeout: SPRING_TIMEOUT,
      });
      expect(await bodyPointerEvents()).toEqual(["auto", "auto"]);

      await pageButton.click();
      await expect(pageButton).toHaveText(`Controlled drawer page button (${cycle * 2 - 1})`);

      await page.getByRole("button", { name: "Controlled drawer close", exact: true }).click();
      await expect(overlay).toHaveCount(0, { timeout: SPRING_TIMEOUT });
      expect(await bodyPointerEvents()).toEqual(["auto", "auto"]);
      await pageButton.click();
      await expect(pageButton).toHaveText(`Controlled drawer page button (${cycle * 2})`);
      await page.getByLabel("Controlled outside field").fill(`cycle ${cycle}`);
      await expect(page.getByLabel("Controlled outside field")).toHaveValue(`cycle ${cycle}`);
    }
  });

  // https://github.com/emilkowalski/vaul/issues/153
  test("after scrolling the content down and back to the top, a touch drag still closes the drawer", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "needs CDP touch input; WebKit has no touch-drag primitive");
    await page.goto("/");
    const dialog = await openSheetByTrigger(page, "Drawer scrollable sheet");
    const panel = dialog.locator(".scrollsheet-panel");
    await expect(dialog).toHaveAttribute("data-scrollsheet-at-max", "");
    const box = (await panel.boundingBox())!;
    const x = box.x + box.width / 2;
    const mid = box.y + box.height / 2;

    // Gesture 1: finger up scrolls the content down, finger back down returns it to the top.
    await touchDrag(page, x, [...range(mid + 150, mid - 150, -15), ...range(mid - 150, mid + 150, 15)]);
    await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBeLessThanOrEqual(1);
    await expect(dialog).toHaveAttribute("data-scrollsheet-state", "open");
    await page.waitForTimeout(1000); // emulated touch that lands during the first gesture's fling leaves Chromium's scroller off its snap point, with no library state involved

    // Gesture 2: a plain downward drag from the top must dismiss on the first try.
    await touchDrag(page, x, range(mid - 100, mid + 300, 20));
    await expect(overlays(page)).toHaveCount(0, { timeout: SPRING_TIMEOUT });
  });

  // https://github.com/emilkowalski/vaul/issues/281
  test("after nudging the drawer down without closing it, scrolling the content moves only the content", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "needs CDP touch input; WebKit has no touch-drag primitive");
    await page.goto("/");
    const dialog = await openSheetByTrigger(page, "Drawer scrollable sheet");
    const panel = dialog.locator(".scrollsheet-panel");
    const track = dialog.locator(".scrollsheet-track");
    await expect(dialog).toHaveAttribute("data-scrollsheet-at-max", "");
    const box = (await panel.boundingBox())!;
    const x = box.x + box.width / 2;
    const mid = box.y + box.height / 2;

    // Held still before release: a finger still moving at release is a flick, and native snap follows it.
    await touchDrag(page, x, range(mid, mid + 30, 2), 300);
    await expect(dialog).toHaveAttribute("data-scrollsheet-state", "open", {
      timeout: SPRING_TIMEOUT,
    });
    await expect.poll(() => track.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await page.waitForTimeout(1200); // let the sheet spring back before sampling its rest position
    const trackRest = await track.evaluate((el) => el.scrollTop);
    const panelBefore = await panel.evaluate((el) => el.scrollTop);

    await touchDrag(page, x, range(mid + 150, mid - 150, -15)); // scroll content down
    await expect
      .poll(() => panel.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(panelBefore + 50);
    expect(await track.evaluate((el) => el.scrollTop)).toBeGreaterThanOrEqual(trackRest - 1);
    await expect(dialog).toHaveAttribute("data-scrollsheet-state", "open");
  });

  // https://github.com/emilkowalski/vaul/issues/619
  test("focusing an input under a simulated software keyboard keeps the drawer panel and the input on screen", async ({
    page,
  }) => {
    // Playwright cannot raise a real iOS keyboard; this drives the same
    // visualViewport shrink the library listens to.
    await page.goto("/");
    const dialog = await openSheetByTrigger(page, "Drawer input sheet");
    const input = dialog.getByLabel("Drawer text input");
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await input.focus();
    await page.evaluate(() => {
      const vv = window.visualViewport!;
      Object.defineProperty(vv, "height", { value: Math.round(vv.height * 0.55), configurable: true });
      vv.dispatchEvent(new Event("resize"));
    });
    await expect(async () => {
      const [panel, field, view] = await Promise.all([
        dialog.locator(".scrollsheet-panel").boundingBox(),
        input.boundingBox(),
        page.evaluate(() => ({ h: window.visualViewport!.height, y: window.scrollY })),
      ]);
      expect(panel!.y).toBeGreaterThanOrEqual(-1);
      expect(field!.y).toBeGreaterThanOrEqual(0);
      expect(field!.y + field!.height).toBeLessThanOrEqual(view.h + 1);
      expect(view.y).toBe(scrollBefore); // focus never scrolls the page behind
    }).toPass({ timeout: SPRING_TIMEOUT });
    await expect(input).toBeFocused();
  });

  // https://github.com/emilkowalski/vaul/issues/475
  test("closing a drawer over a very long page keeps every frame short", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 20000; i++) {
        const p = document.createElement("p");
        p.textContent = `Long page row ${i}`;
        frag.append(p);
      }
      document.body.append(frag);
    });
    const dialog = await openSheetByTrigger(page, "Drawer input sheet");
    await page.evaluate(() => {
      const w = window as unknown as { __gaps: number[] };
      w.__gaps = [];
      let last = performance.now();
      const tick = (t: number) => {
        w.__gaps.push(t - last);
        last = t;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await dialog.getByRole("button", { name: "Close drawer input", exact: true }).click();
    await expect(overlays(page)).toHaveCount(0, { timeout: SPRING_TIMEOUT });
    const gaps = await page.evaluate(() => (window as unknown as { __gaps: number[] }).__gaps);
    expect(gaps.length).toBeGreaterThan(5);
    // A janky close shows as multi-frame stalls; 250ms is far above any healthy frame.
    expect(Math.max(...gaps)).toBeLessThan(250);
  });

  // https://github.com/emilkowalski/vaul/issues/540
  test("nested drawers driven by the consumer's own state still recede the parent", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Controlled nested parent open", exact: true }).click();
    const parent = overlays(page).filter({
      has: page.getByRole("heading", { name: "Controlled parent", exact: true }),
    });
    await expect(parent).toHaveAttribute("data-scrollsheet-state", "open", {
      timeout: SPRING_TIMEOUT,
    });
    await expect(parent).not.toHaveAttribute("data-scrollsheet-behind");

    await parent.getByRole("button", { name: "Controlled nested child open", exact: true }).click();
    const child = overlays(page).filter({
      has: page.getByRole("heading", { name: "Controlled child", exact: true }),
    });
    await expect(child).toHaveAttribute("data-scrollsheet-state", "open", {
      timeout: SPRING_TIMEOUT,
    });
    await expect(parent).toHaveAttribute("data-scrollsheet-behind", "");

    await child.getByRole("button", { name: "Controlled nested child close", exact: true }).click();
    await expect(child).toHaveCount(0, { timeout: SPRING_TIMEOUT });
    await expect(parent).not.toHaveAttribute("data-scrollsheet-behind");
    await expect(parent).toHaveAttribute("data-scrollsheet-state", "open");
  });
});
