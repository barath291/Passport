import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
mkdirSync("public/mediapipe", { recursive: true });
copyFileSync(
  require.resolve("msw/mockServiceWorker.js"),
  "public/mockServiceWorker.js",
);
copyFileSync(require.resolve("heic2any"), "public/heic-decoder.js");
const visionDir = path.dirname(require.resolve("@mediapipe/tasks-vision"));
for (const file of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  copyFileSync(
    path.join(visionDir, "wasm", file),
    path.join("public/mediapipe", file),
  );
}
