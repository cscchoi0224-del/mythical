local mp = require("mp")
local options = require("mp.options")
local utils = require("mp.utils")
local unpack = table.unpack or unpack

local o = { on = "no", hdr = "no", svp = "no", hold = "no", sdr = "no" }
options.read_options(o, "phoenix-sr")

local SCRUB_GRACE_SEC = 1.0
local RAPID_TAP_SEC = 1.1

local shaders = {}
local shaders_set = false
local sharp = ""
local noise = ""
local nvidia = ""
local hdr_unsupported = false
local hdr_legacy = false
local hdr_warned_file = false
local file_loaded_at = 0

local applying = false
local apply_guard_timer = nil
local apply_timer = nil
local switch_guard_timer = nil
local scrub_restore_timer = nil
local hdr_idle_timer = nil
local hdr_check_timer = nil

local closing = false
local minimized = false
local switching = false
local idle_active = true

local scrubbing = false
local scrub_active_drag = false
local holds = 0
local saved_svp_clause = ""
local saved_vf = ""
local last_key_seek_at = -100

local vf_str = ""
local vf_str_seen = false
local vf_list = {}
local vf_list_seen = false
local glsl_list = {}
local glsl_seen = false
local osd_w = 0
local vid_w = 0
local out_w = 0

local function script_dir()
  local src = debug.getinfo(1, "S").source or ""
  if src:sub(1, 1) == "@" then src = src:sub(2) end
  return src:match("^(.*)[/\\]") or ""
end

local function later(cmd, done)
  if mp.command_native_async then
    mp.command_native_async(cmd, function(success, result, err)
      if done then done(success, result, err) end
    end)
    return
  end
  local ok = pcall(function() mp.commandv(unpack(cmd)) end)
  if done then done(ok) end
end

local function end_applying()
  applying = false
  if apply_guard_timer then
    apply_guard_timer:kill()
    apply_guard_timer = nil
  end
end

local function run_vf_seq(cmds, done)
  if #cmds == 0 then
    if done then done(true) end
    return
  end
  applying = true
  if apply_guard_timer then apply_guard_timer:kill() end
  apply_guard_timer = mp.add_timeout(1.5, function()
    apply_guard_timer = nil
    applying = false
  end)
  local idx = 0
  local all_ok = true
  local function step()
    idx = idx + 1
    local cmd = cmds[idx]
    if not cmd then
      end_applying()
      if done then done(all_ok) end
      return
    end
    later(cmd, function(success)
      if success == false then all_ok = false end
      step()
    end)
  end
  step()
end

