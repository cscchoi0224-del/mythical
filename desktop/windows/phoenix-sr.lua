local mp = require("mp")
local options = require("mp.options")

local o = { on = "no", hdr = "no", svp = "no", hold = "no" }
options.read_options(o, "phoenix-sr")

local token = 0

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

local function has_filter()
  local vf = mp.get_property_native("vf")
  if type(vf) ~= "table" then return false end
  for _, filter in ipairs(vf) do
    if filter.label == "phoenix-nv" then return true end
  end
  return false
end

local function apply()
  if o.hdr == "yes" then
    mp.set_property("target-colorspace-hint", "no")
    mp.set_property("inverse-tone-mapping", "no")
    pcall(function() mp.set_property("target-prim", "bt.2020") end)
    pcall(function() mp.set_property("target-trc", "pq") end)
  end
  local parts = {}
  if o.on == "yes" then
    parts[#parts + 1] = "scale=2"
    parts[#parts + 1] = "scaling-mode=nvidia"
  end
  if o.hdr == "yes" then parts[#parts + 1] = "nvidia-true-hdr=yes" end
  if has_filter() then mp.commandv("vf", "remove", "@phoenix-nv") end
  if #parts == 0 then return end
  local filter = "@phoenix-nv:d3d11vpp=" .. table.concat(parts, ":")
  if mp.commandv("vf", "add", filter) == false and o.hdr == "yes" then
    mp.commandv("vf", "add", "@phoenix-nv:d3d11vpp=nvidia-true-hdr=yes")
  end
end

local function schedule()
  token = token + 1
  local mine = token
  for _, delay in ipairs({ 0.6, 1.8, 3.5 }) do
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
  apply()
  if o.on == "yes" or o.hdr == "yes" then schedule() end
end)

mp.register_event("file-loaded", function()
  if o.hdr == "yes" or o.on == "yes" then schedule() end
end)

mp.register_event("end-file", function()
  keep_hdr()
end)

mp.register_event("shutdown", function()
  keep_hdr()
end)
