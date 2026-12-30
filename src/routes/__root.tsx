import { useEffect } from "react";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import appCss from "../styles.css?url";

const APP_NAME = "Mythical";
const GOOGLE_FONTS_URL = "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600&family=Noto+Serif+TC:wght@600;700&display=swap";

function RootDocument() {
  useEffect(() => {
    const root = document.documentElement;
    const syncPhase = () => {
      const now = Date.now();
      root.style.setProperty("--tyndall-delay-a", `${-((now % 26000) / 1000).toFixed(3)}s`);
      root.style.setProperty("--tyndall-delay-b", `${-((now % 39000) / 1000).toFixed(3)}s`);
    };
    syncPhase();
    const onVisibility = () => {
      root.classList.toggle("is-bg-paused", document.hidden);
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);

    if (!document.querySelector('link[data-mythical-fonts="1"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = GOOGLE_FONTS_URL;
      link.setAttribute("data-mythical-fonts", "1");
      document.head.appendChild(link);
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return (
    <html lang="zh-Hant" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      { name: "description", content: "Mythical 把 Phoenix 片匣和奇美拉收在同一套介面。點左上角的標誌或 Mythical，就能切換。" },
      { name: "theme-color", content: "#110e0b" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/mythical.png" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: RootDocument,
});
