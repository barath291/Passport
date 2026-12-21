import { loadElement, type Photo } from ".";

export type Point = { x: number; y: number };
export type CardQuad = [Point, Point, Point, Point];

const ID1_ASPECT = 85.6 / 54; // ~1.5852

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function orderQuad(corners: Point[]): CardQuad {
  const cx = corners.reduce((s, p) => s + p.x, 0) / 4;
  const cy = corners.reduce((s, p) => s + p.y, 0) / 4;
  const sorted = [...corners].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );
  let tlIndex = 0;
  let minSum = Infinity;
  for (let i = 0; i < 4; i++) {
    const sum = sorted[i].x + sorted[i].y;
    if (sum < minSum) {
      minSum = sum;
      tlIndex = i;
    }
  }
  return [
    sorted[tlIndex],
    sorted[(tlIndex + 1) % 4],
    sorted[(tlIndex + 2) % 4],
    sorted[(tlIndex + 3) % 4],
  ];
}

function findProjectionPeaks(
  proj: Float32Array,
  minDistance: number,
  maxPeaks: number,
): number[] {
  const peaks: { idx: number; val: number }[] = [];
  for (let i = 2; i < proj.length - 2; i++) {
    const v = proj[i];
    if (
      v > 0 &&
      v >= proj[i - 1] &&
      v >= proj[i + 1] &&
      v >= proj[i - 2] &&
      v >= proj[i + 2]
    ) {
      peaks.push({ idx: i, val: v });
    }
  }
  peaks.sort((a, b) => b.val - a.val);
  const chosen: number[] = [];
  for (const p of peaks) {
    if (chosen.every((c) => Math.abs(c - p.idx) >= minDistance)) {
      chosen.push(p.idx);
      if (chosen.length >= maxPeaks) break;
    }
  }
  return chosen.sort((a, b) => a - b);
}

