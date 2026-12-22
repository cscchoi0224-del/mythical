# Mythical Phoenix（GPUI）

這不是 [v8.17](https://github.com/cscchoi0224-del/mythical/releases/tag/v8.17)。v8.17 仍是 Electron，更新通道不會吃到這個分支。沒有奇美拉，也沒有 PikPak。

左邊是本機書架，右邊由 **SVP 4 的 mpv.exe** 畫進一個無邊框視窗，蓋在播放區上面。做法跟現有 Mythical 的嵌入視窗一樣：GPUI 的畫面是 GPU 的，子 HWND 會被蓋住，所以不能做成子視窗。

播放參數跟現有 Mythical 一樣：`hwdec=d3d11va`、`vo=gpu-next`、`gpu-api=d3d11`、管線 `mpvpipe`。SVP 4 要先開著，而且不要用系統管理員身分跑這個程式。

## 在你已經 clone 的目錄

```powershell
cd $env:USERPROFILE\mythical
git pull
cd desktop\rewrite
cargo run -p mythical
```

需要 Rust 1.100 或更新，以及 Visual Studio 的 C++ 建置工具。第一次編 GPUI 會很久。

找不到 mpv 時設：

```powershell
$env:MYTHICAL_MPV = "C:\Program Files (x86)\SVP 4\mpv64\mpv.exe"
```

## 操作

- 開啟檔案 / 開啟資料夾。書架只列這一層的影片，重新開啟時會回到上次的資料夾。
- 空白鍵播放暫停，左右 5 秒，Shift 左右 30 秒。播完會自動下一則。
- 上下調音量，音量會記住。`-` `=` 縮放時間軸，滾輪在時間軸上也縮放，縮放時游標下的時間不動。
- 拖時間軸先跳關鍵幀，放開才精確 seek。拖的時候忽略播放時鐘。
- `n` / `p` 下一則上一則，`s` 停止，`f` 全螢幕。
- 「SVP 開」走 `mpvpipe`（SVP 會掛上）。改成「SVP 關」改走另一條管線，不插幀。
- 快捷鍵要焦點在控制列。點到影片區時，用畫面上的按鈕。

狀態列會寫 SVP 有沒有掛上。沒掛上先關掉其他 mpv，再按「重接」。
