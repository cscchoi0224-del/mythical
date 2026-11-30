import { useEffect, useState } from "react";
import { RealmSwitch } from "@/components/realm-switch";
import { desktopShellUpdate } from "@/lib/desktop";
import { pikpakLogin } from "@/lib/pikpak/fns";
import { clearLogin, readLogin, useShelf, writeLogin } from "@/lib/shelf";
import type { Creds } from "@/lib/pikpak/types";

const WINDOWS_PAGE = "https://github.com/cscchoi0224-del/mythical/releases/download/v3.0-beta/Mythical-Windows-3.0-Beta.zip";

function makeDeviceId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function Gate() {
  const deviceId = useShelf((s) => s.deviceId);
  const setDeviceId = useShelf((s) => s.setDeviceId);
  const setSession = useShelf((s) => s.setSession);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [updateNote, setUpdateNote] = useState("");
  const [captchaUrl, setCaptchaUrl] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");

  useEffect(() => {
    const saved = readLogin();
    if (!saved) return;
    setUsername(saved.username);
    setPassword(saved.password);
  }, []);

  async function submit(token?: string) {
    const name = username.trim();
    if (!name || !password) {
      setMessage("請輸入 PikPak 帳號與密碼。");
      return;
    }
    setBusy(true);
    setMessage("");
    const id = deviceId.length === 32 ? deviceId : makeDeviceId();
    if (id !== deviceId) setDeviceId(id);
    try {
      const result = (await pikpakLogin({
        data: { username: name, password, deviceId: id, captchaToken: token || undefined },
      })) as { ok: boolean; message?: string; captchaUrl?: string; captchaToken?: string; username?: string; creds?: Creds };
      if (!result.ok || !result.creds || !result.username) {
        setCaptchaUrl(result.captchaUrl ?? "");
        setCaptchaToken(result.captchaToken ?? "");
        setMessage(result.captchaUrl ? "" : result.message || "登入沒有完成，請再試一次。");
        return;
      }
      setPassword("");
      setCaptchaUrl("");
      setCaptchaToken("");
      if (remember) writeLogin({ username: name, password });
      else clearLogin();
      setSession(result.username, result.creds);
    } catch {
      setMessage("登入沒有完成，請再試一次。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(22rem,32rem)]">
      <section className="relative hidden overflow-hidden border-r border-line bg-panel lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,color-mix(in_srgb,var(--color-brass)_28%,transparent),transparent_42%)]" />
        <div className="relative flex h-full flex-col justify-end p-10">
          <RealmSwitch size="hero" />
        </div>
      </section>
      <section className="flex min-h-screen flex-col justify-center bg-ink px-6 py-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="lg:hidden">
            <RealmSwitch />
          </div>
          <h1 className="mt-2 text-xl font-semibold text-ivory">接入 PikPak</h1>
          <form
            className="mt-6 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="block text-sm text-mist">
              帳號
              <input
                value={username}
                autoComplete="username"
                onChange={(event) => setUsername(event.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-line bg-panel px-3 text-ivory"
              />
            </label>
            <label className="block text-sm text-mist">
              密碼
              <input
                type="password"
                value={password}
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-line bg-panel px-3 text-ivory"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-ivory">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="size-4 accent-brass" />
              記住登入
            </label>
            {message ? <p className="text-sm text-danger">{message}</p> : null}
            {captchaUrl ? (
              <a href={captchaUrl} target="_blank" rel="noreferrer" className="block text-sm text-brass underline underline-offset-4">
                前往 PikPak 完成驗證
              </a>
            ) : null}
            <button type="submit" disabled={busy} className="h-11 w-full rounded-lg border border-brass bg-[#3a2e22] font-semibold text-brass disabled:opacity-60">
              {busy ? "正在登入" : "進入片庫"}
            </button>
            {captchaToken ? (
              <button type="button" disabled={busy} onClick={() => void submit(captchaToken)} className="h-11 w-full rounded-lg border border-line text-ivory">
                我已完成驗證
              </button>
            ) : null}
          </form>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a href={WINDOWS_PAGE} download="Mythical-Windows-3.0-Beta.zip" className="inline-flex text-sm text-mist underline underline-offset-4">
              下載 Windows 版
            </a>
            <button
              type="button"
              className="text-sm text-ivory underline underline-offset-4"
              onClick={() => {
                setUpdateNote("正在下載更新…");
                void desktopShellUpdate().then((result) => setUpdateNote(result.message));
              }}
            >
              自動更新
            </button>
          </div>
          {updateNote ? <p className="mt-2 text-sm text-mist">{updateNote}</p> : null}
        </div>
      </section>
    </main>
  );
}
