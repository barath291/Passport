import {
  computeAadhaarSideBySide,
  computeAadhaarTopBottom,
  computePassportGrid,
  sheets,
  type Placement,
} from "@/lib/layout";
import type { Paper, Layout, Service } from "@/lib/api/contract";
import type { Photo } from "@/lib/image";
export type Crop = { x: number; y: number; width: number; height: number };
export type Picture = {
  photo: Photo | null;
  angle: number;
  crop?: Crop | null;
  backgroundColor?: string | null;
};
export type Model = {
  service: Service;
  paper: Paper;
  layout: Layout;
  copies: number;
  front: Picture;
  back: Picture;
  portrait: Picture;
  marginMm: number;
  gapMm: number;
  scale: number;
  actualSize: boolean;
  white: boolean;
  border: boolean;
  cutLines: boolean;
  portraitFeed: boolean;
};
export function dimensions(pic: Picture) {
  const { photo, angle } = pic;
  if (!photo) return { width: 85.6, height: 54 };
  return angle % 180 === 0
    ? { width: photo.width, height: photo.height }
    : { width: photo.height, height: photo.width };
}
function aspect(pic: Picture) {
  const size = pic.crop ?? dimensions(pic);
  return size.width / size.height;
}
function paint(ctx: CanvasRenderingContext2D, p: Placement, pic: Picture) {
  const { photo, angle } = pic;
  if (!photo) {
    ctx.save();
    ctx.fillStyle = "#f0f3f4";
    ctx.strokeStyle = "#aebbc3";
    ctx.lineWidth = 0.22;
    ctx.setLineDash([1.5, 1]);
    ctx.fillRect(p.xMm, p.yMm, p.wMm, p.hMm);
    ctx.strokeRect(p.xMm + 0.15, p.yMm + 0.15, p.wMm - 0.3, p.hMm - 0.3);
    ctx.restore();
    return;
  }
  const size = dimensions(pic),
    crop = pic.crop ?? { x: 0, y: 0, ...size };
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.xMm, p.yMm, p.wMm, p.hMm);
  ctx.clip();
  if (pic.backgroundColor) {
    ctx.fillStyle = pic.backgroundColor;
    ctx.fillRect(p.xMm, p.yMm, p.wMm, p.hMm);
  }
  ctx.translate(p.xMm, p.yMm);
  ctx.scale(p.wMm / crop.width, p.hMm / crop.height);
  ctx.translate(size.width / 2 - crop.x, size.height / 2 - crop.y);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.drawImage(
    photo.image,
    -photo.width / 2,
    -photo.height / 2,
    photo.width,
    photo.height,
  );
  ctx.restore();
}
export function outputSize(model: Pick<Model, "paper" | "portraitFeed">) {
  const s = sheets[model.paper];
  return model.portraitFeed && model.paper === "4X6"
    ? { widthMm: s.heightMm, heightMm: s.widthMm }
    : s;
}
export function renderSheetToCanvas(
  model: Model,
  { dpi = 300, maxWidth }: { dpi?: number; maxWidth?: number } = {},
) {
  const s = sheets[model.paper],
    out = outputSize(model);
  const unit = Math.min(
    dpi / 25.4,
    maxWidth ? maxWidth / Math.max(s.widthMm, s.heightMm) : Infinity,
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(out.widthMm * unit);
  canvas.height = Math.round(out.heightMm * unit);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (model.white) {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.scale(canvas.width / out.widthMm, canvas.height / out.heightMm);
  if (model.portraitFeed && model.paper === "4X6") {
    ctx.translate(s.heightMm, 0);
    ctx.rotate(Math.PI / 2);
  }
  if (model.service === "AADHAAR") {
    const place =
      model.layout === "SIDE_BY_SIDE"
        ? computeAadhaarSideBySide
        : computeAadhaarTopBottom;
    place(s, aspect(model.front), aspect(model.back), model).forEach((p, i) =>
      paint(ctx, p, i === 0 ? model.front : model.back),
    );
  } else {
    for (const p of computePassportGrid(s, {
      ...model,
      photoMm: { w: 35, h: 45 },
    })) {
      paint(ctx, p, model.portrait);
      if (model.border) {
        ctx.strokeStyle = "#333";
        ctx.lineWidth = 0.18;
        ctx.strokeRect(p.xMm + 0.09, p.yMm + 0.09, p.wMm - 0.18, p.hMm - 0.18);
      }
      if (model.cutLines) {
        ctx.strokeStyle = "#777";
        ctx.lineWidth = 0.12;
        ctx.beginPath();
        for (const x of [0, 1])
          for (const y of [0, 1]) {
            const cx = p.xMm + x * p.wMm,
              cy = p.yMm + y * p.hMm;
            ctx.moveTo(cx + (x ? 1 : -1) * 1.35, cy);
            ctx.lineTo(cx, cy);
            ctx.lineTo(cx, cy + (y ? 1 : -1) * 1.35);
          }
        ctx.stroke();
      }
    }
  }
  return canvas;
}
export function ruler(model: Model) {
  const s = outputSize(model);
  const c = document.createElement("canvas");
  c.width = Math.round((s.widthMm * 300) / 25.4);
  c.height = Math.round((s.heightMm * 300) / 25.4);
  const ctx = c.getContext("2d")!;
  ctx.scale(c.width / s.widthMm, c.height / s.heightMm);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, s.widthMm, s.heightMm);
  ctx.font = "2.7px sans-serif";
  ctx.fillStyle = "#222";
  for (let x = 5; x < s.widthMm - 3; x += 5) {
    ctx.strokeStyle = x % 10 === 5 ? "#666" : "#ccc";
    ctx.lineWidth = 0.14;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, s.heightMm - 5);
    ctx.stroke();
    if (x % 10 === 5) ctx.fillText(String(x - 5), x, 4);
  }
  for (let y = 6; y < s.heightMm - 3; y += 5) {
    ctx.beginPath();
    ctx.moveTo(5, y);
    ctx.lineTo(s.widthMm - 5, y);
    ctx.stroke();
  }
  ctx.fillText("mm", s.widthMm - 7, 4);
  return c;
}
