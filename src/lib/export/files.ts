import { localDate, type Action } from "@/lib/api/contract";
import { outputSize, renderSheetToCanvas, type Model } from "./render";
type Format = Extract<Action, "JPEG" | "PNG" | "PDF">;
const blobOf = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("encode"))),
      type,
      0.95,
    ),
  );
export async function imageBlob(
  canvas: HTMLCanvasElement,
  format: "PNG" | "JPEG",
) {
  if (format === "JPEG") {
    const ctx = canvas.getContext("2d")!;
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
  const blob = await blobOf(
    canvas,
    format === "PNG" ? "image/png" : "image/jpeg",
  );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (format === "JPEG") {
    // JFIF APP0 stores density units, X density and Y density.
    if (
      bytes[2] === 255 &&
      bytes[3] === 224 &&
      String.fromCharCode(...bytes.slice(6, 11)) === "JFIF\0"
    ) {
      bytes.set([1, 1, 44, 1, 44], 13);
      return new Blob([bytes], { type: blob.type });
    }
    return new Blob(
      [
        bytes.slice(0, 2),
        new Uint8Array([
          255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, 1, 44, 1, 44, 0, 0,
        ]),
        bytes.slice(2),
      ],
      { type: blob.type },
    );
  }
  const chunk = new Uint8Array(21),
    v = new DataView(chunk.buffer);
  v.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4);
  v.setUint32(8, 11811);
  v.setUint32(12, 11811);
  chunk[16] = 1;
  let crc = 0xffffffff;
  for (const b of chunk.slice(4, 17)) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  v.setUint32(17, (crc ^ 0xffffffff) >>> 0);
  const parts: BlobPart[] = [bytes.slice(0, 33), chunk];
  for (let p = 33; p < bytes.length;) {
    const n = new DataView(bytes.buffer, p).getUint32(0) + 12;
    if (String.fromCharCode(...bytes.slice(p + 4, p + 8)) !== "pHYs")
      parts.push(bytes.slice(p, p + n));
    p += n;
  }
  return new Blob(parts, { type: blob.type });
}
export function filename(model: Model, ext: string) {
  const now = new Date();
  return (
    (model.service === "AADHAAR" ? "Aadhaar" : "Passport") +
    "_" +
    (model.paper === "4X6" ? "4x6" : "A4") +
    "_" +
    localDate(now) +
    "_" +
    [now.getHours(), now.getMinutes()]
      .map((n) => String(n).padStart(2, "0"))
      .join("") +
    "." +
    ext
  );
}
export async function makeFile(model: Model, format: Format) {
  const canvas = renderSheetToCanvas(model, {});
  if (format !== "PDF") {
    const blob = await imageBlob(canvas, format);
    return new File(
      [blob],
      filename(model, format === "JPEG" ? "jpg" : "png"),
      { type: blob.type },
    );
  }
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const size = outputSize(model);
  const w = (size.widthMm * 72) / 25.4,
    h = (size.heightMm * 72) / 25.4;
  const page = doc.addPage([w, h]);
  const img = await doc.embedPng(
    await (await blobOf(canvas, "image/png")).arrayBuffer(),
  );
  page.drawImage(img, { x: 0, y: 0, width: w, height: h });
  return new File([new Uint8Array(await doc.save())], filename(model, "pdf"), {
    type: "application/pdf",
  });
}
export function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export async function shareImage(model: Model) {
  const file = await makeFile(model, "JPEG");
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Print Studio" });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError")
        return "cancelled";
    }
  }
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write)
    try {
      const png = await imageBlob(renderSheetToCanvas(model, {}), "PNG");
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png }),
      ]);
      return "copied";
    } catch {}
  download(file);
  return "downloaded";
}
export async function printCanvas(canvas: HTMLCanvasElement, model: Model) {
  const size = outputSize(model),
    frame = document.createElement("iframe");
  frame.className = "print-frame";
  frame.title = "Print sheet";
  document.body.append(frame);
  const url = URL.createObjectURL(await blobOf(canvas, "image/png"));
  const clean = () => {
    URL.revokeObjectURL(url);
    frame.remove();
  };
  try {
    const doc = frame.contentDocument!,
      win = frame.contentWindow!;
    doc.open();
    doc.write(
      "<!doctype html><html><head><title>Print Studio</title><style>@page{size:" +
        size.widthMm +
        "mm " +
        size.heightMm +
        "mm;margin:0}html,body{margin:0;padding:0}img{display:block;width:" +
        size.widthMm +
        "mm;height:" +
        size.heightMm +
        "mm}</style></head><body></body></html>",
    );
    doc.close();
    const image = doc.createElement("img");
    image.src = url;
    doc.body.append(image);
    await image.decode();
    await new Promise((r) => setTimeout(r, 80));
    win.addEventListener("afterprint", clean, { once: true });
    win.focus();
    win.print();
    setTimeout(clean, 180000);
  } catch (e) {
    clean();
    throw e;
  }
}
