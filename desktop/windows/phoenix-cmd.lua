local mp = require("mp")
local options = require("mp.options")
local utils = require("mp.utils")
local unpack = table.unpack or unpack

local o = { file = "", ack = "", ready = "", state = "" }
options.read_options(o, "phoenix-cmd")

local vf_cache = {}
mp.observe_property("vf", "native", function(_, value)
  vf_cache = type(value) == "table" and value or {}
end)

local function write(path, text)
  if not path or path == "" then return end
  local handle = io.open(path, "wb")
  if not handle then return end
  handle:write(text or "")
  handle:close()
end

local function write_state()
  if not o.state or o.state == "" then return end
  local idle = mp.get_property_bool("idle-active", true)
  local payload = {
    active = not idle,
    time = mp.get_property_number("time-pos", 0) or 0,
    duration = mp.get_property_number("duration", 0) or 0,
    paused = mp.get_property_bool("pause", false) or false,
    volume = mp.get_property_number("volume", 100) or 100,
    title = mp.get_property("media-title", "") or "",
    subVisible = mp.get_property_bool("sub-visibility", true) ~= false,
  }
  local ok, encoded = pcall(utils.format_json, payload)
  if ok and encoded then write(o.state, encoded) end
end

write(o.ready, "ok")
write_state()

local queue = {}
local running = false

local function run_cmd(cmd, done)
  if mp.command_native_async then
    mp.command_native_async(cmd, function()
      if done then done() end
    end)
    return
  end
  pcall(function() mp.commandv(unpack(cmd)) end)
  if done then done() end
end

local function stale_vf_removals()
  local out = {}
  if type(vf_cache) ~= "table" or #vf_cache == 0 then return out end
  for i = #vf_cache, 1, -1 do
    local filter = vf_cache[i]
    if type(filter) == "table" then
      local label = tostring(filter.label or "")
      local name = tostring(filter.name or "")
      local low = (label .. " " .. name):lower()
      if label == "phoenix-nv" or label == "phoenix-denoise" then
        out[#out + 1] = { "vf", "remove", "@" .. label }
      elseif low:find("vapour", 1, true) then
        if label ~= "" then
          out[#out + 1] = { "vf", "remove", "@" .. label }
        else
          out[#out + 1] = { "vf", "remove", tostring(i - 1) }
        end
      end
    end
  end
  return out
end

local function normalize_cmd(command)
  if type(command) ~= "table" or #command == 0 then return nil end
  local out = {}
  local head = tostring(command[1] or "")
  if head == "" then return nil end
  if head == "set_property" then head = "set" end
  out[1] = head
  for i = 2, #command do
    out[i] = tostring(command[i])
  end
  return out
end

local function run_next()
  if running then return end
  local item = table.remove(queue, 1)
  if not item then return end
  running = true
  if item.__prepare_switch then
    local steps = { { "script-message", "phoenix-prepare-switch" } }
    for _, rem in ipairs(stale_vf_removals()) do
      steps[#steps + 1] = rem
    end
    local idx = 0
    local function step()
      idx = idx + 1
      local cmd = steps[idx]
      if not cmd then
        running = false
        run_next()
        return
      end
      run_cmd(cmd, step)
    end
    step()
    return
  end
  run_cmd(item, function()
    write_state()
    running = false
    run_next()
  end)
end

local function pump()
  if o.file == "" then return end
  local handle = io.open(o.file, "rb")
  if not handle then return end
  local text = handle:read("*a")
  handle:close()
  os.remove(o.file)
  if not text or text == "" then return end
  local data = utils.parse_json(text)
  if not data or type(data.list) ~= "table" then return end
  -- Acknowledge immediately after reading so Node never times out and restarts resident MPV
  -- while SVP4's VapourSynth filter is draining or opening a slow network stream.
  if data.id then write(o.ack, tostring(data.id)) end
  for _, command in ipairs(data.list) do
    local norm = normalize_cmd(command)
    if norm then
      if (norm[1] == "loadlist" or norm[1] == "loadfile") and (norm[3] == nil or norm[3] == "replace") then
        queue[#queue + 1] = { __prepare_switch = true }
      end
      queue[#queue + 1] = norm
    end
  end
  run_next()
end

mp.add_periodic_timer(0.02, pump)
mp.add_periodic_timer(0.4, write_state)

