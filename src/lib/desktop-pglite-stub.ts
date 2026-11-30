/** Desktop builds alias `@electric-sql/pglite` here so the WASM database is not packed. */
export class PGlite {
  constructor() {
    throw new Error("桌面版沒有內建登入資料庫。");
  }
}
