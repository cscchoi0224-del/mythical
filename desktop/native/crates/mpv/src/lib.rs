//! mpv argv decisions copied from `desktop/windows/mpv.cjs`.
//!
//! The Electron process still spawns mpv. This crate is the place those
//! decisions move to, and `mythical-bridge` can already answer `mpv-args`
//! with the same strings. SVP, HDR, DLSS and shader choices do not go
//! through the webview; they are plain arguments.

use std::collections::BTreeSet;

use mythical_protocol::PlayBody;

#[derive(Clone, Debug, Default)]
pub struct PlayerHost {
    pub windows_dir: String,
    pub tmp_dir: String,
    pub svp_mpv: String,
    pub bundled_mpv: String,
    pub env_mpv: String,
    /// Extra mpv.exe candidates, in search order, after the bundled and env paths.
    pub candidates: Vec<String>,
    /// Files that exist. Paths are compared with forward slashes.
    pub present: BTreeSet<String>,
}

impl PlayerHost {
    pub fn exists(&self, path: &str) -> bool {
        self.present.contains(&slash(path))
    }
}

pub fn slash(path: &str) -> String {
    path.replace('\\', "/")
}

fn join(dir: &str, name: &str) -> String {
    format!("{}/{}", slash(dir).trim_end_matches('/'), name)
}

fn svp_dir(host: &PlayerHost) -> String {
    if host.svp_mpv.is_empty() || !host.exists(&host.svp_mpv) {
        return String::new();
    }
    slash(&host.svp_mpv)
        .rsplit_once('/')
        .map(|(dir, _)| dir.to_string())
        .unwrap_or_default()
}

pub fn want_svp(body: &PlayBody, host: &PlayerHost) -> bool {
    if svp_dir(host).is_empty() {
        return false;
    }
    if body.picture_rev.unwrap_or(0) >= 2 && body.interpolate == Some(false) {
        return false;
    }
    true
}

pub fn want_nvidia(body: &PlayBody) -> bool {
    if body.super_resolution == Some(true) || body.hdr == Some(true) {
        return true;
    }
    if body.picture_rev.unwrap_or(0) >= 2 {
        return false;
    }
    true
}

pub fn gpu_api_of(body: &PlayBody) -> &'static str {
    if body.dlss5 == Some(true) {
        return "d3d11";
    }
    match body.gpu_api.as_deref() {
        Some("vulkan") => "vulkan",
        Some("opengl") => "opengl",
        _ => "d3d11",
    }
}

pub fn nvidia_chain(body: &PlayBody) -> String {
    if body.super_resolution != Some(true) && body.hdr != Some(true) {
        return String::new();
    }
    let mut parts = Vec::new();
    if body.super_resolution == Some(true) {
        parts.push("scaling-mode=nvidia");
    }
    if body.hdr == Some(true) {
        parts.push("nvidia-true-hdr=yes");
    }
    format!("d3d11vpp={}", parts.join(":"))
}

pub fn shader_amount(shader: Option<&str>) -> &'static str {
    match shader {
        Some("low" | "light") => "0.25",
        Some("mid") => "0.45",
        Some("high" | "strong") => "0.7",
        Some("ultra") => "1",
        _ => "",
    }
}

fn level_at(level: Option<&str>) -> usize {
    match level {
        Some("low") => 0,
        Some("high") => 2,
        Some("ultra") => 3,
        _ => 1,
    }
}

fn pick<'a>(level: Option<&str>, values: &'a [&'a str]) -> &'a str {
    values.get(level_at(level)).copied().unwrap_or(values[1])
}

fn scale_of(scale: Option<&str>) -> &'static str {
    match scale {
        Some("bilinear") => "bilinear",
        Some("spline36" | "soft") => "spline36",
        Some("lanczos") => "lanczos",
        Some("ewa_lanczos" | "ewa") => "ewa_lanczos",
        Some("ewa_lanczossharp" | "sharp" | "sharper") => "ewa_lanczossharp",
        Some("mitchell") => "mitchell",
        Some("nnedi3") => "lanczos",
        _ => "",
    }
}

