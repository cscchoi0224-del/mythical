local mp = require("mp")
local options = require("mp.options")
local utils = require("mp.utils")

local o = { file = "", ack = "", ready = "" }
options.read_options(o, "phoenix-cmd")

local function write(path, text)
  if not path or path == "" then return end
  local handle = io.open(path, "wb")
  if not handle then return end
  handle:write(text or "")
  handle:close()
end

write(o.ready, "ok")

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
  for _, command in ipairs(data.list) do
    if type(command) == "table" then mp.commandv(unpack(command)) end
  end
  if data.id then write(o.ack, tostring(data.id)) end
end

mp.add_periodic_timer(0.015, pump)
