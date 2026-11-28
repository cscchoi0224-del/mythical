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

local function apply_shaders()
  if #shaders == 0 then
    local current = mp.get_property("glsl-shaders") or ""
    if current ~= "" then mp.commandv("change-list", "glsl-shaders", "clr", "") end
    return
  end
  local current = mp.get_property("glsl-shaders") or ""
  if current ~= "" then return end
  mp.commandv("change-list", "glsl-shaders", "clr", "")
  for _, file in ipairs(shaders) do
    mp.commandv("change-list", "glsl-shaders", "append", file)
  end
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
  if o.svp == "yes" then
    append_nvidia_after_svp()
    return
  end
  mp.set_property("framedrop", "vo")
  if o.hdr == "yes" then
    mp.set_property("target-colorspace-hint", "yes")
    o.hold = "yes"
  else
    mp.set_property("target-colorspace-hint", "no")
  end
  pcall(function() mp.set_property("target-prim", "auto") end)
  pcall(function() mp.set_property("target-trc", "auto") end)
  pcall(function() mp.set_property("d3d11-output-format", "auto") end)
  apply_shaders()
  refresh_nvidia()
end

local function schedule()
  token = token + 1
  local mine = token
  local delays = o.svp == "yes" and { 0.5, 1.2, 2.4, 4.0, 6.5 } or { 0.4, 1.2, 2.4, 4.0 }
  for _, delay in ipairs(delays) do
    mp.add_timeout(delay, function()
      if mine ~= token then return end
      apply()
    end)
  end
end

mp.register_script_message("phoenix-sr", function(on, hdr)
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

mp.observe_property("vf", "string", function()
  if applying then return end
  apply()
end)

mp.observe_property("osd-width", "number", function()
  if applying then return end
  refresh_nvidia()
end)

mp.observe_property("video-out-params/w", "number", function()
  if applying then return end
  refresh_nvidia()
end)

mp.register_event("file-loaded", function()
  tries = 0
  if o.svp ~= "yes" then mp.set_property("framedrop", "vo") end
  apply()
  schedule()
end)

mp.register_event("end-file", function()
  keep_hdr()
end)

mp.register_event("shutdown", function()
  keep_hdr()
end)
