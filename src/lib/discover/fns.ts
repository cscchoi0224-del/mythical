import { createServerFn } from "@tanstack/react-start";
import type { CatalogQuery, CatalogRelease } from "./catalog";

export const discoverLookup = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as { query?: unknown; refresh?: unknown };
    const query = String(data?.query ?? "").trim().slice(0, 80);
    if (!query) throw new Error("請輸入番號、女優、片商或標籤。");
    return { query, refresh: Boolean(data?.refresh) };
  })
  .handler(async ({ data }) => {
    const { lookup } = await import("./lookup");
    return lookup(data.query, { refresh: data.refresh });
  });

const RELEASES = new Set<CatalogRelease>(["all", "latest", "preorder"]);

export const discoverCatalog = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Partial<Record<keyof CatalogQuery, unknown>>;
    const release = String(data?.release ?? "all");
    const id = (value: unknown) => String(value ?? "").trim().replace(/\D/g, "").slice(0, 12);
    const page = Math.max(1, Math.min(200, Math.floor(Number(data?.page) || 1)));
    return {
      query: String(data?.query ?? "").trim().slice(0, 80),
      page,
      actressId: id(data?.actressId),
      makerId: id(data?.makerId),
      genreId: id(data?.genreId),
      release: (RELEASES.has(release as CatalogRelease) ? release : "all") as CatalogRelease,
    };
  })
  .handler(async ({ data }) => {
    const { catalog } = await import("./catalog");
    return catalog(data);
  });
