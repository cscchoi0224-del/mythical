param([Parameter(Position = 0)][string]$Mode = "on")
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class PhoenixHdr {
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
    public static string Apply(string mode) {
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
        return report.ToString();
    }
}
"@
[PhoenixHdr]::Apply($Mode)
