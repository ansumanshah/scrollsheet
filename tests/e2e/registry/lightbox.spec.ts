import { expect, test, type Page } from "@playwright/test";

const TIMEOUT = 3000;

const viewer = (page: Page) => page.getByRole("dialog", { name: "Photo viewer" });
const counter = (page: Page) => viewer(page).locator("[data-slot=lightbox-counter]");
const activeZoom = (page: Page) =>
  viewer(page).locator('[data-slot=lightbox-slide][aria-hidden="false"] [data-slot=lightbox-zoom]');
const thumb = (page: Page, n: number) => page.getByRole("button", { name: `Open Photo ${n}` });

/** A View Transition's overlay swallows clicks until it finishes. */
async function noActiveTransition(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          try {
            return document.documentElement.matches(":active-view-transition");
          } catch {
            return false;
          }
        }),
      { timeout: TIMEOUT },
    )
    .toBe(false);
}

/**
 * Paging input is ignored until the track has been quiet for 80ms and sits
 * on a slide boundary, so wait for both before the next input.
 */
async function settled(page: Page) {
  await viewer(page)
    .locator("[data-slot=lightbox-track]")
    .evaluate(
      (track) =>
        new Promise<void>((resolve) => {
          let timer = window.setTimeout(check, 150);
          function check() {
            if (Math.abs(track.scrollLeft / track.clientWidth - Math.round(track.scrollLeft / track.clientWidth)) > 0.01) {
              timer = window.setTimeout(check, 50);
              return;
            }
            track.removeEventListener("scroll", restart);
            resolve();
          }
          function restart() {
            window.clearTimeout(timer);
            timer = window.setTimeout(check, 150);
          }
          track.addEventListener("scroll", restart);
        }),
    );
}

async function openPhoto(page: Page, n: number) {
  await thumb(page, n).click();
  await expect(viewer(page)).toHaveAttribute("data-scrollsheet-state", "open", { timeout: TIMEOUT });
  await noActiveTransition(page);
  await expect(counter(page)).toHaveText(`${n} / 4`);
  await settled(page);
}

async function wheel(page: Page, deltaY: number) {
  await activeZoom(page).evaluate(
    (el, dy) =>
      el.dispatchEvent(new WheelEvent("wheel", { deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true })),
    deltaY,
  );
}

async function closed(page: Page) {
  await expect(page.locator("dialog.scrollsheet-dialog")).toHaveCount(0, { timeout: TIMEOUT });
}

