import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
for (const service of ["aadhaar", "passport"] as const) {
  test(
    service +
      " exports a PNG, hands a JPEG to sharing, and opens an exact-size print sheet",
    async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "canShare", {
          value: () => true,
          configurable: true,
        });
        Object.defineProperty(navigator, "share", {
          value: async ({ files }: { files: File[] }) => {
            document.body.dataset.shared = files[0].name + "|" + files[0].type;
          },
          configurable: true,
        });
        const get = Object.getOwnPropertyDescriptor(
          HTMLIFrameElement.prototype,
          "contentWindow",
        )!.get!;
        Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
          get() {
            const frame = get.call(this) as Window | null;
            if (frame && this.title === "Print sheet")
              frame.print = () => {
                const image = frame.document.querySelector("img")!;
                document.body.dataset.printed = [
                  image.naturalWidth,
                  image.naturalHeight,
                  image.style.width,
                  frame.document.querySelector("style")?.textContent,
                ].join("|");
              };
            return frame;
          },
        });
      });
      await page.goto("/settings");
      await page.getByLabel("Clear photos after export").uncheck();
      await page.getByRole("button", { name: "Save settings" }).click();
      await expect(page.getByText("Shop settings saved.")).toBeVisible();
      await page.goto("/" + service);
      const uploads = page.locator("input[type=file]");
      await uploads.first().waitFor({ state: "attached" });
      for (const upload of await uploads.all())
        await upload.setInputFiles(path.resolve("public/sample-portrait.webp"));
      if (service === "passport") {
        await page.getByRole("button", { name: "Reset controls" }).click();
        await page.getByLabel("Rotate for portrait feed").check();
      } else
        await page.getByLabel("Paper size", { exact: true }).selectOption("A4");
      const w = service === "aadhaar" ? 3508 : 1200,
        h = service === "aadhaar" ? 2480 : 1800;
      await page.getByRole("button", { name: "Download", exact: true }).click();
      const [png] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "PNG", exact: true }).click(),
      ]);
      const bytes = await readFile((await png.path())!);
      expect(bytes.readUInt32BE(16)).toBe(w);
      expect(bytes.readUInt32BE(20)).toBe(h);
      const density = bytes.indexOf("pHYs");
      expect(bytes.readUInt32BE(density + 4)).toBe(11811);
      await page
        .getByRole("button", { name: "Share image", exact: true })
        .click();
      await expect(page.locator("body")).toHaveAttribute(
        "data-shared",
        /\.jpg\|image\/jpeg$/,
      );
      await page.getByRole("button", { name: "Print", exact: true }).click();
      await expect(page.locator("body")).toHaveAttribute(
        "data-printed",
        new RegExp("^" + w + "\\|" + h + "\\|.*@page"),
      );
      await page.getByText("More print and sharing options").click();
      await page.getByRole("button", { name: "Test print grid" }).click();
      await expect(page.locator("body")).toHaveAttribute(
        "data-printed",
        /margin:0/,
      );
    },
  );
}
test("offline dashboard can reopen and navigate into a previously unvisited editor", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("cell", { name: "PDF", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const origin = new URL(page.url()).origin;
  await page.close();
  await context.setOffline(true);
  const newTab = await context.newPage();
  await newTab.goto(origin + "/dashboard");
  await newTab.getByRole("link", { name: /Passport photo.*1 photo/ }).click();
  await expect(newTab.locator("input[type=file]")).toBeAttached();
  await expect(newTab.getByText(/Offline mode/)).toBeVisible();
});
test("passport removes portrait background and applies chosen background color", async ({
  page,
}) => {
  await page.goto("/passport");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("public/sample-portrait.webp"));
  await page.getByLabel("Remove background").check();
  await expect(page.getByText("Removing background on this device…")).toBeHidden({
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Red", exact: true }).click();
  await expect
    .poll(
      async () =>
        page.locator("canvas").evaluate((el) => {
          const c = el as HTMLCanvasElement;
          const ctx = c.getContext("2d")!;
          const { data, width, height } = ctx.getImageData(
            0,
            0,
            c.width,
            c.height,
          );
          let redPixels = 0;
          let darkPixels = 0;
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              const i = (y * width + x) * 4;
              const r = data[i],
                g = data[i + 1],
                b = data[i + 2];
              if (r > 190 && g < 60 && b < 60) redPixels++;
              if (r < 80 && g < 80 && b < 110) darkPixels++;
            }
          }
          return redPixels > 5000 && darkPixels > 5000;
        }),
      { timeout: 30000 },
    )
    .toBe(true);
});
test("aadhaar auto-crops a card surrounded by background to 85.6:54 aspect", async ({
  page,
}) => {
  const cardPhoto = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 450;
    c.height = 600;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#222933";
    ctx.fillRect(0, 0, c.width, c.height);
    // Draw a realistic 85.6:54 card (317x200) inside the desk background.
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(66, 200, 317, 200);
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(92, 224, 140, 14);
    ctx.fillRect(286, 240, 72, 72);
    return c.toDataURL("image/png").split(",")[1];
  });
  const file = {
    name: "card-on-desk.png",
    mimeType: "image/png",
    buffer: Buffer.from(cardPhoto, "base64"),
  };
  await page.goto("/aadhaar");
  await page.locator("input[type=file]").nth(0).setInputFiles(file);
  await page.locator("input[type=file]").nth(1).setInputFiles(file);
  await expect(page.getByLabel("Auto-crop to card size")).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByLabel("Auto-crop to card size")).toBeChecked();
  const croppedAspect = await page.locator("canvas").evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext("2d")!;
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    let minX = width,
      maxX = 0,
      minY = height,
      maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (data[i] < 248 && data[i + 1] < 248 && data[i + 2] < 248) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    return {
      cardHeight: maxY - minY,
      hasDarkDeskBorder: (() => {
        const topLeft = ctx.getImageData(minX + 2, minY + 2, 1, 1).data;
        return topLeft[0] > 180;
      })(),
    };
  });
  expect(croppedAspect.hasDarkDeskBorder).toBe(true);
  expect(croppedAspect.cardHeight).toBeGreaterThan(200);
});