function evaluateSegment(
  p0: Point,
  p1: Point,
  qcx: number,
  qcy: number,
  w: number,
  h: number,
  rgba: Uint8ClampedArray,
  gray: Uint8Array,
  gx: Float32Array,
  gy: Float32Array,
  mag: Float32Array,
  edgeThresh: number,
) {
  const len = dist(p0, p1);
  if (len < 16) return null;
  const tx = (p1.x - p0.x) / len;
  const ty = (p1.y - p0.y) / len;
  // Ensure (nx, ny) always points inward toward the quad center.
  const midX = (p0.x + p1.x) / 2;
  const midY = (p0.y + p1.y) / 2;
  let nx = -ty;
  let ny = tx;
  if ((qcx - midX) * nx + (qcy - midY) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const samples = Math.max(20, Math.min(44, Math.round(len / 4)));

  let hits = 0;
  let magSum = 0;
  let contrastSum = 0;
  let rgbDiffSum = 0;
  let validContrast = 0;
  const pts: Point[] = [];

  for (let k = 1; k < samples; k++) {
    const f = k / samples;
    const sx = p0.x + (p1.x - p0.x) * f;
    const sy = p0.y + (p1.y - p0.y) * f;

    let bestWeighted = 0;
    let bestPt: Point | null = null;
    for (let d = -3; d <= 3; d++) {
      const px = Math.round(sx + nx * d);
      const py = Math.round(sy + ny * d);
      if (px < 1 || px >= w - 1 || py < 1 || py >= h - 1) continue;
      const idx = py * w + px;
      const m = mag[idx];
      if (m < edgeThresh) continue;
      const align = Math.abs((gx[idx] * nx + gy[idx] * ny) / m);
      if (align > 0.55 && m * align > bestWeighted) {
        bestWeighted = m * align;
        bestPt = { x: px, y: py };
      }
    }
    if (bestPt) {
      hits++;
      magSum += bestWeighted;
      pts.push(bestPt);
    }

    const inX = clamp(Math.round(sx + nx * 5), 0, w - 1);
    const inY = clamp(Math.round(sy + ny * 5), 0, h - 1);
    const outX = clamp(Math.round(sx - nx * 6), 0, w - 1);
    const outY = clamp(Math.round(sy - ny * 6), 0, h - 1);
    if (Math.hypot(inX - outX, inY - outY) >= 4) {
      const pi = (inY * w + inX) * 4;
      const po = (outY * w + outX) * 4;
      contrastSum += gray[inY * w + inX] - gray[outY * w + outX];
      rgbDiffSum += Math.hypot(
        rgba[pi] - rgba[po],
        rgba[pi + 1] - rgba[po + 1],
        rgba[pi + 2] - rgba[po + 2],
      );
      validContrast++;
    }
  }

  return {
    support: hits / (samples - 1),
    avgMag: magSum / (samples - 1),
    signedContrast: validContrast ? contrastSum / validContrast : 0,
    rgbJump: validContrast ? rgbDiffSum / validContrast : 0,
    hasBoundaryContrast: validContrast >= Math.floor((samples - 1) * 0.5),
    pts,
    tx,
    ty,
    len,
  };
}

function fitSideLine(
  p0: Point,
  p1: Point,
  pts: Point[],
  tx: number,
  ty: number,
  len: number,
) {
  if (pts.length < 10) return { a: p0, b: p1 };
  let mx = 0,
    my = 0;
  for (const p of pts) {
    mx += p.x;
    my += p.y;
  }
  mx /= pts.length;
  my /= pts.length;
  let sxx = 0,
    syy = 0,
    sxy = 0;
  for (const p of pts) {
    const dx = p.x - mx;
    const dy = p.y - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let vx = Math.cos(angle);
  let vy = Math.sin(angle);
  if (vx * tx + vy * ty < 0) {
    vx = -vx;
    vy = -vy;
  }
  return {
    a: { x: mx - vx * len * 0.5, y: my - vy * len * 0.5 },
    b: { x: mx + vx * len * 0.5, y: my + vy * len * 0.5 },
  };
}

function refineQuad(
  quad: CardQuad,
  w: number,
  h: number,
  rgba: Uint8ClampedArray,
  gray: Uint8Array,
  gx: Float32Array,
  gy: Float32Array,
  mag: Float32Array,
  edgeThresh: number,
): CardQuad | null {
  const qcx = quad.reduce((s, p) => s + p.x, 0) / 4;
  const qcy = quad.reduce((s, p) => s + p.y, 0) / 4;
  const sides: { a: Point; b: Point }[] = [];
  for (let s = 0; s < 4; s++) {
    const p0 = quad[s];
    const p1 = quad[(s + 1) % 4];
    const ev = evaluateSegment(
      p0,
      p1,
      qcx,
      qcy,
      w,
      h,
      rgba,
      gray,
      gx,
      gy,
      mag,
      edgeThresh,
    );
    if (!ev) return null;
    sides.push(fitSideLine(p0, p1, ev.pts, ev.tx, ev.ty, ev.len));
  }

  const intersect = (
    l1: { a: Point; b: Point },
    l2: { a: Point; b: Point },
  ): Point | null => {
    const d1x = l1.b.x - l1.a.x;
    const d1y = l1.b.y - l1.a.y;
    const d2x = l2.b.x - l2.a.x;
    const d2y = l2.b.y - l2.a.y;
    const denom = d1x * d2y - d1y * d2x;
    if (Math.abs(denom) < 1e-4) return null;
    const t = ((l2.a.x - l1.a.x) * d2y - (l2.a.y - l1.a.y) * d2x) / denom;
    return { x: l1.a.x + t * d1x, y: l1.a.y + t * d1y };
  };

  const corners: Point[] = [];
  for (let i = 0; i < 4; i++) {
    const pt = intersect(sides[(i + 3) % 4], sides[i]);
    if (
      !pt ||
      pt.x < -w * 0.06 ||
      pt.x > w * 1.06 ||
      pt.y < -h * 0.06 ||
      pt.y > h * 1.06
    ) {
      return quad;
    }
    corners.push({
      x: clamp(pt.x, 0, w - 1),
      y: clamp(pt.y, 0, h - 1),
    });
  }
  return orderQuad(corners);
}

export function detectCardQuad(photo: Photo): CardQuad | null {
  const maxSide = 380;
  const scale = Math.min(1, maxSide / Math.max(photo.width, photo.height));
  const w = Math.max(32, Math.round(photo.width * scale));
  const h = Math.max(32, Math.round(photo.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(photo.image, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = Math.round(
      0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2],
    );
  }

  const blurred = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        blurred[y * w + x] = gray[y * w + x];
        continue;
      }
      const i = y * w + x;
      blurred[i] =
        (gray[i - w - 1] +
          2 * gray[i - w] +
          gray[i - w + 1] +
          2 * gray[i - 1] +
          4 * gray[i] +
          2 * gray[i + 1] +
          gray[i + w - 1] +
          2 * gray[i + w] +
          gray[i + w + 1]) >>
        4;
    }
  }

  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  const mag = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const dx =
        -blurred[i - w - 1] +
        blurred[i - w + 1] -
        2 * blurred[i - 1] +
        2 * blurred[i + 1] -
        blurred[i + w - 1] +
        blurred[i + w + 1];
      const dy =
        -blurred[i - w - 1] -
        2 * blurred[i - w] -
        blurred[i - w + 1] +
        blurred[i + w - 1] +
        2 * blurred[i + w] +
        blurred[i + w + 1];
      gx[i] = dx;
      gy[i] = dy;
      mag[i] = Math.hypot(dx, dy);
    }
  }

  const edgeThresh = 22;
  const cx = w / 2;
  const cy = h / 2;
  const diag = Math.ceil(Math.hypot(w, h));
  const totalArea = w * h;

  let best: { quad: CardQuad; score: number } | null = null;

  for (let deg = -24; deg <= 24; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const vx = -uy;
    const vy = ux;

    const projU = new Float32Array(diag * 2);
    const projV = new Float32Array(diag * 2);

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const m = mag[i];
        if (m < edgeThresh) continue;
        const dx = x - cx;
        const dy = y - cy;
        const alignU = Math.abs((gx[i] * ux + gy[i] * uy) / m);
        const alignV = Math.abs((gx[i] * vx + gy[i] * vy) / m);
        if (alignU > 0.78) {
          const uBin = Math.round(dx * ux + dy * uy + diag);
          if (uBin >= 0 && uBin < projU.length) projU[uBin] += m * alignU;
        }
        if (alignV > 0.78) {
          const vBin = Math.round(dx * vx + dy * vy + diag);
          if (vBin >= 0 && vBin < projV.length) projV[vBin] += m * alignV;
        }
      }
    }

    const minStep = Math.max(8, Math.round(Math.min(w, h) * 0.05));
    const uPeaks = findProjectionPeaks(projU, minStep, 12).map((b) => b - diag);
    const vPeaks = findProjectionPeaks(projV, minStep, 12).map((b) => b - diag);

    const toPt = (u: number, v: number): Point => ({
      x: cx + u * ux + v * vx,
      y: cy + u * uy + v * vy,
    });

    for (let ui = 0; ui < uPeaks.length; ui++) {
      for (let uj = ui + 1; uj < uPeaks.length; uj++) {
        const u1 = uPeaks[ui];
        const u2 = uPeaks[uj];
        const rw = u2 - u1;
        if (rw < w * 0.2) continue;

        for (let vi = 0; vi < vPeaks.length; vi++) {
          for (let vj = vi + 1; vj < vPeaks.length; vj++) {
            const v1 = vPeaks[vi];
            const v2 = vPeaks[vj];
            const rh = v2 - v1;
            if (rh < h * 0.15) continue;

            const area = rw * rh;
            if (area < totalArea * 0.12 || area > totalArea * 0.85) continue;

            const ratio = Math.max(rw, rh) / Math.min(rw, rh);
            if (ratio < 1.38 || ratio > 1.8) continue;

            const rawCorners = [
              toPt(u1, v1),
              toPt(u2, v1),
              toPt(u2, v2),
              toPt(u1, v2),
            ];
            if (
              rawCorners.some(
                (p) =>
                  p.x < -w * 0.03 ||
                  p.x > w * 1.03 ||
                  p.y < -h * 0.03 ||
                  p.y > h * 1.03,
              )
            ) {
              continue;
            }
            const candQuad = orderQuad(
              rawCorners.map((p) => ({
                x: clamp(p.x, 0, w - 1),
                y: clamp(p.y, 0, h - 1),
              })),
            );

            const qcx = candQuad.reduce((s, p) => s + p.x, 0) / 4;
            const qcy = candQuad.reduce((s, p) => s + p.y, 0) / 4;
            const sideStats = [0, 1, 2, 3].map((s) =>
              evaluateSegment(
                candQuad[s],
                candQuad[(s + 1) % 4],
                qcx,
                qcy,
                w,
                h,
                rgba,
                gray,
                gx,
                gy,
                mag,
                edgeThresh,
              ),
            );
            if (sideStats.some((s) => !s || !s.hasBoundaryContrast)) continue;
            const supports = sideStats.map((s) => s!.support);
            const minSup = Math.min(...supports);
            const meanSup = supports.reduce((a, b) => a + b, 0) / 4;
            if (minSup < 0.52 || meanSup < 0.68) continue;

            const rgbJumps = sideStats.map((s) => s!.rgbJump);
            const minRgbJump = Math.min(...rgbJumps);
            const avgRgbJump = rgbJumps.reduce((a, b) => a + b, 0) / 4;
            if (minRgbJump < 18 || avgRgbJump < 28) continue;
            const avgMag =
              sideStats.reduce((a, s) => a + s!.avgMag, 0) / 4;
            const aspectScore = Math.exp(
              -Math.pow((ratio - ID1_ASPECT) / 0.14, 2),
            );
            const areaBonus = Math.min(1.4, area / (totalArea * 0.22));
            const score =
              meanSup *
              minSup *
              (0.3 + 0.7 * aspectScore) *
              areaBonus *
              Math.min(2, avgRgbJump / 40) *
              Math.min(1.6, avgMag / 70);

            if (!best || score > best.score) {
              best = { quad: candQuad, score };
            }
          }
        }
      }
    }
  }

  if (!best) return null;
  const refined =
    refineQuad(best.quad, w, h, rgba, gray, gx, gy, mag, edgeThresh) ??
    best.quad;

  // Verify the refined quad still passes confidence checks before cropping.
  const rcx = refined.reduce((s, p) => s + p.x, 0) / 4;
  const rcy = refined.reduce((s, p) => s + p.y, 0) / 4;
  const refinedStats = [0, 1, 2, 3].map((s) =>
    evaluateSegment(
      refined[s],
      refined[(s + 1) % 4],
      rcx,
      rcy,
      w,
      h,
      rgba,
      gray,
      gx,
      gy,
      mag,
      edgeThresh,
    ),
  );
  if (refinedStats.some((s) => !s)) return null;
  const rSupports = refinedStats.map((s) => s!.support);
  if (
    Math.min(...rSupports) < 0.48 ||
    rSupports.reduce((a, b) => a + b, 0) / 4 < 0.62
  ) {
    return null;
  }
  const rwRef =
    (dist(refined[0], refined[1]) + dist(refined[3], refined[2])) / 2;
  const rhRef =
    (dist(refined[0], refined[3]) + dist(refined[1], refined[2])) / 2;
  const rRatio = Math.max(rwRef, rhRef) / Math.max(1, Math.min(rwRef, rhRef));
  if (rRatio < 1.36 || rRatio > 1.82) return null;

  // Expand slightly (1.5%) outward from center so card borders are never shaved off.
  const invX = photo.width / w;
  const invY = photo.height / h;
  return refined.map((p) => ({
    x: clamp((rcx + (p.x - rcx) * 1.015) * invX, 0, photo.width),
    y: clamp((rcy + (p.y - rcy) * 1.015) * invY, 0, photo.height),
  })) as CardQuad;
}

