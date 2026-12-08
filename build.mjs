// Copies the static site into ./build (the publish folder). No dependencies.
import { cpSync, rmSync, mkdirSync } from "node:fs";
const files = ["index.html", "gcc.html", "thanks.html", "404.html", "styles.css", "main.js", "favicon.svg", "assets"];
rmSync("build", { recursive: true, force: true });
mkdirSync("build");
for (const f of files) cpSync(f, `build/${f}`, { recursive: true });
console.log("Site copied to ./build");
