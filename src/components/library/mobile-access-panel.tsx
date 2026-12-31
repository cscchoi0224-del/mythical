import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wifi,
} from "lucide-react";
import { desktopBridge, type MobileAccessStatus } from "@/lib/desktop";
import { syncDesktopVaultToMobile } from "@/lib/mobile-client";

type NetTab = "lan" | "public";

function formatAgo(ts: number) {
  if (!ts) return "剛剛";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return "剛剛";
  if (sec < 3600) return `${Math.floor(sec / 60)} 分鐘前`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} 小時前`;
  return `${Math.floor(sec / 86400)} 天前`;
}

export function MobileAccessPanel({ open }: { open: boolean }) {
  const [status, setStatus] = useState<MobileAccessStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [netTab, setNetTab] = useState<NetTab>("lan");
  const [lanIndex, setLanIndex] = useState(0);
  const [ticket, setTicket] = useState("");
  const [ticketExp, setTicketExp] = useState(0);
  const [qrSvg, setQrSvg] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [customPass, setCustomPass] = useState("");
  const [copied, setCopied] = useState<"" | "url" | "pass">("");
  const [syncing, setSyncing] = useState(false);
  const [firewallBusy, setFirewallBusy] = useState(false);
  const [firewallNote, setFirewallNote] = useState("");
  const [nowTick, setNowTick] = useState(() => Date.now());

  const bridge = desktopBridge();

  const refreshStatus = useCallback(async () => {
    const fn = desktopBridge()?.mobileStatus;
    if (!fn) return null;
    try {
      const next = await fn();
      setStatus(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  const refreshTicket = useCallback(async () => {
    const fn = desktopBridge()?.mobilePairTicket;
    if (!fn) return;
    try {
      const res = await fn();
      if (res?.ok && res.ticket) {
        setTicket(res.ticket);
        setTicketExp(Number(res.expiresAt) || Date.now() + 5 * 60 * 1000);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!open || !bridge?.mobileStatus) return;
    void syncDesktopVaultToMobile().then(() => refreshStatus()).then((next) => {
      if (next?.enabled) void refreshTicket();
    });
  }, [open, bridge, refreshStatus, refreshTicket]);

  // Poll live status (sessions + tunnel readiness) while panel is open
  useEffect(() => {
    if (!open || !status?.enabled) return;
    const interval = window.setInterval(() => {
      setNowTick(Date.now());
      void refreshStatus();
    }, 3000);
    return () => window.clearInterval(interval);
  }, [open, status?.enabled, refreshStatus]);

  const activeLanUrl = status?.lanUrls?.[lanIndex]?.url || status?.lanUrls?.[0]?.url || "";
  const activeBaseUrl = netTab === "public" ? status?.publicUrl || "" : activeLanUrl;
  const pairUrl = activeBaseUrl && ticket ? `${activeBaseUrl}/mobile-pair#${ticket}` : "";

  useEffect(() => {
    let alive = true;
    if (!pairUrl) {
      setQrSvg("");
      return;
    }
    void QRCode.toString(pairUrl, {
      type: "svg",
      width: 184,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#110e0b", light: "#ffffff" },
    })
      .then((svg) => {
        if (alive) setQrSvg(svg);
      })
      .catch(() => {
        if (alive) setQrSvg("");
      });
    return () => {
      alive = false;
    };
  }, [pairUrl]);

  if (!open) return null;

  if (!bridge?.mobileSet) {
    return (
      <div className="rounded-xl border border-line/70 bg-ink/50 p-4 text-xs text-mist">
        「手機存取」需在 Windows 桌面版 Phoenix 內開啟，開啟後只要電腦開著，手機掃碼即可安全存取。
      </div>
    );
  }

  function copyText(value: string, kind: "url" | "pass") {
    if (!value) return;
    void navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(kind);
        window.setTimeout(() => setCopied((cur) => (cur === kind ? "" : cur)), 1600);
      })
      .catch(() => undefined);
  }

  async function applyPatch(
    patch: { enabled?: boolean; publicTunnel?: boolean; passcode?: string; regeneratePasscode?: boolean },
    wantNewTicket = false,
  ) {
    if (!bridge?.mobileSet) return;
    setBusy(true);
    setError("");
    try {
      await syncDesktopVaultToMobile();
      const res = await bridge.mobileSet(patch);
      if (!res?.ok) {
        setError(res?.message || "更新手機存取設定失敗。");
      }
      if (res?.status) setStatus(res.status);
      else await refreshStatus();
      if (wantNewTicket && res?.status?.enabled) {
        await refreshTicket();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "更新手機存取設定失敗。");
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    try {
      await syncDesktopVaultToMobile();
      await refreshStatus();
    } finally {
      setSyncing(false);
    }
  }

  async function handleRevoke(body: { sid?: string; all?: boolean }) {
    if (!bridge?.mobileRevoke) return;
    setBusy(true);
    try {
      const res = await bridge.mobileRevoke(body);
      if (res?.status) setStatus(res.status);
      else await refreshStatus();
    } finally {
      setBusy(false);
    }
  }

  async function handleAllowFirewall() {
    if (!bridge?.mobileFirewallAllow) return;
    setFirewallBusy(true);
    setFirewallNote("");
    try {
      const res = await bridge.mobileFirewallAllow();
      if (res?.status) setStatus(res.status);
      else await refreshStatus();
      if (res?.message) setFirewallNote(res.message);
    } finally {
      setFirewallBusy(false);
    }
  }

  async function handleReconnectTunnel() {
    if (!bridge?.mobileTunnelReconnect) return;
    setBusy(true);
    setError("");
    try {
      const res = await bridge.mobileTunnelReconnect();
      if (res?.status) setStatus(res.status);
      else await refreshStatus();
      if (res?.ok) await refreshTicket();
      else if (res?.message) setError(res.message);
    } finally {
      setBusy(false);
    }
  }

  const remainSec = ticketExp ? Math.max(0, Math.ceil((ticketExp - nowTick) / 1000)) : 0;
  const remainLabel = remainSec > 0 ? `${Math.floor(remainSec / 60)}:${String(remainSec % 60).padStart(2, "0")}` : "已過期";

  return (
    <div className="space-y-4 rounded-xl border border-line/70 bg-ink/50 p-3.5 text-xs text-mist sm:p-4">
      {/* Header + Master Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ivory">手機網頁存取（電腦主機閘道）</p>
            <span className="inline-flex items-center gap-1 rounded-full border border-brass/40 bg-brass/10 px-2 py-0.5 text-[10px] font-medium text-brass">
              <ShieldCheck className="size-3" />
              {status?.dpapi ? "DPAPI + AES-256-GCM 加密" : "AES-256-GCM 加密"}
            </span>
          </div>
          <p className="text-[11px] text-mist">
            電腦開著即可用手機瀏覽 PikPak 雲端與電腦本地硬碟，支援區網直連、外網 HTTPS 通道與零明文加密驗證。
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={Boolean(status?.enabled)}
          disabled={busy}
          onClick={() => void applyPatch({ enabled: !status?.enabled }, !status?.enabled)}
          className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors disabled:opacity-50 ${
            status?.enabled ? "glass-select" : "border-line bg-ink"
          }`}
        >
          <span
            className={`switch-thumb block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/15 ${
              status?.enabled ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {error ? <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-danger">{error}</p> : null}

      {status?.enabled ? (
        <>
          {/* Connection Mode & QR Pairing */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Left: QR Code */}
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-line/60 bg-panel/60 p-4 md:col-span-5">
              {qrSvg ? (
                <div
                  className="overflow-hidden rounded-xl bg-white p-2 shadow-lg"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <div className="grid size-[184px] place-items-center rounded-xl border border-dashed border-line/70 bg-ink/50 p-4 text-center text-[11px] text-mist">
                  {netTab === "public" && !status.publicTunnel
                    ? "請先開啟右側「外網 HTTPS 通道」以產生外網配對碼"
                    : netTab === "public" && status.tunnelBusy
                      ? "正在建立外網 HTTPS 通道…"
                      : "等待連線位址就緒…"}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="text-[11px] text-mist">
                  單次有效 · {remainSec > 0 ? `剩餘 ${remainLabel}` : "請重新產生"}
                </span>
                <button
                  type="button"
                  onClick={() => void refreshTicket()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-panel px-2.5 text-[11px] font-medium text-brass"
                >
                  <RefreshCw className="size-3" />
                  重新產生 QR
                </button>
              </div>
              <p className="text-center text-[10px] leading-relaxed text-mist/85">
                配對碼僅存於網址井號區段（不留伺服器紀錄），掃描一次即自動作廢並同步登入與標籤。
              </p>
            </div>

            {/* Right: Network URLs & Controls */}
            <div className="space-y-3 md:col-span-7">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNetTab("lan")}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
                    netTab === "lan" ? "glass-select text-brass" : "border border-line/70 bg-panel/60 text-mist hover:text-ivory"
                  }`}
                >
                  <Wifi className="size-3.5" />
                  家用 Wi-Fi 區網（超快原畫）
                </button>
                <button
                  type="button"
                  onClick={() => setNetTab("public")}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
                    netTab === "public" ? "glass-select text-brass" : "border border-line/70 bg-panel/60 text-mist hover:text-ivory"
                  }`}
                >
                  <Globe className="size-3.5" />
                  外網 HTTPS（4G/5G 可用）
                </button>
              </div>

              {netTab === "lan" ? (
                <div className="space-y-2.5 rounded-xl border border-line/60 bg-panel/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ivory">區網直連網址</span>
                    {activeLanUrl ? (
                      <button
                        type="button"
                        onClick={() => copyText(activeLanUrl, "url")}
                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-brass"
                      >
                        {copied === "url" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                        {copied === "url" ? "已複製" : "複製網址"}
                      </button>
                    ) : null}
                  </div>
                  {status.lanUrls.length > 0 ? (
                    <>
                      <code className="block break-all rounded-lg border border-line/60 bg-ink/70 px-3 py-2 font-mono text-[11px] text-ivory">
                        {activeLanUrl}
                      </code>
                      {status.lanUrls.length > 1 ? (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {status.lanUrls.map((entry, idx) => (
                            <button
                              key={entry.ip}
                              type="button"
                              onClick={() => setLanIndex(idx)}
                              className={`rounded-md px-2 py-1 text-[10px] ${
                                idx === lanIndex ? "glass-select text-brass" : "border border-line/60 bg-ink/50 text-mist"
                              }`}
                            >
                              {entry.name} ({entry.ip})
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-mist">找不到區網 IPv4 位址，請確認電腦已連上 Wi-Fi 或區域網路。</p>
                  )}

                  {/* Windows Firewall Check + One-Click Allow */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/60 bg-ink/55 px-2.5 py-2">
                    <span className={`text-[11px] ${status.firewallAllowed ? "text-ivory" : "text-brass"}`}>
                      {status.firewallAllowed
                        ? "Windows 防火牆已放行（47891–47905）"
                        : "尚未放行 Windows 防火牆（預設會攔截手機區網連線）"}
                    </span>
                    <button
                      type="button"
                      disabled={firewallBusy}
                      onClick={() => void handleAllowFirewall()}
                      className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium ${
                        status.firewallAllowed
                          ? "border border-line bg-panel text-mist hover:text-ivory"
                          : "glass-select text-brass"
                      }`}
                    >
                      <ShieldCheck className="size-3" />
                      {firewallBusy ? "設定中…" : status.firewallAllowed ? "重新檢查" : "一鍵放行防火牆"}
                    </button>
                  </div>
                  {firewallNote ? <p className="text-[11px] text-ivory">{firewallNote}</p> : null}
                  <p className="text-[11px] text-mist">
                    手機需與電腦連在同一個 Wi-Fi（若 iPhone 仍無法開啟，請檢查 iPhone「設定 → 隱私權與安全性 → 區域網路」並關閉路由器 AP 隔離）。
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-line/60 bg-panel/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-ivory">外網 HTTPS 加密通道（多線路自動切換）</p>
                      <p className="text-[11px] text-mist">自動挑選可連通線路（localhost.run / Pinggy / Cloudflare），出門 4G/5G 也能開</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(status.publicTunnel)}
                      disabled={busy}
                      onClick={() => void applyPatch({ publicTunnel: !status.publicTunnel }, true)}
                      className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors disabled:opacity-50 ${
                        status.publicTunnel ? "glass-select" : "border-line bg-ink"
                      }`}
                    >
                      <span
                        className={`switch-thumb block size-4 rounded-full bg-white shadow-sm ring-1 ring-black/15 ${
                          status.publicTunnel ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  {status.tunnelError ? <p className="text-danger">{status.tunnelError}</p> : null}
                  {status.tunnelWarning ? <p className="text-brass">{status.tunnelWarning}</p> : null}
                  {status.publicUrl ? (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-mist">
                          外網 HTTPS 網址
                          {status.tunnelProvider ? (
                            <span className="rounded-full border border-line/80 bg-ink/60 px-1.5 py-0.5 text-[10px] text-ivory">
                              {status.tunnelProvider}
                            </span>
                          ) : null}
                          {status.tunnelVerified ? (
                            <span className="rounded-full border border-brass/40 bg-brass/10 px-1.5 py-0.5 text-[10px] text-brass">
                              已驗證可連通
                            </span>
                          ) : null}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReconnectTunnel()}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-line/70 bg-ink/60 px-2 text-[11px] text-mist hover:text-ivory"
                          >
                            <RefreshCw className="size-3" />
                            換線路
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(status.publicUrl, "url")}
                            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-brass"
                          >
                            {copied === "url" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                            {copied === "url" ? "已複製" : "複製網址"}
                          </button>
                        </div>
                      </div>
                      <code className="block break-all rounded-lg border border-line/60 bg-ink/70 px-3 py-2 font-mono text-[11px] text-ivory">
                        {status.publicUrl}
                      </code>
                    </div>
                  ) : status.publicTunnel ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-ivory">正在測試外網加密線路並驗證 HTTPS 連通…</p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReconnectTunnel()}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-ink/60 px-2.5 text-[11px] text-brass"
                      >
                        <RefreshCw className="size-3" />
                        重試
                      </button>
                    </div>
                  ) : (
                    <p className="text-mist">開啟上方開關即可自動建立免費的加密 HTTPS 外網通道。</p>
                  )}
                </div>
              )}

              {/* Access Passcode */}
              <div className="space-y-2 rounded-xl border border-line/60 bg-panel/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-ivory">
                    <KeyRound className="size-3.5 text-brass" />
                    手動存取密碼（零明文挑戰驗證）
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-line/70 bg-ink/60 px-2 text-[11px] text-mist hover:text-ivory"
                    >
                      {showPass ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                      {showPass ? "隱藏" : "顯示"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(status.passcode, "pass")}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-line/70 bg-ink/60 px-2 text-[11px] text-brass"
                    >
                      {copied === "pass" ? <Check className="size-3" /> : <Copy className="size-3" />}
                      {copied === "pass" ? "已複製" : "複製"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void applyPatch({ regeneratePasscode: true })}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-line/70 bg-ink/60 px-2 text-[11px] text-ivory"
                    >
                      隨機換密
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-lg border border-line/60 bg-ink/70 px-3 py-1.5 font-mono text-xs tracking-widest text-brass">
                    {showPass ? status.passcode : "•••••••••"}
                  </code>
                  <form
                    className="flex min-w-0 flex-1 items-center gap-1.5"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (customPass.trim().length < 6) {
                        setError("自訂密碼至少需要 6 個字元。");
                        return;
                      }
                      void applyPatch({ passcode: customPass.trim() }).then(() => setCustomPass(""));
                    }}
                  >
                    <input
                      type="password"
                      value={customPass}
                      onChange={(event) => setCustomPass(event.target.value)}
                      placeholder="自訂新密碼（至少 6 碼）"
                      className="h-8 min-w-0 flex-1 rounded-lg border border-line/70 bg-ink/70 px-2.5 text-xs text-ivory placeholder:text-mist"
                    />
                    <button
                      type="submit"
                      disabled={busy || customPass.trim().length < 6}
                      className="h-8 shrink-0 rounded-lg border border-line bg-panel px-2.5 text-[11px] font-medium text-ivory disabled:opacity-40"
                    >
                      儲存
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>

          {/* Sync Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/60 bg-panel/50 px-3 py-2.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-ivory">
                PikPak：{status.vault.hasCreds ? status.vault.username || "已同步" : "尚未登入"}
              </span>
              <span>標籤：{status.vault.tagCount} 個（{status.vault.filmTagCount} 筆影片）</span>
              <span className="inline-flex items-center gap-1">
                <HardDrive className="size-3 text-brass" />
                本地硬碟：{status.vault.hasLocalFolder ? status.vault.localFolderName : "尚未設定"}
              </span>
              <span>
                即時轉碼：{status.transcodeAvailable ? "FFmpeg 就緒" : "未偵測到 FFmpeg（使用原畫串流）"}
              </span>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncNow()}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-ink/60 px-2.5 text-[11px] font-medium text-brass"
            >
              <RefreshCw className={`size-3 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "同步中…" : "立即同步"}
            </button>
          </div>

          {/* Active Sessions */}
          <div className="space-y-2 rounded-xl border border-line/60 bg-panel/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-ivory">
                <Smartphone className="size-3.5 text-brass" />
                已連線手機裝置（{status.sessions.length}）
              </span>
              {status.sessions.length > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRevoke({ all: true })}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-danger/50 bg-danger/10 px-2.5 text-[11px] font-medium text-danger"
                >
                  <LogOut className="size-3" />
                  全部裝置登出
                </button>
              ) : null}
            </div>
            {status.sessions.length > 0 ? (
              <div className="divide-y divide-line/40">
                {status.sessions.map((item) => (
                  <div key={item.sid} className="flex items-center justify-between gap-2 py-2 first:pt-1 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ivory">
                        {item.device}
                        <span className="ml-2 rounded-full border border-line/70 bg-ink/60 px-2 py-0.5 text-[10px] font-normal text-mist">
                          {item.mode === "public" ? "外網 HTTPS" : "區網 Wi-Fi"}
                        </span>
                      </p>
                      <p className="text-[11px] text-mist">
                        {item.ip || "未知 IP"} · 最後活動：{formatAgo(item.lastSeen)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRevoke({ sid: item.sid })}
                      className="h-7 shrink-0 rounded-lg border border-line bg-ink/60 px-2.5 text-[11px] text-ivory hover:text-danger"
                    >
                      踢除
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-mist">目前沒有已配對的手機裝置。掃描上方 QR Code 或輸入存取密碼即可加入。</p>
            )}
          </div>
        </>
      ) : (
        <p className="text-[11px] text-mist">
          目前為關閉狀態，不監聽任何外部連接埠。開啟後即可透過家用 Wi-Fi 或 Cloudflare HTTPS 加密連線在手機使用 Phoenix。
        </p>
      )}
    </div>
  );
}
