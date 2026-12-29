import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, KeyRound } from "lucide-react";
import { desktopBridge } from "@/lib/desktop";
import { mcpClose, mcpOpen } from "@/lib/mcp/fns";
import { useShelf } from "@/lib/shelf";

export function GrokLink({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  hideTrigger?: boolean;
} = {}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : innerOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  };
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<"" | "url" | "token" | "both">("");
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

  function copyValue(text: string, kind: "url" | "token" | "both") {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(kind);
      window.setTimeout(() => setCopied((cur) => (cur === kind ? "" : cur)), 1600);
    }).catch(() => undefined);
  }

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
    <div className={hideTrigger ? "space-y-3" : "space-y-3 pt-2"}>
      {hideTrigger ? null : (
        <button
          type="button"
          className="h-10 rounded-xl glass-select px-4 text-xs font-semibold text-brass"
          onClick={() => setOpen(!open)}
        >
          連接 Grok
        </button>
      )}
      {open ? (
        <div className="space-y-3 rounded-xl border border-line/70 bg-ink/50 p-3.5 text-xs text-mist">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-ivory">Grok MCP 連接</p>
            <a
              href="https://grok.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-3 font-medium text-brass"
            >
              打開 Grok
              <ExternalLink className="size-3.5" />
            </a>
          </div>
          {tunnelNote ? <p className="text-ivory">{tunnelNote}</p> : null}
          {mcpUrl ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-mist">MCP 網址</span>
                <button
                  type="button"
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-brass"
                  onClick={() => copyValue(mcpUrl, "url")}
                >
                  {copied === "url" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied === "url" ? "已複製" : "複製網址"}
                </button>
              </div>
              <code className="block break-all rounded-lg border border-line/60 bg-panel px-3 py-2 font-mono text-[11px] text-ivory">
                {mcpUrl}
              </code>
            </div>
          ) : null}
          {error ? <p className="text-danger">{error}</p> : null}
          {token ? (
            <div className="space-y-2">
              <span className="block text-mist">通行碼與連結</span>
              <code className="block break-all rounded-lg border border-line/60 bg-panel px-3 py-2 font-mono text-[11px] text-ivory">
                {token}
              </code>
              {withToken ? (
                <code className="block break-all rounded-lg border border-line/60 bg-panel px-3 py-2 font-mono text-[11px] text-ivory">
                  {withToken}
                </code>
              ) : null}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-panel px-3 text-brass"
                  onClick={() => copyValue(token, "token")}
                >
                  {copied === "token" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied === "token" ? "已複製" : "複製通行碼"}
                </button>
                {withToken ? (
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-panel px-3 text-brass"
                    onClick={() => copyValue(withToken, "both")}
                  >
                    {copied === "both" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied === "both" ? "已複製" : "複製含通行碼網址"}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="inline-flex h-8 items-center rounded-lg border border-line px-3 text-ivory hover:text-danger"
                  onClick={() => {
                    void mcpClose({ data: { token } });
                    setToken("");
                  }}
                >
                  停用
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void make()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg glass-select px-3.5 font-semibold text-brass"
            >
              <KeyRound className="size-3.5" />
              {busy ? "正在產生…" : "產生通行碼"}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
