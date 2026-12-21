import { expect, test } from "@playwright/test";
import { openOverlayByTrigger } from "../helpers";

/**
 * Select, popover and tooltip libraries portal their popup to <body>. A modal
 * sheet is in the top layer and makes the rest of the page inert, so a popup
 * there is covered and unreachable. Portaled into the sheet's own host element
 * it sits in the same top layer, above the panel.
 */

for (const name of ["Portaled child", "Portaled child non-modal"]) {
  test(`${name}: a popup portaled into the sheet host is clickable and keeps the sheet open`, async ({
    page,
  }) => {
    await page.goto("/");
    const overlay = await openOverlayByTrigger(page, name);
    await overlay.getByRole("button", { name: "Layer popup" }).click();
    const pick = page.getByTestId("popup").getByRole("button", { name: "Pick" });
    await pick.click();
    await expect(page.getByTestId("picked")).toHaveText("layer");
    await page.waitForTimeout(300);
    await expect(overlay).toHaveAttribute("data-scrollsheet-state", "open");
    await expect(overlay).not.toHaveAttribute("data-scrollsheet-dragging", "");
  });
}

test("a popup portaled to <body> is unreachable under a modal sheet", async ({ page }) => {
  await page.goto("/");
  const overlay = await openOverlayByTrigger(page, "Portaled child");
  await overlay.getByRole("button", { name: "Body popup" }).click();
  const popup = page.getByTestId("popup");
  await expect(popup).toBeAttached();
  const reachable = await popup.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return !!hit && el.contains(hit);
  });
  expect(reachable).toBe(false);
});
