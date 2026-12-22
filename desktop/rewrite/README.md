# Mythical GPUI 階段 1

這不是 [v8.17](https://github.com/cscchoi0224-del/mythical/releases/tag/v8.17) 的替代品。v8.17 仍是 Electron 殼。這裡是用 GPUI 重寫的第一個可檢查切片，標成 prerelease，不蓋掉 Latest。

階段 1 只保證四件事的形狀：

1. GPUI 畫殼，不把 mpv 的畫面畫進自己的 swapchain。
2. GPUI 0.3 的 `Window` 有 `HasWindowHandle`，父 HWND 不用猜。同版 `NativeView` 只在 macOS 合成原生視窗，所以 Windows 仍自己建 child HWND，`wid` 指到子視窗。
3. 執行時載入 SVP 的 `libmpv-2.dll`，不要自行編譯一份沒有 Vapoursynth 的 mpv。
4. 時間軸拖曳時送 keyframe seek，鬆開才送 exact seek，拖曳中忽略 `time-pos`。


## 什麼還沒做

- 沒有在這份 release 裡附上 Windows exe。GPUI 與 SVP 的 DLL 必須在你的 Windows 上編、並對到父視窗 HWND。
- Phoenix 書架、Chimera、動畫都還不在這個切片裡。
- `desktop/gpui` 是舊的嘗試：它用 GPUI 畫介面，然後另外叫起 `mpv.exe`。那條路不嵌畫面，也不是這份。

## 目錄

```text
crates/mythical-player        時間軸狀態機，無 GPUI
crates/mythical-mpv           libmpv 動態載入、SVP 選項、事件執行緒
crates/mythical-platform-win  child HWND
crates/mythical-app           GPUI Kit 殼
```

## 在 Windows 上建

需要 Rust **1.100 或更新**（`gpui-macros` 0.3 用了已穩定的 `str::trim_prefix`）、VS Build Tools，以及已安裝的 SVP 4（它會帶 `libmpv-2.dll`）。

```powershell
cd desktop\rewrite
cargo test
cargo run -p mythical
```

環境變數 `MYTHICAL_LIBMPV` 可指向 DLL。沒設的話會依序找：

- `C:\Program Files (x86)\SVP 4\mpv64\libmpv-2.dll`
- `C:\Program Files\SVP 4\mpv64\libmpv-2.dll`
- `%LOCALAPPDATA%\Mythical\libmpv-2.dll`

SVP 與程式必須同一個使用者身分執行，不要一邊用系統管理員。管線名字固定是 `mpvpipe`。硬解固定先設 `hwdec=auto-copy`。載入後看 `hwdec-current` 必須帶 `-copy`，`vf` 必須含 `vapoursynth`，否則狀態列會寫「SVP 未掛上」，不會假裝成功。

## 鎖定版本

`gpui-kit = "=1.1.0"`。GPUI 本身仍是 pre-1.0，不要順手升級。
