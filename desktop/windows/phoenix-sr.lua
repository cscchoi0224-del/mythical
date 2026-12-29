local mp = require("mp")
local options = require("mp.options")

local utils = require("mp.utils")

local o = { on = "no", hdr = "no", svp = "no", hold = "no" }
options.read_options(o, "phoenix-sr")

local token = 0
local applying = false
local tries = 0
local shaders = {}
local sharp = ""
local noise = ""
local nvidia = ""
local scrubbing = false
local holds = 0
local saved_vf = ""

local function script_dir()
  local src = debug.getinfo(1, "S").source or ""
  if src:sub(1, 1) == "@" then src = src:sub(2) end
  return src:match("^(.*)[/\\]") or ""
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

local function has_label(label)
  local raw = mp.get_property("vf") or ""
  return raw:find(label, 1, true) ~= nil
end

local function svp_ready()
  if o.svp ~= "yes" then return false end
  local raw = mp.get_property("vf") or ""
  return raw:lower():find("vapour", 1, true) ~= nil
end

local function remove_filter(label)
  if has_label(label) then mp.commandv("vf", "remove", label) end
end

local function same_shaders(current, list)
  if current == "" and #list == 0 then return true end
  local target = table.concat(list, ";")
  if current == target then return true end
  local norm_cur = current:gsub("\\", "/"):lower()
  local norm_tgt = target:gsub("\\", "/"):lower()
  return norm_cur == norm_tgt
end

local function apply_shaders()
  local current = mp.get_property("glsl-shaders") or ""
  if #shaders == 0 then
    if current ~= "" then mp.commandv("change-list", "glsl-shaders", "clr", "") end
    return
  end
  if same_shaders(current, shaders) then return end
  if current ~= "" then return end
  mp.commandv("change-list", "glsl-shaders", "clr", "")
  for _, file in ipairs(shaders) do
    mp.commandv("change-list", "glsl-shaders", "append", file)
  end
end

local function set_if_diff(prop, value)
  if mp.get_property(prop) == value then return end
  pcall(function() mp.set_property(prop, value) end)
end

local function add_filter(label, body)
  if body == "" or has_label(label) then return true end
  return mp.commandv("vf", "add", label .. body) ~= false
end

local function incoming_width()
  local outw = mp.get_property_number("video-out-params/w") or 0
  if outw < 64 then outw = mp.get_property_number("width") or 0 end
  local raw = mp.get_property("vf") or ""
  if raw:find("scale=2", 1, true) and outw >= 128 then outw = outw / 2 end
  return outw
end

