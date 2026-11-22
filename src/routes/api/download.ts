import { createFileRoute } from "@tanstack/react-router";

function officialLink(raw: string) {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const pikpak = host.endsWith(".mypikpak.com") || host.endsWith(".mypikpak.net");
    return parsed.protocol === "https:" && pikpak && host.startsWith("dl-") && parsed.pathname.startsWith("/download") && parsed.searchParams.has("sign");
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/download")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const target = new URL(request.url).searchParams.get("u") ?? "";
        if (!officialLink(target)) {
          return Response.json({ ok: false, message: "這不是 PikPak 官方直鏈。" }, { status: 400 });
        }
        const headers = new Headers();
        const range = request.headers.get("range") ?? "";
        if (/^bytes=\d+-\d*$/.test(range)) headers.set("range", range);
        let upstream: Response;
        try {
          upstream = await fetch(target, { headers, redirect: "follow" });
        } catch {
          return Response.json({ ok: false, message: "連不到官方直鏈。" }, { status: 502 });
        }
        const out = new Headers({ "cache-control": "no-store" });
        for (const key of ["content-type", "content-length", "content-range", "accept-ranges"]) {
          const value = upstream.headers.get(key);
          if (value) out.set(key, value);
        }
        if (!out.has("accept-ranges")) out.set("accept-ranges", "bytes");
        return new Response(upstream.body, { status: upstream.status, headers: out });
      },
    },
  },
});
