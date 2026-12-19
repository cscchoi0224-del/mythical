param([string]$Parent = "0")

$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
public static class DockWin {
  public static readonly ConcurrentQueue<string> Lines = new ConcurrentQueue<string>();
  public static void Push(string line) { Lines.Enqueue(line); }
  public static string Pop() {
    string line;
    return Lines.TryDequeue(out line) ? line : null;
  }
  [DllImport("user32.dll")]
  public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)]
  public static extern IntPtr SetOwner(IntPtr hWnd, int index, IntPtr owner);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW", SetLastError = true)]
  public static extern IntPtr GetStyle(IntPtr hWnd, int index);
  public static void NoActivate(IntPtr hwnd) {
    long style = GetStyle(hwnd, -20).ToInt64();
    style |= 0x08000080;
    SetOwner(hwnd, -20, new IntPtr(style));
  }
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int command);
  [DllImport("gdi32.dll")]
  public static extern IntPtr CreateRoundRectRgn(int left, int top, int right, int bottom, int widthEllipse, int heightEllipse);
  [DllImport("user32.dll")]
  public static extern int SetWindowRgn(IntPtr hWnd, IntPtr region, bool redraw);
  public delegate bool EnumProc(IntPtr hWnd, IntPtr param);
  [DllImport("user32.dll")]
  public static extern bool EnumChildWindows(IntPtr parent, EnumProc callback, IntPtr param);
  public static int Radius = 16;
  public static int Width = 160;
  public static int Height = 90;
  static void Round(IntPtr hwnd, int w, int h) {
    int d = Math.Max(8, Radius * 2);
    IntPtr region = CreateRoundRectRgn(0, 0, w + 1, h + 1, d, d);
    SetWindowRgn(hwnd, region, true);
  }
  public static bool RoundChild(IntPtr hwnd, IntPtr unused) {
    Round(hwnd, Width, Height);
    return true;
  }
  static readonly EnumProc ChildRound = RoundChild;
  public static void RoundAll(IntPtr parent) {
    Round(parent, Width, Height);
    EnumChildWindows(parent, ChildRound, IntPtr.Zero);
  }
  public static void StartReader() {
    var thread = new System.Threading.Thread(() => {
      try {
        while (true) {
          var line = Console.In.ReadLine();
          if (line == null) { Lines.Enqueue("QUIT"); break; }
          Lines.Enqueue(line);
        }
      } catch { Lines.Enqueue("QUIT"); }
    });
    thread.IsBackground = true;
    thread.Start();
  }
}
"@

$dpi = [DockWin]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.ShowInTaskbar = $false
$form.StartPosition = "Manual"
$form.BackColor = [System.Drawing.Color]::Black
$form.Cursor = [System.Windows.Forms.Cursors]::Arrow
$form.Width = 160
$form.Height = 90
$null = $form.Handle
[DockWin]::NoActivate($form.Handle)
if ($Parent -and $Parent -ne "0") {
  try { [void][DockWin]::SetOwner($form.Handle, -8, [IntPtr]::new([int64]$Parent)) } catch {}
}
[DockWin]::StartReader()
Write-Output ("HWND " + $form.Handle.ToInt64())
Write-Output ("DPI " + $(if ($dpi) { "1" } else { "0" }))
[Console]::Out.Flush()

$lastPlace = ""
$quit = $false
while (-not $quit) {
  [System.Windows.Forms.Application]::DoEvents()
  while ($true) {
    $line = [DockWin]::Pop()
    if (-not $line) { break }
    $parts = $line.Trim().Split(" ", [System.StringSplitOptions]::RemoveEmptyEntries)
    if ($parts.Length -eq 0) { continue }
    switch ($parts[0]) {
      "PLACE" {
        if ($parts.Length -lt 5) { break }
        if ($line -eq $lastPlace) { break }
        $prev = $lastPlace
        $lastPlace = $line
        $x = [int]$parts[1]
        $y = [int]$parts[2]
        $w = [Math]::Max(80, [int]$parts[3])
        $h = [Math]::Max(45, [int]$parts[4])
        if ($parts.Length -ge 6) { [DockWin]::Radius = [Math]::Max(8, [int]$parts[5]) }
        $sizeChanged = $prev -notmatch " $w $h "
        [DockWin]::Width = $w
        [DockWin]::Height = $h
        [void][DockWin]::SetWindowPos($form.Handle, [IntPtr]::Zero, $x, $y, $w, $h, 0x0010 -bor 0x0040 -bor 0x0004)
        [void][DockWin]::ShowWindow($form.Handle, 4)
        [DockWin]::NoActivate($form.Handle)
        if ($sizeChanged) { try { [DockWin]::RoundAll($form.Handle) } catch {} }
      }
      "HIDE" { $form.Hide() }
      "QUIT" { $quit = $true }
    }
  }
  Start-Sleep -Milliseconds 12
}
$form.Close()
