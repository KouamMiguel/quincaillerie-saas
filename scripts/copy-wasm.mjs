// Copie le moteur de lecture de codes-barres (WebAssembly) dans public/,
// pour qu'il soit servi par notre propre site (pas de CDN tiers, fonctionne hors ligne).
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const src = require.resolve("zxing-wasm/reader/zxing_reader.wasm");
mkdirSync("public/wasm", { recursive: true });
copyFileSync(src, "public/wasm/zxing_reader.wasm");
console.log("zxing_reader.wasm copié dans public/wasm/");
