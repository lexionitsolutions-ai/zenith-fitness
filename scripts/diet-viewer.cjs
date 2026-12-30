const fs = require("node:fs");
const path = require("node:path");
const source = path.dirname(require.resolve("pdfjs-dist/package.json"));
const target = "public/diet-viewer";
fs.mkdirSync(target, { recursive: true });
for (const name of ["pdf", "pdf.worker"]) {
  fs.copyFileSync(path.join(source, "legacy/build", name + ".min.mjs"), path.join(target, name + "-4.10.38.js"));
}
fs.copyFileSync(path.join(source, "LICENSE"), path.join(target, "LICENSE.txt"));
