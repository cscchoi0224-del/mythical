import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const shellVersion = JSON.parse(readFileSync(join(root, "desktop/windows/version.json"), "utf8"));
const webRoot = join(root, "desktop/windows/web");
try {
  readFileSync(join(webRoot, "server/index.mjs"));
} catch {
  console.error("找不到本機伺服器。請先完成 vite build --mode desktop。");
  process.exit(1);
}
const pair = { shell: shellVersion.shell, web: shellVersion.web, build: shellVersion.build || "" };
mkdirSync(join(webRoot, "public"), { recursive: true });
writeFileSync(join(webRoot, "version.json"), JSON.stringify(pair));
writeFileSync(join(webRoot, "public/desktop-version.json"), JSON.stringify({ ...pair, kind: "desktop" }));
for (const name of ["windows-shell.zip", "windows-web.zip"]) {
  rmSync(join(webRoot, "public", name), { force: true });
}
console.log(`stamped desktop web ${pair.shell}${pair.build ? ` ${pair.build}` : ""}`);