fn sharpen_filter(kind: Option<&str>, level: Option<&str>) -> String {
    match kind {
        Some("unsharp") => pick(level, &["unsharp=3:3:0.35:3:3:0.0", "unsharp=5:5:0.8:5:5:0.0", "unsharp=5:5:1.2:5:5:0.0", "unsharp=7:7:1.6:7:7:0.0"]).into(),
        Some("adaptive") => pick(level, &["unsharp=3:3:0.25:3:3:0.0", "unsharp=3:3:0.5:3:3:0.0", "unsharp=5:5:0.75:5:5:0.0", "unsharp=5:5:1.1:5:5:0.0"]).into(),
        _ => String::new(),
    }
}

fn denoise_filter(kind: Option<&str>, level: Option<&str>) -> String {
    match kind {
        Some("hqdn3d") => format!("hqdn3d={}", pick(level, &["1:1:1:1", "2:1:2:3", "4:3:6:6", "8:6:8:8"])),
        Some("nlmeans") => format!("nlmeans=s={}:p=7:r=15", pick(level, &["1", "3", "6", "10"])),
        Some("anime4k") => format!("nlmeans=s={}:p=3:r=9", pick(level, &["0.6", "1.2", "2.5", "4"])),
        _ => String::new(),
    }
}

fn deband_iterations(level: Option<&str>) -> &'static str {
    pick(level, &["1", "1", "2", "3"])
}

fn deband_threshold(level: Option<&str>) -> &'static str {
    pick(level, &["48", "64", "80", "96"])
}

/// Rewrite `#define curve_height` the way `adaptiveFile` does. The caller writes the file.
pub fn rewrite_adaptive(source: &str, level: Option<&str>) -> String {
    let height = pick(level, &["0.45", "0.8", "1.15", "1.6"]);
    let mut out = String::new();
    let mut replaced = false;
    for line in source.split_inclusive('\n') {
        let trimmed = line.trim_start();
        if !replaced && trimmed.starts_with("#define curve_height") {
            let nl = if line.ends_with('\n') { "\n" } else { "" };
            out.push_str(&format!("#define curve_height {height}{nl}"));
            replaced = true;
        } else {
            out.push_str(line);
        }
    }
    out
}

fn shader_files(body: &PlayBody, host: &PlayerHost) -> Vec<String> {
    let groups: &[(&str, &[&str])] = &[
        ("artcnn", &["ArtCNN_C4F16.glsl"]),
        ("anime4k", &["Anime4K_Clamp_Highlights.glsl", "Anime4K_Restore_CNN_VL.glsl", "Anime4K_Upscale_CNN_x2_VL.glsl", "Anime4K_AutoDownscalePre_x2.glsl", "Anime4K_AutoDownscalePre_x4.glsl", "Anime4K_Upscale_CNN_x2_M.glsl"]),
        ("krig", &["KrigBilateral.glsl"]),
        ("cfl", &["CfL_Prediction.glsl"]),
        ("ssim", &["SSimSuperRes.glsl"]),
        ("ravu", &["ravu-lite-ar-r4.hook"]),
    ];
    let mut names = Vec::new();
    if body.denoise.as_deref() == Some("nlmeans-lite") {
        names.push("nlmeans_light.glsl".to_string());
    }
    if body.scale.as_deref() == Some("nnedi3") {
        names.push("nnedi3-nns32-win8x6.hook".to_string());
    }
    if let Some(shader) = body.shader.as_deref() {
        if let Some((_, files)) = groups.iter().find(|(key, _)| *key == shader) {
            names.extend(files.iter().map(|name| (*name).to_string()));
        }
    }
    if body.sharpen.as_deref() == Some("adaptive-sharpen") {
        let source = join(&host.windows_dir, "shaders/adaptive-sharpen.glsl");
        if host.exists(&source) {
            let height = pick(body.sharpen_level.as_deref(), &["0.45", "0.8", "1.15", "1.6"]);
            let tmp = if host.tmp_dir.is_empty() { "tmp" } else { &host.tmp_dir };
            names.push(join(tmp, &format!("phoenix-adaptive-{height}.glsl")));
        }
    }
    names
        .into_iter()
        .map(|name| {
            if name.contains('/') || name.contains('\\') {
                slash(&name)
            } else {
                slash(&join(&join(&host.windows_dir, "shaders"), &name))
            }
        })
        .filter(|file| host.exists(file) || file.contains("phoenix-adaptive-"))
        .collect()
}