local function keep_hdr()
  if o.hold ~= "yes" then return end
  local ps1 = script_dir() .. "\\enable-hdr.ps1"
  mp.command_native_async({
    name = "subprocess",
    playback_only = false,
    detach = true,
    args = { "powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1, "on" },
  }, function() end)
end

local function current_vf_str()
  if vf_str_seen and (vf_str ~= "" or #vf_list == 0) then return vf_str end
  return mp.get_property("vf") or ""
end

local function current_vf_list()
  if vf_list_seen then return vf_list end
  local list = mp.get_property_native("vf")
  return type(list) == "table" and list or {}
end

local function has_label(label)
  local needle = label:gsub("^@", "")
  for _, filter in ipairs(current_vf_list()) do
    if type(filter) == "table" and tostring(filter.label or "") == needle then
      return true
    end
  end
  return current_vf_str():find(label, 1, true) ~= nil
end

local function svp_ready()
  if o.svp ~= "yes" then return false end
  for _, filter in ipairs(current_vf_list()) do
    if type(filter) == "table" then
      local blob = (tostring(filter.name or "") .. " " .. tostring(filter.label or "")):lower()
      if blob:find("vapour", 1, true) or blob:find("svp", 1, true) then
        return true
      end
    end
  end
  return current_vf_str():lower():find("vapour", 1, true) ~= nil
end

local function norm_path(value)
  return tostring(value or ""):gsub("\\", "/"):lower()
end

local function current_shaders()
  if glsl_seen then return glsl_list end
  local raw = mp.get_property_native("glsl-shaders")
  if type(raw) == "table" then return raw end
  local str = tostring(mp.get_property("glsl-shaders") or "")
  if str == "" then return {} end
  local out = {}
  for item in str:gmatch("[^;]+") do
    local trimmed = item:match("^%s*(.-)%s*$")
    if trimmed ~= "" then out[#out + 1] = trimmed end
  end
  return out
end

local function same_shaders(current, list)
  if #current ~= #list then return false end
  for i = 1, #list do
    if norm_path(current[i]) ~= norm_path(list[i]) then return false end
  end
  return true
end

local function apply_shaders(done)
  if not shaders_set then
    if done then done() end
    return
  end
  local current = current_shaders()
  if same_shaders(current, shaders) then
    if done then done() end
    return
  end
  local cmds = { { "change-list", "glsl-shaders", "clr", "" } }
  for _, file in ipairs(shaders) do
    cmds[#cmds + 1] = { "change-list", "glsl-shaders", "append", file }
  end
  run_vf_seq(cmds, function()
    if done then done() end
  end)
end

local function set_if_diff(prop, value)
  if mp.get_property(prop) == value then return end
  later({ "set", prop, tostring(value) })
end

local function effective_hdr()
  return o.hdr == "yes" and not hdr_unsupported
end

local schedule_apply

local function sync_colorspace()
  if o.sdr == "yes" then
    set_if_diff("target-colorspace-hint", "no")
    set_if_diff("target-prim", "bt.709")
    set_if_diff("target-trc", "bt.1886")
    set_if_diff("d3d11-output-format", "rgba8")
    return
  end
  if effective_hdr() then
    set_if_diff("target-colorspace-hint", hdr_legacy and "yes" or "auto")
    set_if_diff("inverse-tone-mapping", "no")
    o.hold = "yes"
  else
    set_if_diff("target-colorspace-hint", "no")
  end
  set_if_diff("target-prim", "auto")
  set_if_diff("target-trc", "auto")
  set_if_diff("d3d11-output-format", "auto")
end

local function schedule_hdr_verify()
  if hdr_check_timer then hdr_check_timer:kill(); hdr_check_timer = nil end
  if not effective_hdr() or hdr_warned_file or closing or switching then return end
  hdr_check_timer = mp.add_timeout(1.2, function()
    hdr_check_timer = nil
    if not effective_hdr() or hdr_warned_file or closing or switching or minimized then return end
    local raw = current_vf_str()
    if not raw:find("nvidia-true-hdr=yes", 1, true) then return end
    local gamma = tostring(mp.get_property("video-out-params/gamma") or ""):lower()
    if gamma == "pq" or gamma == "hlg" then return end
    if gamma == "" then return end
    if not hdr_legacy then
      hdr_legacy = true
      schedule_apply(0.05)
      return
    end
    hdr_warned_file = true
    mp.osd_message("目前 MPV 未輸出 HDR10（請確認 Windows HDR 與 NVIDIA App 設定）", 4)
  end)
end

local function extract_scale(text)
  local val = tostring(text or ""):match("scale=([0-9%.]+)")
  return val or ""
end

local function current_nv_scale()
  for _, filter in ipairs(current_vf_list()) do
    if type(filter) == "table" and tostring(filter.label or "") == "phoenix-nv" then
      if type(filter.params) == "table" and filter.params.scale ~= nil then
        return tostring(filter.params.scale)
      end
      return ""
    end
  end
  return extract_scale(current_vf_str())
end

local function same_scale(want_str, cur_str)
  local a = tostring(want_str or "")
  local b = tostring(cur_str or "")
  if a == "" and b == "" then return true end
  local na = tonumber(a)
  local nb = tonumber(b)
  if not na or not nb then return false end
  return math.abs(na - nb) < 0.02
end

local function incoming_width()
  local w = vid_w
  if w < 64 then w = mp.get_property_number("width") or 0 end
  if w >= 64 then return w end
  w = out_w
  if w < 64 then w = mp.get_property_number("video-out-params/w") or 0 end
  local cur_scale = tonumber(current_nv_scale())
  if cur_scale and cur_scale > 1.05 and w >= 128 then w = w / cur_scale end
  return w
end

local function format_scale(value)
  local s = string.format("%.2f", value):gsub("0+$", ""):gsub("%.$", "")
  return s
end

local function source_is_hdr()
  local g = tostring(mp.get_property("video-params/gamma") or ""):lower()
  return g == "pq" or g == "hlg"
end

local function source_is_high_bitdepth()
  local fmt = tostring(mp.get_property("video-params/pixelformat") or ""):lower()
  return fmt:find("10", 1, true) ~= nil or fmt:find("12", 1, true) ~= nil or fmt:find("16", 1, true) ~= nil
end

local function nvidia_filter(allow_hdr)
  local src_hdr = source_is_hdr()
  local src_10bit = source_is_high_bitdepth()
  local want_hdr = allow_hdr ~= false and effective_hdr() and not src_hdr
  if o.on ~= "yes" and not want_hdr then return "" end
  local bits = {}
  if want_hdr and hdr_legacy then
    bits[#bits + 1] = "format=x2bgr10"
  end
  local need_sr = false
  -- Only apply NVIDIA VSR when actually upscaling an 8-bit SDR video.
  -- Running 1:1 d3d11vpp=scaling-mode=nvidia on 4K (2160p) or 10-bit/HDR sources
  -- causes NVIDIA VideoProcessorBlt to output solid magenta (#FF00FF).
  if o.on == "yes" and not src_hdr and not src_10bit then
    local vw = incoming_width()
    local ow = osd_w
    if ow < 64 then ow = mp.get_property_number("osd-width") or 0 end
    if vw >= 64 and ow >= vw * 1.05 then
      local target_w = math.min(ow, 3840)
      if target_w > vw * 1.05 then
        local factor = math.min(target_w / vw, 4.0)
        factor = math.floor(factor * 100 + 0.5) / 100
        if factor >= 1.05 then
          bits[#bits + 1] = "scale=" .. format_scale(factor)
          bits[#bits + 1] = "scaling-mode=nvidia"
          need_sr = true
        end
      end
    end
  end
  if want_hdr then bits[#bits + 1] = "nvidia-true-hdr=yes" end
  if not need_sr and not want_hdr then return "" end
  return "d3d11vpp=" .. table.concat(bits, ":")
end

local function hdr_tag_filter(allow_hdr)
  if allow_hdr == false or not effective_hdr() or not hdr_legacy then return "" end
  return "format=x2bgr10:transfer=pq:primaries=bt.2020"
end

local function tail_ok(body, want_noise, tag_body)
  local list = current_vf_list()
  if type(list) ~= "table" or #list == 0 then return false end
  local start = nil
  for i, filter in ipairs(list) do
    if type(filter) == "table" then
      local blob = (tostring(filter.name or "") .. " " .. tostring(filter.label or "")):lower()
      if blob:find("vapour", 1, true) or blob:find("svp", 1, true) then
        start = i
        break
      end
    end
  end
  if not start then return false end
  local expect = {}
  if body ~= "" then expect[#expect + 1] = "phoenix-nv" end
  if tag_body ~= "" then expect[#expect + 1] = "phoenix-nv-hdr" end
  if want_noise then expect[#expect + 1] = "phoenix-denoise" end
  if #list ~= start + #expect then return false end
  for n, name in ipairs(expect) do
    local filter = list[start + n]
    local blob = (tostring(filter.label or "") .. " " .. tostring(filter.name or "")):lower()
    if not blob:find(name, 1, true) then return false end
  end
  local raw = current_vf_str()
  if not same_scale(extract_scale(body), current_nv_scale()) then return false end
  local want_sr = body:find("scaling-mode=nvidia", 1, true) ~= nil
  local has_sr = raw:find("scaling-mode=nvidia", 1, true) ~= nil
  if want_sr ~= has_sr then return false end
  local want_hdr = body:find("nvidia-true-hdr=yes", 1, true) ~= nil
  local has_hdr = raw:find("nvidia-true-hdr=yes", 1, true) ~= nil
  if want_hdr ~= has_hdr then return false end
  local want_x2 = body:find("format=x2bgr10", 1, true) ~= nil
  local has_x2 = raw:find("format=x2bgr10", 1, true) ~= nil
  if want_x2 ~= has_x2 then return false end
  return true
end

local function refresh_nvidia_direct()
  if applying or closing or minimized or scrubbing or switching then return end
  local want_hdr = effective_hdr()
  local body = nvidia_filter(true)
  local tag_body = hdr_tag_filter(true)
  local raw = current_vf_str()
  local has = has_label("@phoenix-nv")
  local has_tag = has_label("@phoenix-nv-hdr")
  if body == "" then
    local cmds = {}
    if has_tag then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv-hdr" } end
    if has then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv" } end
    if #cmds > 0 then run_vf_seq(cmds) end
    return
  end
  local scale_ok = same_scale(extract_scale(body), current_nv_scale())
  local want_sr = body:find("scaling-mode=nvidia", 1, true) ~= nil
  local has_sr = raw:find("scaling-mode=nvidia", 1, true) ~= nil
  local has_hdr = raw:find("nvidia-true-hdr=yes", 1, true) ~= nil
  local want_x2 = body:find("format=x2bgr10", 1, true) ~= nil
  local has_x2 = raw:find("format=x2bgr10", 1, true) ~= nil
  local want_tag = tag_body ~= ""
  if has and scale_ok and want_sr == has_sr and want_hdr == has_hdr and want_x2 == has_x2 and want_tag == has_tag then
    if want_hdr then schedule_hdr_verify() end
    return
  end
  local cmds = {}
  if has_tag then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv-hdr" } end
  if has then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv" } end
  if want_tag then cmds[#cmds + 1] = { "vf", "pre", "@phoenix-nv-hdr:" .. tag_body } end
  cmds[#cmds + 1] = { "vf", "pre", "@phoenix-nv:" .. body }
  run_vf_seq(cmds, function(ok)
    if ok and want_hdr then
      schedule_hdr_verify()
      return
    end
    if not ok and not has_label("@phoenix-nv") then
      if want_hdr and not closing and not switching then
        hdr_unsupported = true
        hdr_legacy = false
        set_if_diff("target-colorspace-hint", "no")
        mp.osd_message("NVIDIA HDR 不支援目前 MPV／顯卡，已退回標準模式", 3)
        local fallback_cmds = {}
        if has_label("@phoenix-nv-hdr") then fallback_cmds[#fallback_cmds + 1] = { "vf", "remove", "@phoenix-nv-hdr" } end
        local fallback_body = nvidia_filter(false)
        if fallback_body ~= "" then
          fallback_cmds[#fallback_cmds + 1] = { "vf", "pre", "@phoenix-nv:" .. fallback_body }
        end
        if #fallback_cmds > 0 then run_vf_seq(fallback_cmds) end
        return
      end
      run_vf_seq({ { "vf", "add", "@phoenix-nv:" .. body } })
    end
  end)
end

local function append_nvidia_after_svp()
  if applying or closing or minimized or scrubbing or switching then return false end
  if not svp_ready() then
    if file_loaded_at > 0 and (mp.get_time() - file_loaded_at) >= 2.0 then
      refresh_nvidia_direct()
      return true
    end
    return false
  end
  local vw = vid_w >= 64 and vid_w or (mp.get_property_number("width") or 0)
  if vw < 64 then return false end
  local want_hdr = effective_hdr()
  local body = (o.on == "yes" or want_hdr) and nvidia_filter(true) or ""
  local tag_body = hdr_tag_filter(true)
  local want_noise = noise ~= "" and body == "" and not want_hdr
  if body == "" and not want_noise then
    local cmds = {}
    if has_label("@phoenix-nv-hdr") then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv-hdr" } end
    if has_label("@phoenix-nv") then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv" } end
    if has_label("@phoenix-denoise") then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-denoise" } end
    if #cmds > 0 then run_vf_seq(cmds) end
    return true
  end
  if tail_ok(body, want_noise, tag_body) then
    if want_hdr then schedule_hdr_verify() end
    return true
  end
  local cmds = {}
  if has_label("@phoenix-nv-hdr") then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv-hdr" } end
  if has_label("@phoenix-nv") then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-nv" } end
  if has_label("@phoenix-denoise") then cmds[#cmds + 1] = { "vf", "remove", "@phoenix-denoise" } end
  if body ~= "" then cmds[#cmds + 1] = { "vf", "add", "@phoenix-nv:" .. body } end
  if tag_body ~= "" then cmds[#cmds + 1] = { "vf", "add", "@phoenix-nv-hdr:" .. tag_body } end
  if want_noise then cmds[#cmds + 1] = { "vf", "add", "@phoenix-denoise:" .. noise } end
  run_vf_seq(cmds, function(ok)
    if ok and want_hdr then
      schedule_hdr_verify()
      return
    end
    if not ok and want_hdr and not closing and not switching then
      hdr_unsupported = true
      hdr_legacy = false
      set_if_diff("target-colorspace-hint", "no")
      mp.osd_message("NVIDIA HDR 不支援目前 MPV／顯卡，已退回標準模式", 3)
      local fallback_cmds = {}
      if has_label("@phoenix-nv-hdr") then fallback_cmds[#fallback_cmds + 1] = { "vf", "remove", "@phoenix-nv-hdr" } end
      if has_label("@phoenix-nv") then fallback_cmds[#fallback_cmds + 1] = { "vf", "remove", "@phoenix-nv" } end
      local fallback_body = nvidia_filter(false)
      if fallback_body ~= "" then
        fallback_cmds[#fallback_cmds + 1] = { "vf", "add", "@phoenix-nv:" .. fallback_body }
      end
      if #fallback_cmds > 0 then run_vf_seq(fallback_cmds) end
    end
  end)
  return true
end

local function refresh_nvidia()
  if o.svp == "yes" then
    append_nvidia_after_svp()
    return
  end
  refresh_nvidia_direct()
end

local function apply()
  if applying or closing or minimized or scrubbing or switching then return end
  sync_colorspace()
  apply_shaders(function()
    if closing or minimized or scrubbing or switching then return end
    if o.svp == "yes" then
      local done = append_nvidia_after_svp()
      if not done and (o.on == "yes" or effective_hdr()) and file_loaded_at > 0 and (mp.get_time() - file_loaded_at) < 2.2 then
        schedule_apply(0.8)
      end
    else
      refresh_nvidia()
    end
  end)
end

schedule_apply = function(delay)
  if closing or minimized or scrubbing or switching then return end
  if apply_timer then apply_timer:kill() end
  apply_timer = mp.add_timeout(delay or 0.25, function()
    apply_timer = nil
    if applying or closing or minimized or scrubbing or switching then return end
    apply()
  end)
end

-- Split mpv's vf string respecting [...] brackets and "..." quotes so commas inside Windows paths never break clauses.
local function split_vf_clauses(raw)
  local out = {}
  local s = tostring(raw or "")
  local len = #s
  local start = 1
  local depth = 0
  local in_quote = false
  local i = 1
  while i <= len do
    local ch = s:sub(i, i)
    if ch == "\"" and depth == 0 then
      in_quote = not in_quote
    elseif not in_quote then
      if ch == "[" then
        depth = depth + 1
      elseif ch == "]" and depth > 0 then
        depth = depth - 1
      elseif ch == "," and depth == 0 then
        local part = s:sub(start, i - 1):match("^%s*(.-)%s*$")
        if part ~= "" then out[#out + 1] = part end
        start = i + 1
      end
    end
    i = i + 1
  end
  local tail = s:sub(start):match("^%s*(.-)%s*$")
  if tail ~= "" then out[#out + 1] = tail end
  return out
end

local function svp_clause(raw)
  for _, clause in ipairs(split_vf_clauses(raw)) do
    if clause:lower():find("vapoursynth", 1, true) then return clause end
  end
  return ""
end

local function svp_remove_cmd()
  local list = current_vf_list()
  for index = #list, 1, -1 do
    local filter = list[index]
    if type(filter) == "table" then
      local label = tostring(filter.label or "")
      local name = tostring(filter.name or "")
      local blob = (name .. " " .. label):lower()
      if blob:find("vapour", 1, true) then
        if label ~= "" then return { "vf", "remove", "@" .. label } end
        return { "vf", "remove", tostring(index - 1) }
      end
    end
  end
  local clause = svp_clause(current_vf_str())
  local label = clause:match("^@([^:]+):")
  if label then return { "vf", "remove", "@" .. label } end
  return nil
end

local function cancel_timers()
  if apply_timer then apply_timer:kill(); apply_timer = nil end
  if scrub_restore_timer then scrub_restore_timer:kill(); scrub_restore_timer = nil end
  if switch_guard_timer then switch_guard_timer:kill(); switch_guard_timer = nil end
  if hdr_check_timer then hdr_check_timer:kill(); hdr_check_timer = nil end
end

local function reset_scrub_state()
  if scrub_restore_timer then scrub_restore_timer:kill(); scrub_restore_timer = nil end
  scrubbing = false
  scrub_active_drag = false
  holds = 0
  saved_svp_clause = ""
  saved_vf = ""
end

local function remove_stale_switch_filters()
  local cmds = {}
  local list = current_vf_list()
  for i = #list, 1, -1 do
    local filter = list[i]
    if type(filter) == "table" then
      local label = tostring(filter.label or "")
      local name = tostring(filter.name or "")
      local low = (label .. " " .. name):lower()
      if label == "phoenix-nv" or label == "phoenix-nv-hdr" or label == "phoenix-denoise" then
        cmds[#cmds + 1] = { "vf", "remove", "@" .. label }
      elseif o.svp == "yes" and low:find("vapour", 1, true) then
        if label ~= "" then
          cmds[#cmds + 1] = { "vf", "remove", "@" .. label }
        else
          cmds[#cmds + 1] = { "vf", "remove", tostring(i - 1) }
        end
      end
    end
  end
  if #cmds > 0 then run_vf_seq(cmds) end
end

local function mark_switching()
  switching = true
  if switch_guard_timer then switch_guard_timer:kill() end
  switch_guard_timer = mp.add_timeout(3.0, function()
    switch_guard_timer = nil
    switching = false
    schedule_apply(0.25)
  end)
end

local function drop_svp_async(done)
  local raw = current_vf_str()
  local clause = svp_clause(raw)
  if clause ~= "" and saved_svp_clause == "" then
    saved_svp_clause = clause
    saved_vf = raw
  end
  local rem = svp_remove_cmd()
  if not rem then
    if done then done() end
    return
  end
  run_vf_seq({ rem }, done)
end

local function restore_svp_async()
  if scrub_restore_timer then scrub_restore_timer:kill(); scrub_restore_timer = nil end
  if scrub_active_drag or closing or switching or minimized then return end
  local clause = saved_svp_clause
  local fallback = saved_vf
  scrubbing = false
  saved_svp_clause = ""
  saved_vf = ""
  if clause == "" or svp_ready() then
    schedule_apply(0.20)
    return
  end
  -- Prepend cached VapourSynth filter asynchronously at front (before @phoenix-nv)
  -- so SVP resumes without waiting for SVP4 re-detection or rebuilding @phoenix-nv.
  run_vf_seq({ { "vf", "pre", clause } }, function(ok)
    if not ok and fallback ~= "" and not svp_ready() and not scrubbing and not closing and not switching then
      run_vf_seq({ { "set", "vf", fallback } }, function()
        schedule_apply(0.20)
      end)
      return
    end
    schedule_apply(0.20)
  end)
end

local function schedule_scrub_restore()
  if scrub_restore_timer then scrub_restore_timer:kill() end
  if scrub_active_drag or not scrubbing then return end
  scrub_restore_timer = mp.add_timeout(SCRUB_GRACE_SEC, function()
    scrub_restore_timer = nil
    restore_svp_async()
  end)
end

local function enter_scrub(is_drag, done)
  if o.svp ~= "yes" or closing or switching then
    if done then done() end
    return
  end
  if apply_timer then apply_timer:kill(); apply_timer = nil end
  if scrub_restore_timer then scrub_restore_timer:kill(); scrub_restore_timer = nil end
  if is_drag then scrub_active_drag = true end
  local need_drop = false
  if not scrubbing then
    scrubbing = true
    need_drop = true
  elseif svp_ready() then
    need_drop = true
  end
  if not scrub_active_drag then
    schedule_scrub_restore()
  end
  if need_drop then
    drop_svp_async(done)
  elseif done then
    done()
  end
end

local function end_drag_scrub()
  scrub_active_drag = false
  if scrubbing then
    schedule_scrub_restore()
  end
end

local function bind_seek(key, name, amount, exact)
  mp.add_forced_key_binding(key, name, function(event)
    local kind = event and event.event or "down"
    if kind == "up" then
      if holds > 0 then
        holds = holds - 1
        if holds == 0 then end_drag_scrub() end
      end
      return
    end
    if kind ~= "down" and kind ~= "repeat" then return end
    local now = mp.get_time()
    local prev_at = last_key_seek_at
    last_key_seek_at = now
    local mode = exact and "exact" or "keyframes"
    local function do_seek()
      later({ "seek", amount, "relative", mode })
    end
    if kind == "repeat" then
      if holds == 0 then
        holds = 1
        enter_scrub(true, do_seek)
        return
      end
    elseif exact then
      -- Exact seek under --hr-seek-framedrop=no would push the whole GOP through VapourSynth;
      -- bypass SVP briefly and restore after grace cooldown.
      enter_scrub(false, do_seek)
      return
    elseif scrubbing or (now - prev_at < RAPID_TAP_SEC) then
      -- Rapid repeated taps bypass SVP and keep resetting the 1.0s restore timer.
      enter_scrub(false, do_seek)
      return
    end
    -- Isolated single tap keeps SVP attached (no brief un-interpolated stutter).
    do_seek()
  end, { complex = true })
end

mp.register_script_message("phoenix-closing", function(state)
  closing = state == "yes"
  if closing then
    cancel_timers()
    reset_scrub_state()
  end
end)

mp.register_script_message("phoenix-prepare-switch", function()
  cancel_timers()
  reset_scrub_state()
  mark_switching()
end)

mp.register_script_message("phoenix-sr", function(on, hdr, hold, sdr)
  closing = false
  hdr_unsupported = false
  o.on = on == "yes" and "yes" or "no"
  o.hdr = hdr == "yes" and "yes" or "no"
  if sdr ~= nil then
    o.sdr = sdr == "yes" and "yes" or "no"
  else
    o.sdr = "no"
  end
  if hold ~= nil then
    o.hold = (hold == "yes" or o.hdr == "yes") and "yes" or "no"
  elseif o.hdr == "yes" then
    o.hold = "yes"
  end
  local parts = {}
  if o.on == "yes" then parts[#parts + 1] = "scaling-mode=nvidia" end
  if o.hdr == "yes" then parts[#parts + 1] = "nvidia-true-hdr=yes" end
  nvidia = #parts > 0 and ("d3d11vpp=" .. table.concat(parts, ":")) or ""
  schedule_apply(0.20)
end)

mp.register_script_message("phoenix-picture", function(raw)
  closing = false
  local data = utils.parse_json(raw or "") or {}
  if type(data.shaders) == "table" then
    shaders = data.shaders
    shaders_set = true
  end
  sharp = type(data.sharp) == "string" and data.sharp or ""
  noise = type(data.noise) == "string" and data.noise or ""
  nvidia = type(data.nvidia) == "string" and data.nvidia or ""
  schedule_apply(0.20)
end)

mp.observe_property("glsl-shaders", "native", function(_, value)
  glsl_seen = true
  glsl_list = type(value) == "table" and value or {}
end)

mp.observe_property("window-minimized", "bool", function(_, value)
  minimized = value == true
  if minimized then cancel_timers() end
end)

mp.observe_property("idle-active", "bool", function(_, value)
  idle_active = value == true
  if hdr_idle_timer then hdr_idle_timer:kill(); hdr_idle_timer = nil end
  if idle_active and o.hold == "yes" then
    -- Only re-assert Windows HDR when playback genuinely returns to idle (not mid-switch).
    hdr_idle_timer = mp.add_timeout(0.4, function()
      hdr_idle_timer = nil
      if idle_active and not switching then keep_hdr() end
    end)
  end
end)

mp.observe_property("vf", "string", function(_, value)
  vf_str_seen = true
  vf_str = tostring(value or "")
end)

mp.observe_property("vf", "native", function(_, value)
  vf_list_seen = true
  vf_list = type(value) == "table" and value or {}
  if applying or closing or minimized then return end
  if scrubbing then
    if svp_ready() then drop_svp_async() end
    return
  end
  if switching and svp_ready() then
    switching = false
    if switch_guard_timer then switch_guard_timer:kill(); switch_guard_timer = nil end
  end
  schedule_apply(0.25)
end)

mp.observe_property("osd-width", "number", function(_, value)
  osd_w = tonumber(value) or 0
  if applying or closing or minimized or scrubbing or switching then return end
  if osd_w < 120 then return end
  schedule_apply(0.35)
end)

mp.observe_property("width", "number", function(_, value)
  vid_w = tonumber(value) or 0
  if applying or closing or minimized or scrubbing or switching then return end
  if vid_w >= 64 then schedule_apply(0.25) end
end)

mp.observe_property("video-out-params/w", "number", function(_, value)
  out_w = tonumber(value) or 0
  if applying or closing or minimized or scrubbing or switching then return end
  if out_w < 64 then return end
  schedule_apply(0.35)
end)

mp.register_event("start-file", function()
  closing = false
  if hdr_idle_timer then hdr_idle_timer:kill(); hdr_idle_timer = nil end
  reset_scrub_state()
end)

mp.register_event("file-loaded", function()
  closing = false
  switching = false
  hdr_warned_file = false
  file_loaded_at = mp.get_time()
  if switch_guard_timer then switch_guard_timer:kill(); switch_guard_timer = nil end
  reset_scrub_state()
  -- Wait cleanly for SVP4 to inject VapourSynth rather than fighting it at t=0.
  schedule_apply(o.svp == "yes" and 0.45 or 0.15)
end)

mp.register_event("end-file", function(event)
  cancel_timers()
  reset_scrub_state()
  local reason = event and event.reason or ""
  if not closing and reason ~= "quit" then
    mark_switching()
    remove_stale_switch_filters()
  end
end)

mp.register_event("shutdown", function()
  cancel_timers()
  if hdr_idle_timer then hdr_idle_timer:kill(); hdr_idle_timer = nil end
  reset_scrub_state()
  keep_hdr()
end)

mp.register_script_message("phoenix-scrub", function(state)
  if o.svp ~= "yes" then return end
  if state == "drag-begin" or state == "begin" then
    enter_scrub(true)
  elseif state == "drag-end" or state == "end" then
    end_drag_scrub()
  elseif state == "pulse" then
    enter_scrub(false)
  end
end)

if o.svp == "yes" then
  bind_seek("RIGHT", "phoenix-hold-right", "5", false)
  bind_seek("LEFT", "phoenix-hold-left", "-5", false)
  bind_seek("UP", "phoenix-hold-up", "60", false)
  bind_seek("DOWN", "phoenix-hold-down", "-60", false)
  bind_seek("Shift+RIGHT", "phoenix-hold-shift-right", "1", true)
  bind_seek("Shift+LEFT", "phoenix-hold-shift-left", "-1", true)
  bind_seek("Shift+UP", "phoenix-hold-shift-up", "5", true)
  bind_seek("Shift+DOWN", "phoenix-hold-shift-down", "-5", true)
end

