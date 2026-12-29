$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class PhoenixWinHelper {
    const uint QDC_ONLY_ACTIVE_PATHS = 2;
    enum InfoType : uint { GetAdvancedColorInfo = 9, SetAdvancedColorState = 10 }
    [StructLayout(LayoutKind.Sequential)] struct LUID { public uint LowPart; public int HighPart; }
    [StructLayout(LayoutKind.Sequential)] struct Rational { public uint Numerator; public uint Denominator; }
    [StructLayout(LayoutKind.Sequential)] struct PathSourceInfo { public LUID adapterId; public uint id; public uint modeInfoIdx; public uint statusFlags; }
    [StructLayout(LayoutKind.Sequential)] struct PathTargetInfo { public LUID adapterId; public uint id; public uint modeInfoIdx; public uint outputTechnology; public uint rotation; public uint scaling; public Rational refreshRate; public uint scanLineOrdering; [MarshalAs(UnmanagedType.Bool)] public bool targetAvailable; public uint statusFlags; }
    [StructLayout(LayoutKind.Sequential)] struct PathInfo { public PathSourceInfo sourceInfo; public PathTargetInfo targetInfo; public uint flags; }
    [StructLayout(LayoutKind.Sequential)] struct ModeInfo { public uint infoType; public uint id; public LUID adapterId; public ulong a, b, c, d, e; }
    [StructLayout(LayoutKind.Sequential)] struct Header { public InfoType type; public uint size; public LUID adapterId; public uint id; }
    [StructLayout(LayoutKind.Sequential)] struct AdvancedColorInfo { public Header header; public uint value; public uint colorEncoding; public uint bitsPerColorChannel; }
    [StructLayout(LayoutKind.Sequential)] struct AdvancedColorState { public Header header; public uint value; }

    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint pathCount, out uint modeCount);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint pathCount, [Out] PathInfo[] paths, ref uint modeCount, [Out] ModeInfo[] modes, IntPtr topologyId);
    [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(ref AdvancedColorInfo packet);
    [DllImport("user32.dll")] static extern int DisplayConfigSetDeviceInfo(ref AdvancedColorState packet);

    const int SW_RESTORE = 9;
    const int SW_SHOW = 5;
    const uint SWP_NOMOVE = 0x0002;
    const uint SWP_NOSIZE = 0x0001;
    const uint SWP_SHOWWINDOW = 0x0040;
    const byte VK_MENU = 0x12;
    const uint KEYEVENTF_KEYUP = 0x0002;
    static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
    delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr hWnd);
    [DllImport("user32.dll")] static extern IntPtr SetFocus(IntPtr hWnd);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();

    public static string ApplyHdr(string mode) {
        if (mode != "off" && mode != "query") mode = "on";
        uint pathCount, modeCount;
        int err = GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, out pathCount, out modeCount);
        if (err != 0) return "sizes " + err;
        var paths = new PathInfo[pathCount];
        var modes = new ModeInfo[modeCount];
        err = QueryDisplayConfig(QDC_ONLY_ACTIVE_PATHS, ref pathCount, paths, ref modeCount, modes, IntPtr.Zero);
        if (err != 0) return "query " + err;
        var report = new StringBuilder();
        for (int i = 0; i < pathCount; i++) {
            var info = new AdvancedColorInfo();
            info.header.type = InfoType.GetAdvancedColorInfo;
            info.header.size = (uint)Marshal.SizeOf(typeof(AdvancedColorInfo));
            info.header.adapterId = paths[i].targetInfo.adapterId;
            info.header.id = paths[i].targetInfo.id;
            DisplayConfigGetDeviceInfo(ref info);
            bool enabled = (info.value & 2) != 0;
            bool changed = false;
            if ((mode == "on" && !enabled) || (mode == "off" && enabled)) {
                var state = new AdvancedColorState();
                state.header.type = InfoType.SetAdvancedColorState;
                state.header.size = (uint)Marshal.SizeOf(typeof(AdvancedColorState));
                state.header.adapterId = paths[i].targetInfo.adapterId;
                state.header.id = paths[i].targetInfo.id;
                state.value = mode == "off" ? 0u : 1u;
                int setErr = DisplayConfigSetDeviceInfo(ref state);
                changed = setErr == 0;
                DisplayConfigGetDeviceInfo(ref info);
                enabled = (info.value & 2) != 0;
                report.Append("set=").Append(setErr).Append(" ");
            }
            report.Append("enabled=").Append(enabled).Append(" changed=").Append(changed).Append("; ");
        }
        return report.ToString().Replace("\r", " ").Replace("\n", " ").Trim();
    }

    static void Focus(IntPtr hWnd) {
        if (!IsWindowVisible(hWnd)) return;
        ShowWindow(hWnd, IsIconic(hWnd) ? SW_RESTORE : SW_SHOW);
        SetWindowPos(hWnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        IntPtr fg = GetForegroundWindow();
        uint unused;
        uint fgThread = GetWindowThreadProcessId(fg, out unused);
        uint targetThread = GetWindowThreadProcessId(hWnd, out unused);
        uint me = GetCurrentThreadId();
        bool fromFg = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
        bool toTarget = targetThread != 0 && targetThread != me && targetThread != fgThread && AttachThreadInput(me, targetThread, true);
        keybd_event(VK_MENU, 0, 0, UIntPtr.Zero);
        BringWindowToTop(hWnd);
        SetForegroundWindow(hWnd);
        SetFocus(hWnd);
        keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
        if (toTarget) AttachThreadInput(me, targetThread, false);
        if (fromFg) AttachThreadInput(me, fgThread, false);
    }

    public static int Raise() {
        int count = 0;
        EnumWindows((hWnd, lParam) => {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            string name = "";
            try { name = Process.GetProcessById((int)pid).ProcessName; } catch { return true; }
            if (!name.Equals("mpv", StringComparison.OrdinalIgnoreCase)) return true;
            Focus(hWnd);
            count++;
            return true;
        }, IntPtr.Zero);
        return count;
    }
}
"@

[Console]::Out.WriteLine("READY")
[Console]::Out.Flush()

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $trimmed = $line.Trim()
    if ($trimmed -eq "") { continue }
    if ($trimmed -eq "QUIT") { break }
    $parts = $trimmed -split '\s+', 3
    if ($parts.Length -lt 2) { continue }
    $id = $parts[0]
    $cmd = $parts[1]
    $arg = if ($parts.Length -ge 3) { $parts[2] } else { "" }
    try {
        if ($cmd -eq "HDR") {
            $out = [PhoenixWinHelper]::ApplyHdr($arg)
            [Console]::Out.WriteLine("RES $id $out")
        } elseif ($cmd -eq "RAISE") {
            $count = [PhoenixWinHelper]::Raise()
            [Console]::Out.WriteLine("RES $id $count")
        } else {
            [Console]::Out.WriteLine("RES $id")
        }
    } catch {
        [Console]::Out.WriteLine("RES $id")
    }
    [Console]::Out.Flush()
}