test.describe("lightbox", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/registry");
  });

  test("opens on the slide of the pressed thumbnail and reports the index", async ({ page }) => {
    await openPhoto(page, 3);
    await expect(viewer(page).locator('[data-slot=lightbox-slide][aria-hidden="false"] img')).toHaveAttribute(
      "alt",
      "Sample photo 3",
    );
    await expect(viewer(page).getByText("Photo 3", { exact: true })).toBeVisible();
    await expect(page.getByTestId("lightbox-index")).toHaveText("2");
  });

  test("arrow keys, Home, End and the nav buttons page and the counter follows", async ({ page }) => {
    await openPhoto(page, 1);
    await expect(viewer(page).getByRole("button", { name: "Previous photo" })).toBeDisabled();
    await page.keyboard.press("ArrowRight");
    await expect(counter(page)).toHaveText("2 / 4");
    await settled(page);
    await page.keyboard.press("End");
    await expect(counter(page)).toHaveText("4 / 4");
    await expect(viewer(page).getByRole("button", { name: "Next photo" })).toBeDisabled();
    await settled(page);
    await page.keyboard.press("ArrowLeft");
    await expect(counter(page)).toHaveText("3 / 4");
    await settled(page);
    await viewer(page).getByRole("button", { name: "Previous photo" }).click();
    await expect(counter(page)).toHaveText("2 / 4");
    await settled(page);
    await viewer(page).getByRole("button", { name: "Next photo" }).click();
    await expect(counter(page)).toHaveText("3 / 4");
    await settled(page);
    await page.keyboard.press("Home");
    await expect(counter(page)).toHaveText("1 / 4");
    await expect(page.getByTestId("lightbox-index")).toHaveText("0");
  });

  test("zoom buttons and the + - 0 keys zoom the active photo", async ({ page }) => {
    await openPhoto(page, 2);
    const zoomOut = viewer(page).getByRole("button", { name: "Zoom out" });
    await expect(zoomOut).toBeDisabled();
    await viewer(page).getByRole("button", { name: "Zoom in" }).click();
    await expect(activeZoom(page)).toHaveAttribute("data-zoomed", "true");
    await zoomOut.click();
    await expect(activeZoom(page)).not.toHaveAttribute("data-zoomed");
    await page.keyboard.press("+");
    await expect(activeZoom(page)).toHaveAttribute("data-zoomed", "true");
    await page.keyboard.press("-");
    await expect(activeZoom(page)).not.toHaveAttribute("data-zoomed");
    await page.keyboard.press("=");
    await page.keyboard.press("=");
    await expect(activeZoom(page)).toHaveAttribute("data-zoomed", "true");
    await page.keyboard.press("0");
    await expect(activeZoom(page)).not.toHaveAttribute("data-zoomed");
  });

  test("while zoomed the track stops paging and arrow keys pan inside the photo", async ({ page }) => {
    await openPhoto(page, 2);
    await page.keyboard.press("+");
    await expect(activeZoom(page)).toHaveAttribute("data-zoomed", "true");
    await expect(viewer(page).locator("[data-slot=lightbox-track]")).toHaveCSS("overflow-x", "hidden");
    const before = await activeZoom(page).evaluate((el) => el.scrollLeft);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => activeZoom(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
    await page.keyboard.press("End");
    await page.waitForTimeout(200);
    await expect(counter(page)).toHaveText("2 / 4");
    await page.keyboard.press("0");
    await expect(activeZoom(page)).not.toHaveAttribute("data-zoomed");
  });

  test("Escape closes and focuses the thumbnail of the slide that was active", async ({ page }) => {
    await openPhoto(page, 1);
    await page.keyboard.press("ArrowRight");
    await expect(counter(page)).toHaveText("2 / 4");
    await settled(page);
    await page.keyboard.press("Escape");
    await closed(page);
    await expect(thumb(page, 2)).toBeFocused();
    await expect(page.getByTestId("lightbox-index")).toHaveText("none");
  });

  test("the close button closes and focuses the thumbnail of the slide that was active", async ({ page }) => {
    await openPhoto(page, 3);
    await page.keyboard.press("ArrowLeft");
    await expect(counter(page)).toHaveText("2 / 4");
    await settled(page);
    await viewer(page).getByRole("button", { name: "Close viewer" }).click();
    await closed(page);
    await expect(thumb(page, 2)).toBeFocused();
  });

  test("a short wheel pull springs back and a long one dismisses", async ({ page }) => {
    await openPhoto(page, 2);
    await wheel(page, 45);
    await expect(viewer(page)).toHaveAttribute("data-lightbox-pulling", "");
    await expect(viewer(page)).not.toHaveAttribute("data-lightbox-pulling");
    await expect(activeZoom(page).locator("[data-slot=lightbox-media]")).toHaveCSS("transform", "none");
    await expect(viewer(page)).toBeVisible();
    await wheel(page, 150);
    await closed(page);
    await expect(thumb(page, 2)).toBeFocused();
  });
});

test.describe("lightbox with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("opens and closes without starting a view transition", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { transitions: number };
      w.transitions = 0;
      const native = (document as Document & { startViewTransition?: (cb: () => void) => unknown })
        .startViewTransition;
      if (!native) return;
      Object.defineProperty(document, "startViewTransition", {
        configurable: true,
        value(this: Document, cb: () => void) {
          w.transitions++;
          return native.call(this, cb);
        },
      });
    });
    await page.goto("/registry");
    await openPhoto(page, 2);
    await viewer(page).getByRole("button", { name: "Close viewer" }).click();
    await closed(page);
    await expect(thumb(page, 2)).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { transitions: number }).transitions)).toBe(0);
  });
});

test("in a right-to-left page it opens on the pressed photo and still pages", async ({ page }) => {
  await page.goto("/registry");
  await page.evaluate(() => (document.documentElement.dir = "rtl"));
  await openPhoto(page, 3);
  await settled(page);
  const shown = await viewer(page)
    .locator("[data-slot=lightbox-track]")
    .evaluate((track) => Math.round(track.scrollLeft / track.clientWidth));
  expect(shown).toBe(2);
  await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("4 / 4", { timeout: TIMEOUT });
});

test("a controlled index set while the viewer is closing opens that photo once the close is done", async ({
  page,
}) => {
  await page.goto("/registry?lightbox=controlled");
  await openPhoto(page, 1);
  await page.keyboard.press("Escape");
  // The parent hears null when the photo is hidden, which is before the close
  // morph ends. An index set earlier than that is paged to and then closed over.
  await expect(page.getByTestId("lightbox-index")).toHaveText("none", { timeout: TIMEOUT });
  await page.evaluate(() => (window as unknown as { setLightbox: (i: number) => void }).setLightbox(2));
  await expect(counter(page)).toHaveText("3 / 4", { timeout: TIMEOUT });
  await noActiveTransition(page);
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0, { timeout: TIMEOUT });
  await expect(page.getByTestId("lightbox-index")).toHaveText("none");
});
