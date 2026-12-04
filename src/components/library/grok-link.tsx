import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { desktopBridge } from "@/lib/desktop";
import { mcpClose, mcpOpen } from "@/lib/mcp/fns";
import { useShelf } from "@/lib/shelf";

export function GrokLink() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [tunnelOrigin, setTunnelOrigin] = useState("");
  const [tunnelNote, setTunnelNote] = useState("");
  const host = typeof window === "undefined" ? "" : window.location.hostname;
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const base = tunnelOrigin || (loopback ? "" : origin);
  const mcpUrl = base ? `${base}/mcp` : "";
  const withToken = token && base ? `${base}/mcp/${encodeURIComponent(token)}` : "";

  useEffect(() => {
    if (!open || !loopback) return;
    const start = desktopBridge()?.openGrokTunnel;
    if (!start) return;
    let stop = false;
    setTunnelNote("正在建立網址。第一次會下載通道程式。");
    void start().then((result) => {
      if (stop) return;
      if (result?.ok && result.url) {
        setTunnelOrigin(String(result.url).replace(/\/+$/, ""));
        setTunnelNote("");
      } else setTunnelNote(result?.message || "沒有建立公開網址。");
    });
    return () => {
      stop = true;
    };
  }, [open, loopback]);

  async function make() {
    const creds = useShelf.getState().creds;
    if (!creds) {
      setError("還沒登入 PikPak。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await mcpOpen({ data: { creds } });
      setToken(result.token ?? "");
      if (!result.token) setError("沒有產生通行碼。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "沒有產生通行碼。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 pt-2">
      <button
        type="button"
        className="h-11 rounded-lg border border-brass bg-[#3a2e22] px-4 font-semibold text-brass"
        onClick={() => setOpen((value) => !value)}
      >
        連接 Grok
      </button>
      {open ? (
        <div className="space-y-3 text-sm text-mist">
          <a href="https://grok.com" target="_blank" rel="noreferrer" className="inline-flex h-11 items-center rounded-lg border border-brass bg-[#3a2e22] px-4 font-semibold text-brass">
            打開 Grok
          </a>
          {tunnelNote ? <p className="text-ivory">{tunnelNote}</p> : null}
          {mcpUrl ? <p className="text-ivory">MCP 網址</p> : null}
          {mcpUrl ? <code className="block break-all rounded-lg bg-ink p-3 text-ivory">{mcpUrl}</code> : null}
          {mcpUrl ? (
            <button type="button" className="h-10 text-brass" onClick={() => void navigator.clipboard.writeText(mcpUrl)}>
              複製網址
            </button>
          ) : null}
          {error ? <p className="text-danger">{error}</p> : null}
          {token ? (
            <>
              <p className="text-ivory">通行碼</p>
              <code className="block break-all rounded-lg bg-ink p-3 text-ivory">{token}</code>
              <code className="block break-all rounded-lg bg-ink p-3 text-ivory">{withToken}</code>
              <div className="flex flex-wrap gap-3">
                <button type="button" className="h-10 text-brass" onClick={() => void navigator.clipboard.writeText(token)}>
                  複製通行碼
                </button>
                <button type="button" className="h-10 text-brass" onClick={() => void navigator.clipboard.writeText(withToken)}>
                  複製含通行碼的網址
                </button>
                <button
                  type="button"
                  className="h-10"
                  onClick={() => {
                    void mcpClose({ data: { token } });
                    setToken("");
                  }}
                >
                  停用
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void make()}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-brass bg-[#3a2e22] px-4 font-semibold text-brass"
            >
              <KeyRound className="size-4" />
              {busy ? "正在產生" : "產生通行碼"}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