fn svp_shader_files(host: &PlayerHost) -> Vec<String> {
    ["hdeband.glsl", "adaptive-sharpen.glsl"]
        .into_iter()
        .map(|name| slash(&join(&join(&host.windows_dir, "shaders"), name)))
        .filter(|file| host.exists(file))
        .collect()
}

fn svp_render_args(host: &PlayerHost) -> Vec<String> {
    let mut args = vec![
        "--vo=gpu-next".into(),
        "--gpu-api=d3d11".into(),
        "--gpu-context=d3d11".into(),
        "--deband=no".into(),
    ];
    for file in svp_shader_files(host) {
        args.push(format!("--glsl-shader={file}"));
    }
    args
}

fn theme_opts(body: &PlayBody) -> Vec<String> {
    vec![
        format!("phoenix-osc-theme={}", if body.theme.as_deref() == Some("light") { "light" } else { "dark" }),
        format!("phoenix-osc-fullscreen={}", if body.fullscreen == Some(false) { "no" } else { "yes" }),
    ]
}

fn svp_play_args(body: &PlayBody, playlist: &str, host: &PlayerHost) -> Vec<String> {
    let sr = slash(&join(&host.windows_dir, "phoenix-sr.lua"));
    let skin = slash(&join(&host.windows_dir, "phoenix-osc.lua"));
    let mut opts = theme_opts(body);
    let mut picture_args = Vec::new();
    if host.exists(&sr) {
        picture_args.push(format!("--script={sr}"));
        opts.push("phoenix-sr-svp=yes".into());
        if want_nvidia(body) {
            opts.push("phoenix-sr-on=yes".into());
        }
        if body.hdr == Some(true) {
            opts.push("phoenix-sr-hdr=yes".into());
        }
        if body.hdr == Some(true) || body.open_hdr == Some(true) {
            opts.push("phoenix-sr-hold=yes".into());
        }
    }
    let mut args = vec![
        "--input-ipc-server=mpvpipe".into(),
        "--hwdec=d3d11va".into(),
        "--hwdec-codecs=all".into(),
        "--vd-lavc-dr=yes".into(),
        "--hr-seek-framedrop=no".into(),
        "--no-resume-playback".into(),
        "--cache=yes".into(),
        "--demuxer-max-bytes=512MiB".into(),
        "--demuxer-readahead-secs=30".into(),
        "--framedrop=no".into(),
        "--video-sync=audio".into(),
        "--force-window=yes".into(),
        "--focus-on=open".into(),
        "--ontop=yes".into(),
        "--no-terminal".into(),
        if body.fullscreen == Some(false) { "--no-fs" } else { "--fs" }.into(),
        if body.close_on_end == Some(true) { "--keep-open=no" } else { "--keep-open=yes" }.into(),
        if body.autoplay == Some(false) { "--pause=yes" } else { "--pause=no" }.into(),
    ];
    args.extend(svp_render_args(host));
    if host.exists(&skin) {
        args.push("--osc=no".into());
        args.push("--osd-bar=no".into());
        args.push(format!("--script={skin}"));
    }
    args.extend(picture_args);
    if !opts.is_empty() {
        args.push(format!("--script-opts={}", opts.join(",")));
    }
    args.push(format!("--playlist={playlist}"));
    args
}

