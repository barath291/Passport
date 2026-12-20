import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { jobInputSchema } from "../../src/lib/api/contract";
async function photo(page: Page, width: number, height: number, color: string) {
  const data = await page.evaluate(
    ({ width, height, color }) => {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#222";
      ctx.fillRect(width * 0.45, height * 0.3, width * 0.1, height * 0.2);
      return c.toDataURL().split(",")[1];
    },
    { width, height, color },
  );
  return {
    name: "private-customer-photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  };
}
function watchWrites(context: BrowserContext) {
  const writes: { url: string; body: Buffer | null }[] = [];
  context.on("request", (r) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method()))
      writes.push({ url: new URL(r.url()).pathname, body: r.postDataBuffer() });
  });
  return writes;
}
function verifyPrivate(writes: ReturnType<typeof watchWrites>) {
  for (const w of writes) {
    expect(w.url).toBe("/api/jobs");
    const job = JSON.parse(w.body!.toString());
    expect(jobInputSchema.safeParse(job).success).toBe(true);
    expect(w.body!.byteLength).toBeLessThan(500);
    expect(w.body!.toString()).not.toContain("private-customer");
  }
}
async function downloadFormat(page: Page, format: string) {
  await page.getByRole("button", { name: "Download", exact: true }).click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: format, exact: true }).click(),
  ]);
  return {
    name: file.suggestedFilename(),
    bytes: await readFile((await file.path())!),
  };
}
test("Aadhaar preserves both aspects, exports a 300 DPI JPEG, and records only metadata", async ({
  page,
  context,
}) => {
  const writes = watchWrites(context);
  await page.goto("/aadhaar");
  await page
    .locator("input[type=file]")
    .nth(0)
    .setInputFiles(await photo(page, 400, 200, "#ff0000"));
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toBeDisabled();
  await page
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles(await photo(page, 150, 300, "#0000ff"));
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toBeEnabled();
  const extents = await page.locator("canvas").evaluate((c) => {
    const canvas = c as HTMLCanvasElement,
      ctx = canvas.getContext("2d")!,
      w = canvas.width,
      h = canvas.height,
      d = ctx.getImageData(0, 0, w, h).data;
    const boxes = [
      [w, h, 0, 0],
      [w, h, 0, 0],
    ];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4,
          a = d[i],
          b = d[i + 2];
        const n = a > 240 && b < 10 ? 0 : b > 240 && a < 10 ? 1 : -1;
        if (n < 0) continue;
        const box = boxes[n];
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
    return boxes;
  });
  expect(extents[0][2]).toBeLessThan(extents[1][0]);
  for (const [i, ratio] of [2, 0.5].entries()) {
    const [x, y, X, Y] = extents[i];
    expect((X - x) / (Y - y)).toBeCloseTo(ratio, 1);
  }
  const { bytes, name } = await downloadFormat(page, "JPEG");
  expect(name).toMatch(/^Aadhaar_4x6_.*\.jpg$/);
  expect(bytes.readUInt16BE(14)).toBe(300);
  expect(bytes.readUInt16BE(16)).toBe(300);
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toBeDisabled();
  await page.goto("/history");
  await expect(page.getByRole("cell", { name: "JPEG" }).first()).toBeVisible();
  expect(writes.filter((w) => w.url === "/api/jobs").length).toBeGreaterThan(0);
  verifyPrivate(writes);
});
test("Passport exports eight upright copies as a physical-size PDF after going offline", async ({
  page,
  context,
}) => {
  const writes = watchWrites(context);
  await page.goto("/passport");
  await page
    .locator("input[type=file]")
    .setInputFiles(await photo(page, 350, 450, "#880000"));
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toBeEnabled();
  await expect(page.getByRole("spinbutton", { name: "Copies" })).toHaveValue(
    "8",
  );
  await context.setOffline(true);
  await expect(page.getByText(/Offline mode/)).toBeVisible();
  const { bytes, name } = await downloadFormat(page, "PDF");
  expect(name).toMatch(/^Passport_4x6_.*\.pdf$/);
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPages()[0].getWidth()).toBeCloseTo(432, 8);
  expect(doc.getPages()[0].getHeight()).toBeCloseTo(288, 8);
  verifyPrivate(writes);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Passport photo" }),
  ).toBeVisible();
  await expect(page.locator("input[type=file]")).toBeAttached();
  await context.setOffline(false);
  await page.goto("/history");
  await expect(page.getByRole("cell", { name: "PDF" }).first()).toBeVisible();
  verifyPrivate(writes);
});
test("Settings, Tamil, mobile navigation and mock owner login", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings");
  await page.getByLabel("Shop name", { exact: true }).fill("Corner Print");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Shop settings saved.")).toBeVisible();
  await page.getByRole("button", { name: "Switch to Tamil" }).click();
  await expect(
    page.getByRole("heading", { name: "அமைப்புகள்", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/login$/);
  await page.goto("/aadhaar");
  await expect(page).toHaveURL(/login$/);
  await page.getByLabel("Password", { exact: true }).fill("studio1234");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("A temporary demo link needs consent and can be opened in a second tab", async ({
  page,
  context,
}) => {
  const writes = watchWrites(context);
  await page.goto("/passport");
  await page
    .locator("input[type=file]")
    .setInputFiles(await photo(page, 350, 450, "#638b5a"));
  await page.getByText("More print and sharing options").click();
  await page.getByRole("button", { name: "Create temporary link" }).click();
  expect(writes.some((w) => w.url === "/api/shares")).toBe(false);
  await page.getByRole("button", { name: "Confirm and create link" }).click();
  const url = await page
    .getByRole("link", { name: "Open sheet" })
    .getAttribute("href");
  expect(url).toContain("/s/");
  const viewer = await context.newPage();
  await viewer.goto(url!);
  await expect(
    viewer.getByRole("link", { name: "Download sheet" }),
  ).toBeVisible();
  expect(writes.filter((w) => w.url === "/api/shares")).toHaveLength(1);
});
