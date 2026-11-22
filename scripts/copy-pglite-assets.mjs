import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dest = join(process.cwd(), ".vercel/output/functions/__server.func/_libs");
const src = join(process.cwd(), "node_modules/@electric-sql/pglite/dist");
if (!existsSync(dest)) process.exit(0);
for (const name of ["pglite.data", "pglite.wasm", "initdb.wasm"]) {
  copyFileSync(join(src, name), join(dest, name));
}
