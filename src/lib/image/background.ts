import { loadElement, type Photo } from ".";

type Segmenter = import("@mediapipe/tasks-vision").ImageSegmenter;

let segmenterPromise: Promise<Segmenter> | null = null;

async function createSegmenter(delegate: "GPU" | "CPU") {
  const { FilesetResolver, ImageSegmenter } = await import(
    "@mediapipe/tasks-vision"
  );
  const vision = await FilesetResolver.forVisionTasks("/mediapipe");
  return ImageSegmenter.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: "/models/selfie_segmenter.tflite",
      delegate,
    },
    runningMode: "IMAGE",
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

async function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = createSegmenter("GPU").catch(() =>
      createSegmenter("CPU"),
    );
  }
  try {
    return await segmenterPromise;
  } catch (err) {
    segmenterPromise = null;
    throw err;
  }
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Segments a portrait photo locally in the browser and returns a transparent PNG cutout.
 */
export async function removePortraitBackground(photo: Photo): Promise<Photo> {
  const maxSide = 768;
  const scale = Math.min(1, maxSide / Math.max(photo.width, photo.height));
  const inputCanvas = document.createElement("canvas");
  inputCanvas.width = Math.max(1, Math.round(photo.width * scale));
  inputCanvas.height = Math.max(1, Math.round(photo.height * scale));
  const inputCtx = inputCanvas.getContext("2d")!;
  inputCtx.drawImage(
    photo.image,
    0,
    0,
    inputCanvas.width,
    inputCanvas.height,
  );

  let segmenter = await getSegmenter();
  let result: ReturnType<Segmenter["segment"]>;
  try {
    result = segmenter.segment(inputCanvas);
  } catch {
    // Fall back to CPU delegate if GPU inference fails on this browser/driver.
    segmenterPromise = createSegmenter("CPU");
    segmenter = await segmenterPromise;
    result = segmenter.segment(inputCanvas);
  }

  try {
    const masks = result.confidenceMasks;
    if (!masks?.length) throw new Error("segmentation");
    const labels = segmenter.getLabels().map((s) => s.toLowerCase());
    const fgIndex =
      masks.length === 1
        ? 0
        : Math.max(
            0,
            labels.findIndex((label) => !label.includes("background")),
          );
    const mask = masks[fgIndex] ?? masks[0];
    const scores = mask.getAsFloat32Array();
    const mw = mask.width;
    const mh = mask.height;

    // Detect if the single mask represents background rather than person using image corners.
    const corners = [
      scores[0],
      scores[mw - 1],
      scores[(mh - 1) * mw],
      scores[mh * mw - 1],
    ];
    const cornerAvg =
      corners.reduce((sum, v) => sum + v, 0) / corners.length;
    const center = scores[Math.floor(mh / 2) * mw + Math.floor(mw / 2)];
    const invert = masks.length === 1 && cornerAvg > 0.6 && center < 0.4;

    const alphaCanvas = document.createElement("canvas");
    alphaCanvas.width = mw;
    alphaCanvas.height = mh;
    const alphaCtx = alphaCanvas.getContext("2d")!;
    const maskImage = alphaCtx.createImageData(mw, mh);
    const data = maskImage.data;

    for (let i = 0; i < scores.length; i++) {
      const confidence = invert ? 1 - scores[i] : scores[i];
      const alpha = Math.round(smoothstep(0.28, 0.74, confidence) * 255);
      const offset = i * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = alpha;
    }
    alphaCtx.putImageData(maskImage, 0, 0);

    const outCanvas = document.createElement("canvas");
    outCanvas.width = photo.width;
    outCanvas.height = photo.height;
    const outCtx = outCanvas.getContext("2d")!;
    outCtx.drawImage(photo.image, 0, 0, photo.width, photo.height);
    outCtx.globalCompositeOperation = "destination-in";
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = "high";
    const feather = Math.max(
      0.75,
      Math.min(2.2, Math.max(photo.width, photo.height) / 520),
    );
    outCtx.filter = `blur(${feather.toFixed(2)}px)`;
    outCtx.drawImage(alphaCanvas, 0, 0, photo.width, photo.height);
    outCtx.filter = "none";
    outCtx.globalCompositeOperation = "source-over";

    const blob = await new Promise<Blob>((resolve, reject) =>
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("encode"))),
        "image/png",
      ),
    );
    const url = URL.createObjectURL(blob);
    try {
      const image = await loadElement(url);
      return { url, image, width: photo.width, height: photo.height };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  } finally {
    result.close();
  }
}