function solveLinear8(a: number[][], b: number[]): number[] {
  const n = 8;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    }
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const div = m[col][col] || 1e-12;
    for (let j = col; j <= n; j++) m[col][j] /= div;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = m[row][col];
      for (let j = col; j <= n; j++) m[row][j] -= factor * m[col][j];
    }
  }
  return m.map((row) => row[n]);
}

function computeHomography(src: CardQuad, dst: CardQuad) {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dst[i];
    const { x: sx, y: sy } = src[i];
    a.push([x, y, 1, 0, 0, 0, -sx * x, -sx * y]);
    b.push(sx);
    a.push([0, 0, 0, x, y, 1, -sy * x, -sy * y]);
    b.push(sy);
  }
  return solveLinear8(a, b);
}

/**
 * Detects an ID card inside a camera/scanner photo and perspective-crops it to ID-1 aspect (85.6:54).
 * Returns null if the image already appears tightly cropped or no card boundary is detected.
 */
export async function autoCropCard(photo: Photo): Promise<Photo | null> {
  const quad = detectCardQuad(photo);
  if (!quad) return null;

  const topW = dist(quad[0], quad[1]);
  const bottomW = dist(quad[3], quad[2]);
  const leftH = dist(quad[0], quad[3]);
  const rightH = dist(quad[1], quad[2]);
  const avgW = (topW + bottomW) / 2;
  const avgH = (leftH + rightH) / 2;

  const landscape = avgW >= avgH;
  const outW = landscape
    ? Math.max(400, Math.min(1800, Math.round(avgW)))
    : Math.max(252, Math.min(1136, Math.round(avgH / ID1_ASPECT)));
  const outH = landscape
    ? Math.round(outW / ID1_ASPECT)
    : Math.max(400, Math.min(1800, Math.round(avgH)));

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = photo.width;
  srcCanvas.height = photo.height;
  const srcCtx = srcCanvas.getContext("2d")!;
  srcCtx.drawImage(photo.image, 0, 0);
  const srcData = srcCtx.getImageData(0, 0, photo.width, photo.height).data;

  const dstQuad: CardQuad = [
    { x: 0, y: 0 },
    { x: outW, y: 0 },
    { x: outW, y: outH },
    { x: 0, y: outH },
  ];
  const [h0, h1, h2, h3, h4, h5, h6, h7] = computeHomography(quad, dstQuad);

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d")!;
  const outImg = outCtx.createImageData(outW, outH);
  const outData = outImg.data;
  const sw = photo.width;
  const sh = photo.height;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = h6 * x + h7 * y + 1;
      const sx = clamp((h0 * x + h1 * y + h2) / denom, 0, sw - 1);
      const sy = clamp((h3 * x + h4 * y + h5) / denom, 0, sh - 1);
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      const di = (y * outW + x) * 4;

      for (let c = 0; c < 4; c++) {
        const top = srcData[i00 + c] * (1 - fx) + srcData[i10 + c] * fx;
        const bot = srcData[i01 + c] * (1 - fx) + srcData[i11 + c] * fx;
        outData[di + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) =>
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("encode"))),
      "image/png",
    ),
  );
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadElement(url);
    return { url, image, width: outW, height: outH };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}
