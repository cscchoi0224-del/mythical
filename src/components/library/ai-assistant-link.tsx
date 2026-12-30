import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Globe, KeyRound, Laptop, Sparkles } from "lucide-react";
import { desktopBridge } from "@/lib/desktop";
import { mcpClose, mcpOpen } from "@/lib/mcp/fns";
import { useShelf } from "@/lib/shelf";

type AssistantId = "gemini" | "grok" | "claude" | "chatgpt" | "generic";
type CopyKind = "" | "url" | "token" | "both" | "snippet";
type EndpointMode = "public" | "local";

type AssistantPreset = {
  id: AssistantId;
  label: string;
  subtitle: string;
  href?: string;
  linkLabel?: string;
  preferLocal?: boolean;
  steps: string[];
  snippetLabel?: string;
  buildSnippet?: (mcpUrl: string, token: string) => string;
};

const ASSISTANTS: readonly AssistantPreset[] = [
  {
    id: "gemini",
    label: "Gemini",
    subtitle: "Gemini CLI、Antigravity 及支援 MCP 的 Gemini 用戶端",
    href: "https://gemini.google.com",
    linkLabel: "打開 Gemini",
    preferLocal: true,
    steps: [
      "先點下方「產生通行碼」；若是在這台電腦執行 Gemini CLI，可切到「本機網址」直連，不需等待公開通道。",
      "複製下方 JSON 並貼入 ~/.gemini/settings.json（或於支援遠端 MCP 的 Gemini 工具填入 MCP 網址與 Bearer 通行碼）。",
      "重新開啟 Gemini CLI 後，即可直接請 Gemini 搜尋、整理或管理你的 PikPak 網盤。",
    ],
    snippetLabel: "Gemini CLI 設定（~/.gemini/settings.json）",
    buildSnippet: (mcpUrl, token) =>
      JSON.stringify(
        {
          mcpServers: {
            phoenix: {
              httpUrl: mcpUrl || "https://your-phoenix-url/mcp",
              headers: {
                Authorization: `Bearer ${token || "<請先產生通行碼>"}`,
              },
            },
          },
        },
        null,
        2,
      ),
  },
  {
    id: "grok",
    label: "Grok",
    subtitle: "xAI Grok 遠端 MCP 連接器",
    href: "https://grok.com",
    linkLabel: "打開 Grok",
    steps: [
      "確認上方使用「公開網址」，並點下方「產生通行碼」。",
      "打開 Grok 並進入連接器／MCP 設定，新增自訂 MCP 伺服器。",
      "直接貼上「含通行碼網址」，或分別填入 MCP 網址與 Bearer 通行碼。",
    ],
  },
  {
    id: "claude",
    label: "Claude",
    subtitle: "Claude 網頁版、Claude Desktop 與 Claude Code",
    href: "https://claude.ai",
    linkLabel: "打開 Claude",
    steps: [
      "Claude 網頁版／Desktop：在設定 → Connectors 新增遠端 MCP，貼上公開的「含通行碼網址」。",
      "Claude Code：複製下方終端機指令直接執行（支援公開網址或本機網址）。",
    ],
    snippetLabel: "Claude Code 指令",
    buildSnippet: (mcpUrl, token) =>
      `claude mcp add --transport http phoenix "${mcpUrl || "https://your-phoenix-url/mcp"}" --header "Authorization: Bearer ${token || "<請先產生通行碼>"}"`,
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    subtitle: "OpenAI ChatGPT 自訂 MCP 連接器",
    href: "https://chatgpt.com",
    linkLabel: "打開 ChatGPT",
    steps: [
      "確認上方使用「公開網址」，並點下方「產生通行碼」。",
      "在 ChatGPT 設定 → 應用程式與連接器（開發者模式）新增自訂 MCP 伺服器。",
      "填入「MCP 網址」並選擇 Bearer Token 貼上通行碼，或直接使用「含通行碼網址」。",
    ],
  },
  {
    id: "generic",
    label: "其他 AI",
    subtitle: "Cursor、VS Code、Windsurf、Cherry Studio 等通用 Streamable HTTP MCP",
    preferLocal: true,
    steps: [
      "任何支援 Streamable HTTP（JSON-RPC over HTTP/SSE）的 AI 助理或編輯器都可連接。",
      "複製下方標準 mcpServers 設定，或手動填入 MCP 網址與 Authorization: Bearer 通行碼。",
    ],
    snippetLabel: "通用 MCP 設定（mcpServers JSON）",
    buildSnippet: (mcpUrl, token) =>
      JSON.stringify(
        {
          mcpServers: {
            phoenix: {
              type: "http",
              url: mcpUrl || "https://your-phoenix-url/mcp",
              headers: {
                Authorization: `Bearer ${token || "<請先產生通行碼>"}`,
              },
            },
          },
        },
        null,
        2,
      ),
  },
];

const MCP_CAPABILITIES = [
  "瀏覽資料夾",
  "搜尋檔案",
  "重新命名",
  "移動",
  "複製",
  "建立資料夾",
  "已完成上傳",
  "移至垃圾桶",
] as const;

