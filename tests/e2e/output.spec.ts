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
test("aadhaar renders wide, tall, and background photos uncropped by default, and trims/resets optionally", async ({
  page,
}) => {
  async function makePng(
    width: number,
    height: number,
    bg: string,
    inner?: { x: number; y: number; w: number; h: number },
  ) {
    const base64 = await page.evaluate(
      ({ width, height, bg, inner }) => {
        const c = document.createElement("canvas");
        c.width = width;
        c.height = height;
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);
        // Distinct edge markers on all four corners to verify zero cropping.
        ctx.fillStyle = "#111827";
        ctx.fillRect(0, 0, 12, 12);
        ctx.fillRect(width - 12, 0, 12, 12);
        ctx.fillRect(0, height - 12, 12, 12);
        ctx.fillRect(width - 12, height - 12, 12, 12);
        if (inner) {
          ctx.fillStyle = "#f4f1ea";
          ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
          ctx.fillStyle = "#1f2937";
          ctx.fillRect(inner.x + 24, inner.y + 24, 120, 14);
          ctx.fillRect(inner.x + inner.w - 92, inner.y + 34, 68, 68);
        }
        return c.toDataURL("image/png").split(",")[1];
      },
      { width, height, bg, inner },
    );
    return {
      name: "aadhaar-test.png",
      mimeType: "image/png",
      buffer: Buffer.from(base64, "base64"),
    };
  }

  await page.goto("/aadhaar");

  // 1) Wide photo + Tall photo: default OFF, contain-fit preserves exact aspect ratios.
  const wide = await makePng(480, 200, "#dc2626");
  const tall = await makePng(200, 400, "#2563eb");
  await page.locator("input[type=file]").nth(0).setInputFiles(wide);
  await page.locator("input[type=file]").nth(1).setInputFiles(tall);

  const trimToggle = page.getByLabel("Trim background (optional)");
  await expect(trimToggle).toBeVisible();
  await expect(trimToggle).not.toBeChecked();
  await expect(
    page.getByRole("button", { name: "Reset to full photo", exact: true }),
  ).toBeVisible();

  const pairBoxes = await page.locator("canvas").evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext("2d")!;
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    const boxes = [
      [width, height, 0, 0],
      [width, height, 0, 0],
    ];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        const slot =
          r > 190 && g < 80 && b < 80 ? 0 : b > 190 && r < 80 && g < 120 ? 1 : -1;
        if (slot < 0) continue;
        boxes[slot][0] = Math.min(boxes[slot][0], x);
        boxes[slot][1] = Math.min(boxes[slot][1], y);
        boxes[slot][2] = Math.max(boxes[slot][2], x);
        boxes[slot][3] = Math.max(boxes[slot][3], y);
      }
    }
    return boxes;
  });
  expect((pairBoxes[0][2] - pairBoxes[0][0]) / (pairBoxes[0][3] - pairBoxes[0][1])).toBeCloseTo(2.4, 1);
  expect((pairBoxes[1][2] - pairBoxes[1][0]) / (pairBoxes[1][3] - pairBoxes[1][1])).toBeCloseTo(0.5, 1);

  // Turning Trim ON for photos without confident card edges shows fallback message & keeps full photo.
  await trimToggle.check();
  await expect(page.getByText("Couldn't detect card edges")).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "Reset to full photo", exact: true }).click();
  await expect(trimToggle).not.toBeChecked();

  // 2) Photo with lots of background: uncropped by default, optionally trims to card and resets.
  const desk = await makePng(450, 600, "#222933", {
    x: 66,
    y: 200,
    w: 317,
    h: 200,
  });
  await page.locator("input[type=file]").nth(0).setInputFiles(desk);
  await page.locator("input[type=file]").nth(1).setInputFiles(desk);
  await expect(trimToggle).not.toBeChecked();

  const measureSlotWidthRatio = () =>
    page.locator("canvas").evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const ctx = c.getContext("2d")!;
      const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
      let minX = width,
        maxX = 0,
        minY = height,
        maxY = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width / 2; x++) {
          const i = (y * width + x) * 4;
          if (data[i] < 248 && data[i + 1] < 248 && data[i + 2] < 248) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
          }
        }
      }
      return (maxX - minX) / (maxY - minY);
    });

  // Uncropped 450x600 photo preserves its own 0.75 aspect ratio.
  await expect.poll(measureSlotWidthRatio).toBeCloseTo(0.75, 1);

  // Turning Trim ON trims to the confident 85.6:54 card (~1.585).
  await trimToggle.check();
  await expect.poll(measureSlotWidthRatio, { timeout: 15000 }).toBeCloseTo(85.6 / 54, 1);

  // Reset to full photo undoes the trim and unchecks the toggle.
  await page.getByRole("button", { name: "Reset to full photo", exact: true }).click();
  await expect(trimToggle).not.toBeChecked();
  await expect.poll(measureSlotWidthRatio).toBeCloseTo(0.75, 1);
});
