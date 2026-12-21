import { describe, it, expect } from "vitest";
import {
  sheets,
  computeAadhaarSideBySide,
  computeAadhaarTopBottom,
  computePassportGrid,
  type Placement,
  type Sheet,
} from "../src/lib/layout";
const opts = { marginMm: 4, gapMm: 6, scale: 100 };
function contained(p: Placement, s: Sheet) {
  expect(p.xMm).toBeGreaterThanOrEqual(-1e-8);
  expect(p.yMm).toBeGreaterThanOrEqual(-1e-8);
  expect(p.xMm + p.wMm).toBeLessThanOrEqual(s.widthMm + 1e-8);
  expect(p.yMm + p.hMm).toBeLessThanOrEqual(s.heightMm + 1e-8);
}
describe("Aadhaar fitting", () => {
  for (const [name, fit] of Object.entries({
    horizontal: computeAadhaarSideBySide,
    vertical: computeAadhaarTopBottom,
  })) {
    it(name + " preserves independent aspect ratios and gaps", () => {
      for (const s of Object.values(sheets))
        for (const ratio of [0.2, 1, 1.585, 5])
          for (const scale of [50, 100]) {
            const [a, b] = fit(s, ratio, 1 / ratio, { ...opts, scale });
            contained(a, s);
            contained(b, s);
            expect(a.wMm / a.hMm).toBeCloseTo(ratio);
            expect(b.wMm / b.hMm).toBeCloseTo(1 / ratio);
            expect(
              name === "horizontal"
                ? b.xMm - a.xMm - a.wMm
                : b.yMm - a.yMm - a.hMm,
            ).toBeGreaterThanOrEqual(opts.gapMm - 1e-8);
          }
    });
  }
  it("centres the two 69.2 mm slots", () => {
    const [a, b] = computeAadhaarSideBySide(sheets["4X6"], 2, 2, opts);
    expect(a.wMm).toBeCloseTo(69.2);
    expect(a.xMm).toBeCloseTo(4);
    expect(b.xMm - a.xMm - a.wMm).toBeCloseTo(6);
  });
  it("fits an actual size card on A4", () => {
    const [a] = computeAadhaarSideBySide(sheets.A4, 85.6 / 54, 2, {
      ...opts,
      actualSize: true,
    });
    expect(a.wMm).toBeCloseTo(85.6);
    expect(a.hMm).toBeCloseTo(54);
  });
  it("contains wide, tall, and background-heavy photos at full slot scale without forcing 85.6:54", () => {
    const wide = 2.4; // e.g. 480x200
    const tall = 0.5; // e.g. 200x400
    const withBackground = 0.75; // e.g. 450x600 phone photo with surrounding desk

    for (const s of Object.values(sheets)) {
      const maxW = (s.widthMm - 2 * opts.marginMm - opts.gapMm) / 2;
      const maxH = s.heightMm - 2 * opts.marginMm;

      for (const [aRatio, bRatio] of [
        [wide, tall],
        [withBackground, wide],
        [tall, withBackground],
      ] as const) {
        const [a, b] = computeAadhaarSideBySide(s, aRatio, bRatio, opts);
        contained(a, s);
        contained(b, s);
        expect(a.wMm / a.hMm).toBeCloseTo(aRatio);
        expect(b.wMm / b.hMm).toBeCloseTo(bRatio);
        // Each slot scales to fit width or height, whichever limits first.
        expect(Math.max(a.wMm / maxW, a.hMm / maxH)).toBeCloseTo(1);
        expect(Math.max(b.wMm / maxW, b.hMm / maxH)).toBeCloseTo(1);
      }
    }
  });
});
describe("Passport grid", () => {
  for (const [paper, s] of Object.entries(sheets))
    it(
      paper + " keeps every requested photo upright, contained, and separate",
      () => {
        const max = paper === "A4" ? 32 : 8;
        for (let copies = 1; copies <= max; copies++)
          for (const marginMm of [0, 4, 20]) {
            const grid = computePassportGrid(s, {
              copies,
              photoMm: { w: 35, h: 45 },
              marginMm,
              gapMm: 6,
            });
            expect(grid).toHaveLength(copies);
            grid.forEach((p, i) => {
              contained(p, s);
              expect([p.wMm, p.hMm]).toEqual([35, 45]);
              for (const other of grid.slice(i + 1))
                expect(
                  other.xMm >= p.xMm + 35 - 1e-8 ||
                    other.yMm >= p.yMm + 45 - 1e-8,
                ).toBe(true);
            });
          }
      },
    );
  it("centres a four by two block", () => {
    const grid = computePassportGrid(sheets["4X6"], {
      ...opts,
      copies: 8,
      photoMm: { w: 35, h: 45 },
    });
    expect(grid[3].yMm).toBe(grid[0].yMm);
    expect(grid[4].xMm).toBe(grid[0].xMm);
    expect(grid[0].xMm).toBeCloseTo(4);
    expect(grid[7].yMm + 45 + grid[0].yMm).toBeCloseTo(101.6);
  });
});
