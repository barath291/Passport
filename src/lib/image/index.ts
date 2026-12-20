export type Photo = {
  url: string;
  image: HTMLImageElement;
  width: number;
  height: number;
};
export const loadElement = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image"));
    image.src = url;
  });
async function workerResize(file: Blob): Promise<Blob> {
  const worker = new Worker("/resize-worker.js");
  try {
    return await new Promise<Blob>((resolve, reject) => {
      worker.onmessage = (e) =>
        e.data instanceof Blob ? resolve(e.data) : reject(new Error("decode"));
      worker.onerror = () => reject(new Error("decode"));
      worker.postMessage(file);
    });
  } finally {
    worker.terminate();
  }
}
async function resizeFallback(file: Blob) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadElement(url);
    const k = Math.min(1, 4000 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("decode"))),
        "image/png",
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
declare global {
  interface Window {
    heic2any?: (options: {
      blob: Blob;
      toType: string;
    }) => Promise<Blob | Blob[]>;
  }
}
let decoder: Promise<void> | undefined;
async function convertHeic(file: Blob) {
  decoder ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/heic-decoder.js";
    script.onload = () => resolve();
    script.onerror = () => {
      decoder = undefined;
      reject(new Error("decode"));
    };
    document.head.append(script);
  });
  await decoder;
  const result = await window.heic2any!({ blob: file, toType: "image/png" });
  return Array.isArray(result) ? result[0] : result;
}
export async function readPhoto(file: File): Promise<Photo> {
  if (file.size > 25 * 1024 * 1024) throw new Error("large");
  const heic =
    /\.hei[cf]$/i.test(file.name) || /image\/hei[cf]/.test(file.type);
  if (!heic && !["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("type");
  let blob: Blob;
  try {
    blob = await workerResize(file);
  } catch {
    try {
      blob = await resizeFallback(file);
    } catch {
      if (!heic) throw new Error("decode");
      const converted = await convertHeic(file);
      blob = await workerResize(converted).catch(() =>
        resizeFallback(converted),
      );
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadElement(url);
    return {
      url,
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}
