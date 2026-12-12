param([string]$Parent = "0")

$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DockWin {
  [DllImport("user32.dll")]
  public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)]
  public static extern IntPtr SetOwner(IntPtr hWnd, int index, IntPtr owner);
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);
}
"@

$dpi = [DockWin]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName System.Windows.Forms
$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.ShowInTaskbar = $false
$form.StartPosition = "Manual"
$form.BackColor = [System.Drawing.Color]::Black
$form.Width = 160
$form.Height = 90
$null = $form.Handle
if ($Parent -and $Parent -ne "0") {
  try { [void][DockWin]::SetOwner($form.Handle, -8, [IntPtr]::new([int64]$Parent)) } catch {}
}
Write-Output ("HWND " + $form.Handle.ToInt64())
Write-Output ("DPI " + $(if ($dpi) { "1" } else { "0" }))
[Console]::Out.Flush()

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $parts = $line.Trim().Split(" ", [System.StringSplitOptions]::RemoveEmptyEntries)
  if ($parts.Length -eq 0) { continue }
  switch ($parts[0]) {
    "PLACE" {
      if ($parts.Length -lt 5) { break }
      $x = [int]$parts[1]
      $y = [int]$parts[2]
      $w = [Math]::Max(80, [int]$parts[3])
      $h = [Math]::Max(45, [int]$parts[4])
      [void][DockWin]::SetWindowPos($form.Handle, [IntPtr]::Zero, $x, $y, $w, $h, 0x0010 -bor 0x0040)
      if (-not $form.Visible) { $form.Show() }
    }
    "HIDE" { $form.Hide() }
    "QUIT" { break }
  }
  [System.Windows.Forms.Application]::DoEvents()
}
$form.Close()