local function nvidia_filter()
  if o.on ~= "yes" and o.hdr ~= "yes" then return "" end
  local bits = {}
  if o.on == "yes" then
    local vw = incoming_width()
    local ow = mp.get_property_number("osd-width") or 0
    if vw >= 64 and vw * 2 <= 4096 and ow >= vw * 1.25 then
      bits[#bits + 1] = "scale=2"
    end
    bits[#bits + 1] = "scaling-mode=nvidia"
  end
  if o.hdr == "yes" then bits[#bits + 1] = "nvidia-true-hdr=yes" end
  return "d3d11vpp=" .. table.concat(bits, ":")
end

local function tail_ok(body, want_noise)
  local list = mp.get_property_native("vf")
  if type(list) ~= "table" then return false end
  local start = nil
  for i, filter in ipairs(list) do
    local blob = ((filter.name or "") .. " " .. (filter.label or "")):lower()
    if blob:find("vapour", 1, true) or blob:find("svp", 1, true) then
      start = i
      break
    end
  end
  if not start then return false end
  local expect = {}
  if body ~= "" then expect[#expect + 1] = "phoenix-nv" end
  if want_noise then expect[#expect + 1] = "phoenix-denoise" end
  if #list ~= start + #expect then return false end
  for n, name in ipairs(expect) do
    local filter = list[start + n]
    local blob = ((filter.label or "") .. " " .. (filter.name or "")):lower()
    if not blob:find(name, 1, true) then return false end
  end
  local raw = mp.get_property("vf") or ""
  if body:find("scale=2", 1, true) and not raw:find("scale=2", 1, true) then return false end
  if o.hdr == "yes" and not raw:find("nvidia-true-hdr=yes", 1, true) then return false end
  return true
end

local function append_nvidia_after_svp()
  if not svp_ready() then return false end
  local vw = mp.get_property_number("width") or 0
  if vw < 64 then return false end
  local body = (o.on == "yes" or o.hdr == "yes") and nvidia_filter() or ""
  local want_noise = noise ~= "" and body == ""
  if body == "" and not want_noise then return true end
  if tail_ok(body, want_noise) then return true end
  applying = true
  remove_filter("@phoenix-nv")
  remove_filter("@phoenix-denoise")
  if body ~= "" then mp.commandv("vf", "add", "@phoenix-nv:" .. body) end
  if want_noise then mp.commandv("vf", "add", "@phoenix-denoise:" .. noise) end
  applying = false
  return true
end

local function refresh_nvidia()
  if o.svp == "yes" then
    append_nvidia_after_svp()
    return
  end
  local body = nvidia_filter()
  local raw = mp.get_property("vf") or ""
  local has = raw:find("@phoenix-nv", 1, true) ~= nil
  if body == "" then
    if has then
      applying = true
      remove_filter("@phoenix-nv")
      applying = false
    end
    return
  end
  local want_scale = body:find("scale=2", 1, true) ~= nil
  local has_scale = raw:find("scale=2", 1, true) ~= nil
  if has and want_scale == has_scale and (o.hdr ~= "yes" or raw:find("nvidia-true-hdr=yes", 1, true)) then return end
  applying = true
  remove_filter("@phoenix-nv")
  local ok = mp.commandv("vf", "pre", "@phoenix-nv:" .. body)
  if not ok then mp.commandv("vf", "add", "@phoenix-nv:" .. body) end
  applying = false
end

local function apply()
  if scrubbing then return end
  if o.svp == "yes" then
    append_nvidia_after_svp()
    return
  end
  if o.hdr == "yes" then
    set_if_diff("target-colorspace-hint", "yes")
    o.hold = "yes"
  else
    set_if_diff("target-colorspace-hint", "no")
  end
  set_if_diff("target-prim", "auto")
  set_if_diff("target-trc", "auto")
  set_if_diff("d3d11-output-format", "auto")
  apply_shaders()
  refresh_nvidia()
end

local function schedule()
  token = token + 1
  local mine = token
  mp.add_timeout(1.0, function()
    if mine ~= token then return end
    apply()
  end)
end

local function svp_clause(raw)
  for clause in tostring(raw or ""):gmatch("[^,]+") do
    clause = clause:match("^%s*(.-)%s*$")
    if clause:lower():find("vapoursynth", 1, true) then return clause end
  end
  return ""
end

local function drop_svp()
  local raw = mp.get_property("vf") or ""
  local clause = svp_clause(raw)
  if clause == "" then return end
  if saved_vf == "" then saved_vf = raw end
  applying = true
  local label = clause:match("^@([^:]+):")
  if label then
    mp.commandv("vf", "remove", "@" .. label)
  else
    local list = mp.get_property_native("vf") or {}
    for index = #list, 1, -1 do
      local filter = list[index]
      local blob = ((filter.name or "") .. " " .. (filter.label or "")):lower()
      if blob:find("vapour", 1, true) then
        mp.commandv("vf", "remove", tostring(index - 1))
        break
      end
    end
  end
  applying = false
end

local function hold_down()
  holds = holds + 1
  if holds ~= 1 then return end
  scrubbing = true
  drop_svp()
end

local function hold_up()
  if holds > 0 then holds = holds - 1 end
  if holds > 0 or not scrubbing then return end
  scrubbing = false
  local restore = saved_vf
  saved_vf = ""
  if restore == "" then return end
  applying = true
  mp.set_property("vf", restore)
  applying = false
end

local closing = false
local minimized = false
local resize_timer = nil
local vf_timer = nil

local function bind_seek(key, name, amount, exact)
  mp.add_forced_key_binding(key, name, function(event)
    local kind = event and event.event or "down"
    if kind == "up" then
      hold_up()
      return
    end
    if kind ~= "down" and kind ~= "repeat" then return end
    -- Only drop/restore SVP when continuously holding a seek key; single taps seek asynchronously without rebuilding VapourSynth.
    if kind == "repeat" and not scrubbing then hold_down() end
    local mode = exact and "exact" or "keyframes"
    if mp.command_native_async then
      mp.command_native_async({ "seek", amount, "relative", mode }, function() end)
    else
      mp.commandv("seek", amount, "relative", mode)
    end
  end, { complex = true })
end

local function cancel_timers()
  if resize_timer then resize_timer:kill(); resize_timer = nil end
  if vf_timer then vf_timer:kill(); vf_timer = nil end
end

local function schedule_resize_refresh()
  if closing or minimized or scrubbing then return end
  if resize_timer then resize_timer:kill() end
  resize_timer = mp.add_timeout(0.4, function()
    resize_timer = nil
    if applying or closing or minimized or scrubbing then return end
    local ow = mp.get_property_number("osd-width") or 0
    if ow < 120 then return end
    refresh_nvidia()
  end)
end

mp.register_script_message("phoenix-closing", function(state)
  closing = state == "yes"
  if closing then cancel_timers() end
end)

mp.register_script_message("phoenix-sr", function(on, hdr)
  closing = false
  o.on = on == "yes" and "yes" or "no"
  o.hdr = hdr == "yes" and "yes" or "no"
  if o.hdr == "yes" then o.hold = "yes" end
  if o.on ~= "yes" and o.hdr ~= "yes" then nvidia = "" end
  if o.on == "yes" and not nvidia:find("scaling%-mode=nvidia", 1, false) then
    local parts = { "d3d11vpp=scaling-mode=nvidia" }
    if o.hdr == "yes" then parts[1] = parts[1] .. ":nvidia-true-hdr=yes" end
    nvidia = parts[1]
  elseif o.hdr == "yes" and nvidia == "" then
    nvidia = "d3d11vpp=nvidia-true-hdr=yes"
  end
  apply()
  if o.on == "yes" or o.hdr == "yes" or o.svp == "yes" then schedule() end
end)

mp.register_script_message("phoenix-picture", function(raw)
  closing = false
  local data = utils.parse_json(raw or "") or {}
  shaders = type(data.shaders) == "table" and data.shaders or {}
  sharp = type(data.sharp) == "string" and data.sharp or ""
  noise = type(data.noise) == "string" and data.noise or ""
  nvidia = type(data.nvidia) == "string" and data.nvidia or ""
  if nvidia:find("nvidia%-true%-hdr", 1, false) then o.hdr = "yes" end
  if nvidia:find("scaling%-mode=nvidia", 1, false) then o.on = "yes" end
  tries = 0
  apply()
  schedule()
end)

mp.observe_property("window-minimized", "bool", function(_, value)
  minimized = value == true
  if minimized then cancel_timers() end
end)

mp.observe_property("vf", "string", function()
  if applying or closing or minimized then return end
  if scrubbing then
    drop_svp()
    return
  end
  if vf_timer then vf_timer:kill() end
  vf_timer = mp.add_timeout(0.15, function()
    vf_timer = nil
    if applying or closing or minimized or scrubbing then return end
    apply()
  end)
end)

mp.observe_property("osd-width", "number", function(_, value)
  if applying or closing or minimized then return end
  if not value or value < 120 then return end
  schedule_resize_refresh()
end)

mp.observe_property("video-out-params/w", "number", function(_, value)
  if applying or closing or minimized then return end
  if not value or value < 64 then return end
  schedule_resize_refresh()
end)

mp.register_event("start-file", function()
  closing = false
end)

mp.register_event("file-loaded", function()
  closing = false
  tries = 0
  holds = 0
  scrubbing = false
  saved_vf = ""
  apply()
  schedule()
end)

mp.register_event("end-file", function()
  cancel_timers()
  keep_hdr()
end)

mp.register_event("shutdown", function()
  cancel_timers()
  keep_hdr()
end)

mp.register_script_message("phoenix-scrub", function(state)
  if o.svp ~= "yes" then return end
  if state == "begin" then
    hold_down()
  elseif state == "end" then
    hold_up()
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
