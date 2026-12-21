import { expect, test, type Locator, type Page } from "@playwright/test";
import { SPRING_TIMEOUT } from "../helpers";

const ITEM = 40;

async function openByName(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name }).first().click();
  const dialog = page.locator("dialog.scrollsheet-dialog");
  await expect(dialog).toHaveAttribute("data-scrollsheet-state", "open", {
    timeout: SPRING_TIMEOUT,
  });
  return dialog;
}

const top = (column: Locator) => column.evaluate((el) => el.scrollTop);

async function closed(page: Page) {
  await expect(page.locator("dialog.scrollsheet-dialog")).toHaveCount(0, {
    timeout: SPRING_TIMEOUT,
  });
}

test.describe("picker-wheel", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/registry");
  });

  test("columns are labelled listboxes that open scrolled to the value", async ({ page }) => {
    const dialog = await openByName(page, "Pick fruit");
    const fruit = dialog.getByRole("listbox", { name: "Fruit" });
    const size = dialog.getByRole("listbox", { name: "Size" });
    await expect(fruit.getByRole("option", { name: "Banana" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await top(fruit)).toBe(1 * ITEM);
    expect(await top(size)).toBe(1 * ITEM);
    await expect(fruit).toHaveCSS("scroll-snap-type", "y mandatory");
    await expect(fruit).toHaveCSS("overscroll-behavior-y", "contain");
  });

  test("opens scrolled to the value without StrictMode's double effect run", async ({ page }) => {
    await page.goto("/registry?strict=0");
    const dialog = await openByName(page, "Pick fruit");
    await expect
      .poll(() => top(dialog.getByRole("listbox", { name: "Fruit" })))
      .toBe(1 * ITEM);
    await expect
      .poll(() => top(dialog.getByRole("listbox", { name: "Size" })))
      .toBe(1 * ITEM);
  });

  test("a settled scroll becomes the value, applied by Done", async ({ page }) => {
    const dialog = await openByName(page, "Pick fruit");
    const fruit = dialog.getByRole("listbox", { name: "Fruit" });
    await fruit.evaluate((el, y) => el.scrollTo({ top: y, behavior: "instant" }), 4 * ITEM);
    await expect(fruit.getByRole("option", { name: "Elderberry" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByTestId("fruit-value")).toHaveText("banana/m");
    await dialog.getByRole("button", { name: "Done" }).click();
    await closed(page);
    await expect(page.getByTestId("fruit-value")).toHaveText("elderberry/m");
  });

  test("Cancel discards the draft", async ({ page }) => {
    const dialog = await openByName(page, "Pick fruit");
    await dialog.getByRole("option", { name: "Fig" }).click();
    await expect(dialog.getByRole("option", { name: "Fig" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await closed(page);
    await expect(page.getByTestId("fruit-value")).toHaveText("banana/m");
    const reopened = await openByName(page, "Pick fruit");
    await expect(reopened.getByRole("option", { name: "Banana" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("keys move the selection and spring the track to the row", async ({ page }) => {
    const dialog = await openByName(page, "Pick fruit");
    const fruit = dialog.getByRole("listbox", { name: "Fruit" });
    await fruit.focus();
    await page.keyboard.press("ArrowDown");
    await expect(fruit.getByRole("option", { name: "Cherry" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect.poll(() => top(fruit)).toBe(2 * ITEM);
    await page.keyboard.press("End");
    await expect.poll(() => top(fruit)).toBe(6 * ITEM);
    await page.keyboard.press("ArrowDown"); // stays at the end
    expect(await top(fruit)).toBe(6 * ITEM);
    await page.keyboard.press("Home");
    await expect.poll(() => top(fruit)).toBe(0);
    await page.keyboard.type("fi");
    await expect(fruit.getByRole("option", { name: "Fig" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(fruit).toHaveAttribute("aria-activedescendant", /.+/);
  });

  test("reduced motion jumps to the row with no tween", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const dialog = await openByName(page, "Pick fruit");
    const fruit = dialog.getByRole("listbox", { name: "Fruit" });
    await fruit.focus();
    await fruit.press("End");
    const immediately = await fruit.evaluate((el) => el.scrollTop);
    expect(immediately).toBe(6 * ITEM);
  });

  test("each row carries a switch for the iOS tap tick, and tapping it still selects and keeps keys working", async ({
    page,
  }) => {
    const dialog = await openByName(page, "Pick fruit");
    const column = dialog.getByRole("listbox", { name: "Fruit" });
    const rows = column.getByRole("option");
    expect(await column.locator("input[switch]").count()).toBe(await rows.count());
    await rows.nth(2).click();
    await expect(rows.nth(2)).toHaveAttribute("aria-selected", "true");
    await expect(column).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(rows.nth(3)).toHaveAttribute("aria-selected", "true");
  });

  test("haptic ticks follow the rows crossed, with none for the opening placement", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { ticks: number };
      w.ticks = 0;
      Object.defineProperty(navigator, "vibrate", { configurable: true, value: () => ++w.ticks > 0 });
    });
    await page.goto("/registry");
    const ticks = () => page.evaluate(() => (window as unknown as { ticks: number }).ticks);
    const dialog = await openByName(page, "Pick fruit");
    const fruit = dialog.getByRole("listbox", { name: "Fruit" });
    expect(await top(fruit)).toBe(1 * ITEM);
    expect(await ticks()).toBe(0);
    await fruit.focus();
    await page.keyboard.press("End");
    await expect.poll(() => top(fruit), { timeout: SPRING_TIMEOUT }).toBe(6 * ITEM);
    // One tick per scroll frame that changes row, so a slow frame can cross two rows at once.
    expect(await ticks()).toBeGreaterThanOrEqual(1);
    expect(await ticks()).toBeLessThanOrEqual(5);
  });

  test("without a vibration API the tick falls back quietly and the wheel still works", async ({
    page,
  }) => {
    const errors: string[] = [];
    await page.addInitScript(() => {
      const w = window as unknown as { leaked: number };
      w.leaked = 0;
      document.addEventListener("click", (event) => {
        if (!event.isTrusted) w.leaked++;
      });
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "vibrate", { configurable: true, value: undefined });
    });
    await page.goto("/registry");
    const dialog = await openByName(page, "Pick fruit");
    const fruit = dialog.getByRole("listbox", { name: "Fruit" });
    await fruit.focus();
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => top(fruit), { timeout: SPRING_TIMEOUT }).toBe(2 * ITEM);
    expect(await page.locator("head > label").count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { leaked: number }).leaked)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("date wheels follow the locale order and clamp the day to the month", async ({ page }) => {
    const dialog = await openByName(page, /Jan 31, 2024/);
    const names = await dialog.getByRole("listbox").evaluateAll((els) =>
      els.map((el) => el.getAttribute("aria-label")),
    );
    expect(names).toEqual(["Month", "Day", "Year"]);
    const day = dialog.getByRole("listbox", { name: "Day" });
    await expect(day.getByRole("option")).toHaveCount(31);

    await dialog.getByRole("option", { name: "February" }).click();
    await expect(day.getByRole("option")).toHaveCount(29); // 2024 is a leap year
    await expect(day.getByRole("option", { name: "29" })).toHaveAttribute("aria-selected", "true");

    await dialog.getByRole("option", { name: "2023" }).click();
    await expect(day.getByRole("option")).toHaveCount(28);
    await expect(day.getByRole("option", { name: "28" })).toHaveAttribute("aria-selected", "true");

    await dialog.getByRole("button", { name: "Done" }).click();
    await closed(page);
    await expect(page.getByTestId("date-value")).toHaveText("2023-02-28");
  });
});

test.describe("picker-wheel touch", () => {
  test("a wheel snaps its own rows and keeps overscroll from the sheet", async ({ page }) => {
    await page.goto("/registry");
    const dialog = await openByName(page, "Pick fruit");
    const style = await dialog
      .getByRole("listbox", { name: "Fruit" })
      .evaluate((el) => {
        const { scrollSnapType, overscrollBehaviorY } = getComputedStyle(el);
        return { scrollSnapType, overscrollBehaviorY };
      });
    expect(style.scrollSnapType).toBe("y mandatory");
    expect(style.overscrollBehaviorY).toBe("contain");
  });

  test("flinging a wheel snaps to a row and never moves the sheet", async ({
    page,
    browserName,
  }) => {
    // Synthesized touch gestures leave the wheel unmoved on headless Linux.
    test.skip(
      browserName !== "chromium" || process.platform === "linux",
      "needs CDP scroll gestures that reach the wheel",
    );
    await page.goto("/registry");
    const dialog = await openByName(page, "Pick fruit");
    const fruit = dialog.getByRole("listbox", { name: "Fruit" });
    const panel = page.locator("[data-slot='picker-sheet-content']");
    const panelBefore = await panel.boundingBox();
    const box = await fruit.boundingBox();
    expect(box && panelBefore).toBeTruthy();
    if (!box) return;

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.synthesizeScrollGesture", {
      x: Math.round(box.x + box.width / 2),
      y: Math.round(box.y + box.height / 2),
      yDistance: -120, // finger up: later rows
      speed: 600,
      gestureSourceType: "touch",
    });
    await expect.poll(async () => (await top(fruit)) % ITEM).toBe(0);
    expect(await top(fruit)).toBeGreaterThanOrEqual(ITEM);
    const settled = Math.round((await top(fruit)) / ITEM);
    await expect(fruit.getByRole("option").nth(settled)).toHaveAttribute("aria-selected", "true");

    // Fling the other way past the first row: the wheel stops, the sheet stays.
    // A synthesized gesture can travel as little as one row under load, so
    // repeat until the wheel reaches its end; the sheet must hold throughout.
    await expect(async () => {
      await cdp.send("Input.synthesizeScrollGesture", {
        x: Math.round(box.x + box.width / 2),
        y: Math.round(box.y + box.height / 2),
        yDistance: 600,
        speed: 3000,
        gestureSourceType: "touch",
      });
      await expect.poll(() => top(fruit), { timeout: 1_500 }).toBe(0);
    }).toPass({ timeout: 20_000 });
    const panelAfter = await panel.boundingBox();
    expect(Math.abs((panelAfter?.y ?? 0) - (panelBefore?.y ?? 0))).toBeLessThan(2);
    await expect(dialog).toHaveAttribute("data-scrollsheet-state", "open");
  });
});
