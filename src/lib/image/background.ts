import { loadElement, type Photo } from ".";
import { portraitAlpha } from "./portrait-mask";

type Segmenter = import("@mediapipe/tasks-vision").ImageSegmenter;

let segmenterPromise: Promise<Segmenter> | null = null;

async function createSegmenter(delegate: "GPU" | "CPU") {
  const { FilesetResolver, ImageSegmenter } = await import(
    "@mediapipe/tasks-vision"
  );
  const vision = await FilesetResolver.forVisionTasks("/mediapipe");
  return ImageSegmenter.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: "/models/selfie_multiclass_256x256.tflite",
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

  const alphaCanvas = document.createElement("canvas");
  try {
    // The bundled six-class model uses class zero for background. Its
    // complement includes hair, face, body, clothes and accessories.
    const masks = result.confidenceMasks;
    if (masks?.length !== 6) throw new Error("Unexpected portrait model output");
    const background = masks[0];
    const person = background.getAsFloat32Array().map((p) => 1 - p);
    const alpha = portraitAlpha(person, background.width, background.height);
    alphaCanvas.width = background.width;
    alphaCanvas.height = background.height;
    const alphaCtx = alphaCanvas.getContext("2d")!;
    const maskImage = alphaCtx.createImageData(background.width, background.height);
    for (let i = 0; i < alpha.length; i++) maskImage.data[i * 4 + 3] = alpha[i];
    alphaCtx.putImageData(maskImage, 0, 0);
  } finally {
    result.close();
  }

  const outCanvas = document.createElement("canvas");
  outCanvas.width = photo.width;
  outCanvas.height = photo.height;
  const outCtx = outCanvas.getContext("2d")!;
  outCtx.drawImage(photo.image, 0, 0, photo.width, photo.height);
  outCtx.globalCompositeOperation = "destination-in";
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(alphaCanvas, 0, 0, photo.width, photo.height);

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
}