export function AiAssistantLink({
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
  const [assistant, setAssistant] = useState<AssistantId>("gemini");
  const [endpointMode, setEndpointMode] = useState<EndpointMode>("public");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<CopyKind>("");
  const [tunnelOrigin, setTunnelOrigin] = useState("");
  const [tunnelNote, setTunnelNote] = useState("");

  const host = typeof window === "undefined" ? "" : window.location.hostname;
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const base = loopback ? (endpointMode === "local" ? origin : tunnelOrigin) : origin;
  const mcpUrl = base ? `${base}/mcp` : "";
  const withToken = token && base ? `${base}/mcp/${encodeURIComponent(token)}` : "";
  const preset = ASSISTANTS.find((item) => item.id === assistant) ?? ASSISTANTS[0];
  const snippet = preset.buildSnippet ? preset.buildSnippet(mcpUrl, token) : "";

  useEffect(() => {
    if (!open || !loopback) return;
    const start = desktopBridge()?.openGrokTunnel;
    if (!start) return;
    let stop = false;
    setTunnelNote("正在建立公開網址。第一次會下載通道程式。");
    void start().then((result) => {
      if (stop) return;
      if (result?.ok && result.url) {
        setTunnelOrigin(String(result.url).replace(/\/+$/, ""));
        setTunnelNote("");
      } else {
        setTunnelNote(result?.message || "沒有建立公開網址。本機 CLI 仍可切換「本機網址」直連。");
      }
    });
    return () => {
      stop = true;
    };
  }, [open, loopback]);

  function copyValue(text: string, kind: Exclude<CopyKind, "">) {
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(kind);
        window.setTimeout(() => setCopied((cur) => (cur === kind ? "" : cur)), 1600);
      })
      .catch(() => undefined);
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
          className="inline-flex h-10 items-center gap-1.5 rounded-xl glass-select px-4 text-xs font-semibold text-brass"
          onClick={() => setOpen(!open)}
        >
          <Sparkles className="size-3.5" />
          AI 助理
        </button>
      )}
      {open ? (
        <div className="space-y-3.5 rounded-xl border border-line/70 bg-ink/50 p-3.5 text-xs text-mist sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-ivory">AI 助理連接（MCP）</p>
              <p className="mt-0.5 text-[11px] text-mist">
                透過標準 Streamable HTTP MCP 連接 Gemini、Grok、Claude、ChatGPT 等 AI 助理
              </p>
            </div>
            {preset.href ? (
              <a
                href={preset.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-3 font-medium text-brass hover:border-brass/60"
              >
                {preset.linkLabel || "開啟"}
                <ExternalLink className="size-3.5" />
              </a>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="選擇 AI 助理">
            {ASSISTANTS.map((item) => {
              const active = item.id === assistant;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setAssistant(item.id)}
                  className={`inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium transition-colors ${
                    active
                      ? "glass-select text-brass"
                      : "border border-line/70 bg-panel/70 text-mist hover:text-ivory"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {loopback ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/60 bg-panel/60 px-3 py-2">
              <span className="text-[11px] text-mist">連線位址</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEndpointMode("public")}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                    endpointMode === "public"
                      ? "glass-select text-brass"
                      : "border border-line/70 bg-ink/50 text-mist hover:text-ivory"
                  }`}
                >
                  <Globe className="size-3" />
                  公開網址（雲端 AI）
                </button>
                <button
                  type="button"
                  onClick={() => setEndpointMode("local")}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                    endpointMode === "local"
                      ? "glass-select text-brass"
                      : "border border-line/70 bg-ink/50 text-mist hover:text-ivory"
                  }`}
                >
                  <Laptop className="size-3" />
                  本機網址（CLI / 編輯器）
                </button>
              </div>
            </div>
          ) : null}

          {endpointMode === "public" && tunnelNote ? <p className="text-ivory">{tunnelNote}</p> : null}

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
              <span className="block text-mist">通行碼（Bearer Token）與含通行碼網址</span>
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

          <div className="space-y-2 rounded-lg border border-line/60 bg-panel/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ivory">{preset.label} 連接方式</p>
              <span className="text-[11px] text-mist">{preset.subtitle}</span>
            </div>
            <ol className="list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-mist">
              {preset.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            {snippet ? (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-mist">{preset.snippetLabel}</span>
                  <button
                    type="button"
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-brass"
                    onClick={() => copyValue(snippet, "snippet")}
                  >
                    {copied === "snippet" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied === "snippet" ? "已複製" : "複製設定"}
                  </button>
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-line/60 bg-ink/70 p-2.5 font-mono text-[11px] leading-relaxed text-ivory">
                  {snippet}
                </pre>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
            <span className="text-mist">可用工具：</span>
            {MCP_CAPABILITIES.map((cap) => (
              <span
                key={cap}
                className="rounded-md border border-line/60 bg-panel/70 px-2 py-0.5 text-ivory/90"
              >
                {cap}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export { AiAssistantLink as GrokLink };
