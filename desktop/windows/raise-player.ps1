$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class PhoenixRaise {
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
1..5 | ForEach-Object {
    [PhoenixRaise]::Raise() | Out-Null
    Start-Sleep -Milliseconds 450
}