pub fn build_args(body: &PlayBody, playlist: &str, safe: bool, host: &PlayerHost) -> Vec<String> {
    if !safe && want_svp(body, host) {
        return svp_play_args(body, playlist, host);
    }
    let hdr = !safe && body.hdr == Some(true);
    let gpu_api = gpu_api_of(body);
    let svp = want_svp(body, host);
    let hwdec = "d3d11va";
    let forced_api = !safe && (body.hdr == Some(true) || body.super_resolution == Some(true) || body.dlss5 == Some(true));
    let vo = if svp {
        "gpu"
    } else if hdr || body.renderer.as_deref() != Some("gpu") {
        "gpu-next"
    } else {
        "gpu"
    };
    let mut args = vec![
        format!("--hwdec={hwdec}"),
        "--hwdec-codecs=all".into(),
        format!("--vd-lavc-dr={}", if svp { "no" } else { "yes" }),
        format!("--gpu-api={}", if forced_api { "d3d11" } else { gpu_api }),
        format!("--vo={vo}"),
        "--priority=high".into(),
        "--cache=yes".into(),
        "--demuxer-max-bytes=512MiB".into(),
        "--demuxer-readahead-secs=30".into(),
        "--framedrop=no".into(),
        "--video-sync=audio".into(),
        "--force-window=yes".into(),
        "--focus-on=open".into(),
        "--ontop=yes".into(),
        "--no-terminal".into(),
        "--term-osd=no".into(),
        "--load-osd-console=no".into(),
        format!("--input-ipc-server={}", if !safe && svp { "mpvpipe" } else { "phoenix-mpv" }),
        if body.fullscreen == Some(false) { "--no-fs" } else { "--fs" }.into(),
        if body.close_on_end == Some(true) { "--keep-open=no" } else { "--keep-open=yes" }.into(),
        if body.autoplay == Some(false) { "--pause=yes" } else { "--pause=no" }.into(),
    ];
    let scale = scale_of(body.scale.as_deref());
    if !scale.is_empty() {
        args.push(format!("--scale={scale}"));
    }
    if !safe {
        if let Some(deband) = body.deband.as_deref() {
            if !deband.is_empty() && deband != "off" {
                args.push("--deband=yes".into());
                args.push(format!("--deband-iterations={}", deband_iterations(Some(deband))));
                args.push(format!("--deband-threshold={}", deband_threshold(Some(deband))));
            }
        }
    }
    let sharp = if safe || svp { String::new() } else { sharpen_filter(body.sharpen.as_deref(), body.sharpen_level.as_deref()) };
    let noise = if safe || svp { String::new() } else { denoise_filter(body.denoise.as_deref(), body.denoise_level.as_deref()) };
    let sr = slash(&join(&host.windows_dir, "phoenix-sr.lua"));
    let use_nvidia = !safe && host.exists(&sr) && (body.super_resolution == Some(true) || body.hdr == Some(true) || svp);
    let nvidia = if safe { String::new() } else { nvidia_chain(body) };
    let mut vfs = Vec::new();
    if !nvidia.is_empty() {
        vfs.push(format!("@phoenix-nv:{nvidia}"));
    }
    if !noise.is_empty() {
        vfs.push(format!("@phoenix-denoise:{noise}"));
    }
    if !sharp.is_empty() {
        vfs.push(format!("@phoenix-sharp:{sharp}"));
    }
    if !vfs.is_empty() && !svp {
        args.push(format!("--vf={}", vfs.join(",")));
    }
    if !svp {
        args.push("--no-config".into());
        args.push("--load-scripts=no".into());
    }
    args.push(if hdr { "--target-colorspace-hint=yes".into() } else { "--target-colorspace-hint=no".into() });
    if !safe && (svp || body.hdr == Some(true) || body.super_resolution == Some(true) || body.dlss5 == Some(true)) {
        args.push("--gpu-context=d3d11".into());
    }
    let amount = if safe { "" } else { shader_amount(body.shader.as_deref()) };
    if !amount.is_empty() {
        args.push(format!("--sharpen={amount}"));
    }
    if !safe {
        for file in shader_files(body, host) {
            args.push(format!("--glsl-shader={file}"));
        }
    }
    let skin = slash(&join(&host.windows_dir, "phoenix-osc.lua"));
    let mut opts = theme_opts(body);
    if !safe && host.exists(&skin) {
        args.push("--osc=no".into());
        args.push("--osd-bar=no".into());
        args.push(format!("--script={skin}"));
    }
    if use_nvidia {
        args.push(format!("--script={sr}"));
        if body.super_resolution == Some(true) {
            opts.push("phoenix-sr-on=yes".into());
        }
        if hdr {
            opts.push("phoenix-sr-hdr=yes".into());
        }
        if hdr || body.open_hdr == Some(true) {
            opts.push("phoenix-sr-hold=yes".into());
        }
        if svp {
            opts.push("phoenix-sr-svp=yes".into());
        }
    }
    if !safe {
        args.push(format!("--script-opts={}", opts.join(",")));
    }
    args.push(format!("--playlist={playlist}"));
    args
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DlssKeys {
    pub keys: Vec<(String, String)>,
    pub scale: String,
    pub passes: String,
    pub dlaa: bool,
}

pub fn dlss_keys(body: &PlayBody) -> DlssKeys {
    let dlaa = body.dlaa != Some(false);
    let scale = if dlaa {
        "100".into()
    } else if matches!(body.dlss_scale.as_deref(), Some("75" | "50")) {
        body.dlss_scale.clone().unwrap()
    } else {
        "100".into()
    };
    let passes = if matches!(body.dlss_passes.as_deref(), Some("1" | "2" | "3" | "4")) {
        body.dlss_passes.clone().unwrap()
    } else {
        "1".into()
    };
    let strength = match body.dlss_strength.as_deref() {
        Some("low") => "0.4",
        Some("high") => "1",
        _ => "0.7",
    };
    let mut keys: Vec<(String, String)> = [
        ("ConfigVersion", "10"),
        ("ConfigRevision", "1"),
        ("EnableHooks", "2"),
        ("NeuralUplift", if body.dlss_neural == Some(false) { "0" } else { "1" }),
        ("NRFollowInputRes", "0"),
        ("NRResolutionScale", if scale == "100" { "1" } else if scale == "75" { "0.75" } else { "0.5" }),
        ("NRPreUpscale", if scale == "100" { "0" } else { "1" }),
        ("NRPasses", passes.as_str()),
        ("NRIntensity", strength),
        ("NRColorStrength", strength),
        ("NRPreset", if body.dlss_network.as_deref() == Some("b") { "2" } else { "1" }),
        ("NRAutoMask", if body.dlss_mask == Some(true) { "1" } else { "0" }),
        ("NRDetailStability", "1"),
        ("NRNormGovernor", "1"),
        ("NRSkinIndependent", "0"),
    ]
    .into_iter()
    .map(|(key, value)| (key.to_string(), value.to_string()))
    .collect();
    let count: u32 = passes.parse().unwrap_or(1);
    for pass in 2..=count {
        keys.push((format!("NRPass{pass}Intensity"), strength.into()));
        keys.push((format!("NRPass{pass}Color"), strength.into()));
    }
    DlssKeys { keys, scale, passes, dlaa }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn host_with(files: &[&str]) -> PlayerHost {
        PlayerHost {
            windows_dir: "C:/mythical".into(),
            tmp_dir: "C:/tmp".into(),
            present: files.iter().map(|item| slash(item)).collect(),
            ..PlayerHost::default()
        }
    }

    fn has(args: &[String], needle: &str) -> bool {
        args.iter().any(|item| item == needle)
    }

    #[test]
    fn hdr_forces_d3d11_gpu_next_and_the_colorspace_hint() {
        let body = PlayBody { hdr: Some(true), ..PlayBody::default() };
        let args = build_args(&body, "list.m3u", false, &host_with(&[]));
        assert!(has(&args, "--hwdec=d3d11va"));
        assert!(has(&args, "--gpu-api=d3d11"));
        assert!(has(&args, "--vo=gpu-next"));
        assert!(has(&args, "--target-colorspace-hint=yes"));
        assert!(has(&args, "--gpu-context=d3d11"));
        assert!(has(&args, "--vf=@phoenix-nv:d3d11vpp=nvidia-true-hdr=yes"));
    }

    #[test]
    fn plain_vulkan_stays_vulkan() {
        let body = PlayBody { gpu_api: Some("vulkan".into()), renderer: Some("gpu".into()), ..PlayBody::default() };
        let args = build_args(&body, "list.m3u", false, &host_with(&[]));
        assert!(has(&args, "--gpu-api=vulkan"));
        assert!(has(&args, "--vo=gpu"));
        assert!(!args.iter().any(|item| item == "--gpu-context=d3d11"));
    }

    #[test]
    fn dlss_forces_d3d11_even_when_vulkan_was_asked() {
        let body = PlayBody { dlss5: Some(true), gpu_api: Some("vulkan".into()), ..PlayBody::default() };
        let args = build_args(&body, "list.m3u", false, &host_with(&[]));
        assert!(has(&args, "--gpu-api=d3d11"));
        assert!(has(&args, "--gpu-context=d3d11"));
    }

    #[test]
    fn svp_uses_auto_copy_and_can_be_turned_off() {
        let mut host = host_with(&["C:/Program Files/SVP 4/mpv64/mpv.exe", "C:/mythical/phoenix-sr.lua", "C:/mythical/shaders/hdeband.glsl"]);
        host.svp_mpv = "C:/Program Files/SVP 4/mpv64/mpv.exe".into();
        let on = build_args(&PlayBody { hdr: Some(true), ..PlayBody::default() }, "list.m3u", false, &host);
        assert!(has(&on, "--hwdec=d3d11va"));
        assert!(has(&on, "--demuxer-max-bytes=512MiB"));
        assert!(has(&on, "--demuxer-readahead-secs=30"));
        assert!(has(&on, "--framedrop=no"));
        assert!(!has(&on, "--hwdec=auto-copy"));
        assert!(!has(&on, "--framedrop=vo"));
        assert!(has(&on, "--vo=gpu-next"));
        assert!(on.iter().any(|item| item.contains("phoenix-sr-svp=yes") && item.contains("phoenix-sr-hdr=yes")));
        let off = PlayBody { picture_rev: Some(2), interpolate: Some(false), ..PlayBody::default() };
        let args = build_args(&off, "list.m3u", false, &host);
        assert!(has(&args, "--hwdec=d3d11va"));
        assert!(!has(&args, "--hwdec=auto-copy"));
    }

    #[test]
    fn dlss_scale_fifty_when_dlaa_is_off() {
        let body = PlayBody {
            dlaa: Some(false),
            dlss_scale: Some("50".into()),
            dlss_passes: Some("2".into()),
            dlss_strength: Some("high".into()),
            dlss_network: Some("b".into()),
            dlss_mask: Some(true),
            dlss_neural: Some(false),
            ..PlayBody::default()
        };
        let keys = dlss_keys(&body);
        let map: std::collections::BTreeMap<_, _> = keys.keys.into_iter().collect();
        assert_eq!(map["NRResolutionScale"], "0.5");
        assert_eq!(map["NRPreUpscale"], "1");
        assert_eq!(map["NRPasses"], "2");
        assert_eq!(map["NRIntensity"], "1");
        assert_eq!(map["NRPreset"], "2");
        assert_eq!(map["NRAutoMask"], "1");
        assert_eq!(map["NeuralUplift"], "0");
        assert_eq!(map["NRPass2Intensity"], "1");
        assert_eq!(map["NRPass2Color"], "1");
        assert!(!keys.dlaa);
    }

    #[test]
    fn adaptive_curve_replaces_the_define() {
        let next = rewrite_adaptive("#define curve_height 1.0\nfloat x;\n", Some("low"));
        assert_eq!(next, "#define curve_height 0.45\nfloat x;\n");
    }
}
