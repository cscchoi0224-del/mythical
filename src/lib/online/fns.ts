import { createServerFn } from "@tanstack/react-start";

export const onlineCatalog = createServerFn({ method: "POST" })
  .validator(() => ({}))
  .handler(async () => {
    const { readOnlineCatalog } = await import("./catalog");
    const files = await readOnlineCatalog();
    return { ok: files.length > 0, files };
  });
