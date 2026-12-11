import { createServerFn } from "@tanstack/react-start";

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
