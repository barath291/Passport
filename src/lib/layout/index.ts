import type { Paper } from "../api/contract";
export type Sheet = { widthMm: number; heightMm: number };
export type Placement = {
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  rotate90?: boolean;
};
export const sheets: Record<Paper, Sheet> = {
  "4X6": { widthMm: 152.4, heightMm: 101.6 },
  A4: { widthMm: 297, heightMm: 210 },
};
export type FitOptions = {
  marginMm: number;
  gapMm: number;
  scale: number;
  actualSize?: boolean;
};
const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);
function fitPair(
  sheet: Sheet,
  aspects: [number, number],
  options: FitOptions,
  stack: boolean,
): [Placement, Placement] {
  const margin = clamp(
    options.marginMm,
    0,
    Math.min(sheet.widthMm, sheet.heightMm) / 2 - 1,
  );
  const width = sheet.widthMm - 2 * margin,
    height = sheet.heightMm - 2 * margin;
  const gap = clamp(options.gapMm, 0, (stack ? height : width) - 1);
  const w = stack ? width : (width - gap) / 2,
    h = stack ? (height - gap) / 2 : height;
  function fit(index: 0 | 1): Placement {
    const aspect = aspects[index];
    if (!Number.isFinite(aspect) || aspect <= 0)
      throw new RangeError("Invalid photo aspect ratio");
    const scale = clamp(options.scale, 50, 100) / 100;
    const wMm =
      Math.min(
        w,
        h * aspect,
        options.actualSize ? 85.6 : Infinity,
        options.actualSize ? 54 * aspect : Infinity,
      ) * scale;
    const hMm = wMm / aspect;
    return {
      xMm: margin + (stack ? 0 : index * (w + gap)) + (w - wMm) / 2,
      yMm: margin + (stack ? index * (h + gap) : 0) + (h - hMm) / 2,
      wMm,
      hMm,
    };
  }
  return [fit(0), fit(1)];
}
export const computeAadhaarSideBySide = (
  sheet: Sheet,
  front: number,
  back: number,
  options: FitOptions,
) => fitPair(sheet, [front, back], options, false);
export const computeAadhaarTopBottom = (
  sheet: Sheet,
  front: number,
  back: number,
  options: FitOptions,
) => fitPair(sheet, [front, back], options, true);
type GridOptions = {
  copies: number;
  photoMm: { w: number; h: number };
  marginMm: number;
  gapMm: number;
};
export function computePassportGrid(
  sheet: Sheet,
  { copies, photoMm: { w, h }, marginMm, gapMm }: GridOptions,
): Placement[] {
  if (w <= 0 || h <= 0 || !Number.isFinite(w + h))
    throw new RangeError("Invalid photo size");
  const maxCols = Math.floor(sheet.widthMm / w),
    maxRows = Math.floor(sheet.heightMm / h);
  const count = clamp(Math.floor(copies), 0, maxCols * maxRows);
  if (!count) return [];
  const cols = Math.min(count, maxCols, count <= 8 ? 4 : maxCols),
    rows = Math.ceil(count / cols);
  const freeW = sheet.widthMm - cols * w,
    freeH = sheet.heightMm - rows * h;
  // Preserve physical photo dimensions first, printable margins second, requested gap third.
  const margin = clamp(marginMm, 0, Math.min(freeW, freeH) / 2);
  const gap = Math.max(
    0,
    Math.min(
      gapMm,
      cols > 1 ? (freeW - 2 * margin) / (cols - 1) : Infinity,
      rows > 1 ? (freeH - 2 * margin) / (rows - 1) : Infinity,
    ),
  );
  const x = (freeW - (cols - 1) * gap) / 2,
    y = (freeH - (rows - 1) * gap) / 2;
  return Array.from({ length: count }, (_, i) => ({
    xMm: x + (i % cols) * (w + gap),
    yMm: y + Math.floor(i / cols) * (h + gap),
    wMm: w,
    hMm: h,
  }));
}
