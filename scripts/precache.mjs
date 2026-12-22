import { readdirSync, readFileSync, writeFileSync } from "node:fs";
function list(path) {
  return readdirSync(path, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? list(path + "/" + e.name) : [path + "/" + e.name],
  );
}
const files = list(".next/static")
  .filter((s) => !s.endsWith(".map"))
  .map((s) => s.replace(".next/", "/_next/"));
files.push(
  "/resize-worker.js",
  "/heic-decoder.js",
  "/mediapipe/vision_wasm_internal.js",
  "/mediapipe/vision_wasm_internal.wasm",
  "/models/selfie_multiclass_256x256.tflite",
  "/sample-portrait.webp",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
);
const build = readFileSync(".next/BUILD_ID", "utf8").trim();
writeFileSync(
  "public/precache.js",
  "self.STUDIO_BUILD=" +
    JSON.stringify(build) +
    ";self.STUDIO_FILES=" +
    JSON.stringify(files) +
    ";",
);
