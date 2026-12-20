import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
mkdirSync("public", { recursive: true });
copyFileSync(
  require.resolve("msw/mockServiceWorker.js"),
  "public/mockServiceWorker.js",
);
copyFileSync(require.resolve("heic2any"), "public/heic-decoder.js");
