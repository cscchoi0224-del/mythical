local mp = require("mp")
local options = require("mp.options")
local unpack = table.unpack or unpack

local o = { theme = "dark", fullscreen = "", svp = "no" }
options.read_options(o, "phoenix-osc")

local zones = {}
local bar = { x = 0, w = 1 }
local visible = false
local dragging = false
local wheel_preview = nil
local drag_preview = nil
local drag_clear_timer = nil
local ui = { panel = nil, list = nil, close = nil, full = nil, subs = nil, subs_panel = nil }
local subs_open = false
local closing = false
local user_window_acted = false
local open_fs = nil
if o.fullscreen == "yes" then open_fs = true
elseif o.fullscreen == "no" then open_fs = false
end

local vf_cache = {}
local select_playlist_index = nil
local jump_playlist = nil

-- Local reactive cache of MPV properties populated via observe_property so mouse moves,
-- rendering, and button clicks never block on MPV's core lock while SVP4 is active.
local st = {
  w = 0,
  h = 0,
  duration = 0,
  time_pos = 0,
  paused = false,
  fullscreen = open_fs == true,
  minimized = false,
  playlist_pos = 0,
  media_title = "影片",
  volume = 100,
  mute = false,
  idle = true,
  mouse_x = nil,
  mouse_y = nil,
}

local function later(cmd, done)
  if mp.command_native_async then
    mp.command_native_async(cmd, done or function() end)
    return
  end
  mp.commandv(unpack(cmd))
  if done then done() end
end

local function run_seq(cmds, done)
  local idx = 0
  local function step()
    idx = idx + 1
    local cmd = cmds[idx]
    if not cmd then
      if done then done() end
      return
    end
    later(cmd, step)
  end
  step()
end

local function svp_mode()
  if o.svp == "yes" then return true end
  for _, filter in ipairs(vf_cache) do
    if type(filter) == "table" then
      local blob = (tostring(filter.name or "") .. " " .. tostring(filter.label or "")):lower()
      if blob:find("vapour", 1, true) then return true end
    end
  end
  return false
end

local function scrub_msg(state)
  if not svp_mode() then return end
  later({ "script-message", "phoenix-scrub", state })
end

-- Non-blocking coalesced OSD overlay (at most 1 async osd-overlay IPC in flight;
-- skips identical frames so hover/tick never clogs MPV's core thread under SVP4).
local function make_overlay(id)
  local fallback = not mp.command_native_async and mp.create_osd_overlay("ass-events") or nil
  local ov = {
    busy = false,
    dirty = false,
    want = nil,
    sent_sig = nil,
  }
  local function flush()
    if ov.busy or not ov.dirty or not ov.want then return end
    local req = ov.want
    local sig = req.format .. "|" .. tostring(req.res_x or 0) .. "x" .. tostring(req.res_y or 0) .. "|" .. (req.data or "")
    ov.dirty = false
    if sig == ov.sent_sig then return end
    ov.sent_sig = sig
    if fallback then
      if req.format == "none" then
        fallback:remove()
      else
        fallback.res_x = req.res_x
        fallback.res_y = req.res_y
        fallback.data = req.data
        fallback:update()
      end
      return
    end
    ov.busy = true
    mp.command_native_async({
      name = "osd-overlay",
      id = id,
      format = req.format,
      res_x = req.res_x or 0,
      res_y = req.res_y or 0,
      data = req.data or "",
    }, function()
      ov.busy = false
      if ov.dirty then flush() end
    end)
  end
  function ov:update(w, h, data)
    self.want = { format = "ass-events", res_x = w, res_y = h, data = data or "" }
    self.dirty = true
    flush()
  end
  function ov:remove()
    self.want = { format = "none", res_x = 0, res_y = 0, data = "" }
    self.dirty = true
    flush()
  end
  return ov
end

local osd = make_overlay(61)
local ai_cap = make_overlay(62)

local render

mp.register_script_message("phoenix-theme", function(theme)
  o.theme = theme == "light" and "light" or "dark"
  if visible and render then render() end
end)

local last_toggle = 0
local function toggle_pause()
  local now = mp.get_time()
  if now - last_toggle < 0.14 then return end
  last_toggle = now
  st.paused = not st.paused
  later({ "cycle", "pause" })
end

local function toggle_fullscreen()
  user_window_acted = true
  st.fullscreen = not st.fullscreen
  later({ "cycle", "fullscreen" })
end

local clear_ai_caption = nil
local function close_player()
  if closing then return end
  closing = true
  user_window_acted = true
  subs_open = false
  visible = false
  dragging = false
  drag_preview = nil
  osd:remove()
  if clear_ai_caption then clear_ai_caption() end
  -- Tell phoenix-sr.lua to ignore resize/vf mutations during teardown, hide window immediately,
  -- and stop playback in parallel without waiting for fullscreen exit or live vf clr.
  later({ "script-message", "phoenix-closing", "yes" })
  later({ "set", "ontop", "no" })
  later({ "set", "window-minimized", "yes" })
  later({ "set", "fullscreen", "no" })
  later({ "stop" }, function()
    later({ "vf", "clr", "" })
    closing = false
  end)
  mp.add_timeout(0.6, function() closing = false end)
end

local function present(force)
  if closing or user_window_acted then return end
  if force or st.minimized then later({ "set", "window-minimized", "no" }) end
  if force then later({ "set", "ontop", "yes" }) end
  if open_fs ~= nil and (force or st.fullscreen ~= open_fs) then
    later({ "set", "fullscreen", open_fs and "yes" or "no" })
  end
end

mp.register_script_message("phoenix-open", function(fs)
  closing = false
  user_window_acted = false
  open_fs = fs == "yes"
  st.fullscreen = open_fs
  later({ "script-message", "phoenix-closing", "no" })
  present(true)
end)

local function colors()
  if o.theme == "light" then
    return { panel = "EAF1F4", text = "1A1612", dim = "6E675C", brass = "8A5A28", track = "D5CFC4", ink = "1A1612" }
  end
  return { panel = "110E0B", text = "F3EEE6", dim = "A3988C", brass = "4A7CA8", glass = "183A5C", track = "3A342C", ink = "110E0B" }
end

local function esc(text)
  return tostring(text or ""):gsub("\\", ""):gsub("{", "｛"):gsub("}", "｝"):gsub("\n", " ")
end

local function fmt(seconds)
  if not seconds or seconds < 0 then return "00:00:00" end
  local whole = math.floor(seconds + 0.5)
  return string.format("%02d:%02d:%02d", math.floor(whole / 3600), math.floor(whole / 60) % 60, whole % 60)
end

local function clip(text, max)
  text = esc(text)
  local count, index, last = 0, 1, 0
  while index <= #text do
    local byte = text:byte(index)
    local size = byte >= 240 and 4 or byte >= 224 and 3 or byte >= 192 and 2 or 1
    count = count + 1
    if count > max then return text:sub(1, last) .. "…" end
    last = index + size - 1
    index = index + size
  end
  return text
end

local function arc(cx, cy, r, a0, a1, n, first)
  local out = {}
  for i = 0, n do
    local a = a0 + (a1 - a0) * (i / n)
    local cmd = (first and i == 0) and "m" or "l"
    out[#out + 1] = string.format("%s %.1f %.1f", cmd, cx + math.cos(a) * r, cy + math.sin(a) * r)
  end
  return table.concat(out, " ")
end

local function round_rect(w, h, r)
  r = math.min(r, w / 2, h / 2)
  return table.concat({
    arc(r, r, r, math.pi, math.pi * 1.5, 6, true),
    arc(w - r, r, r, math.pi * 1.5, math.pi * 2, 6, false),
    arc(w - r, h - r, r, 0, math.pi * 0.5, 6, false),
    arc(r, h - r, r, math.pi * 0.5, math.pi, 6, false),
  }, " ")
end

local circle_cache = {}
local function circle_box(size)
  local hit = circle_cache[size]
  if hit then return hit end
  local r = size / 2
  hit = arc(r, r, r - 0.6, 0, math.pi * 2, 24, true)
  circle_cache[size] = hit
  return hit
end

local function capsule(x0, y0, x1, y1, r)
  local dx, dy = x1 - x0, y1 - y0
  local len = math.sqrt(dx * dx + dy * dy)
  if len < 0.01 then return "" end
  dx, dy = dx / len, dy / len
  local px, py = -dy * r, dx * r
  local a = math.atan2(py, px)
  return table.concat({
    arc(x1, y1, r, a, a - math.pi, 8, true),
    arc(x0, y0, r, a - math.pi, a - math.pi * 2, 8, false),
  }, " ")
end

local playlist_cache = {}
local function playlist_now()
  return playlist_cache
end

local volbar = { x = 0, w = 1 }
local vol_timer = nil
local vol_pending = nil
local function dispatch_volume(level, unmute)
  later({ "set", "volume", tostring(level) })
  if unmute then later({ "set", "mute", "no" }) end
end

local function set_volume_at(x, immediate)
  if volbar.w <= 0 then return end
  local ratio = math.min(1, math.max(0, (x - volbar.x) / volbar.w))
  local level = math.floor(ratio * 130 + 0.5)
  local unmute = level > 0 and st.mute
  st.volume = level
  if unmute then st.mute = false end
  if immediate then
    if vol_timer then vol_timer:kill(); vol_timer = nil end
    vol_pending = nil
    dispatch_volume(level, unmute)
    return
  end
  vol_pending = { level = level, unmute = unmute }
  if vol_timer then return end
  vol_timer = mp.add_timeout(0.05, function()
    vol_timer = nil
    local job = vol_pending
    vol_pending = nil
    if job then dispatch_volume(job.level, job.unmute) end
  end)
end

local function pointer()
  if st.mouse_x ~= nil and st.mouse_y ~= nil then
    return st.mouse_x, st.mouse_y
  end
  local x, y = mp.get_mouse_pos()
  if x and y then
    st.mouse_x, st.mouse_y = x, y
  end
  return x, y
end

local function osd_size()
  if st.w >= 80 and st.h >= 80 then return st.w, st.h end
  local w, h = mp.get_osd_size()
  if w and w >= 80 and h and h >= 80 then
    st.w, st.h = w, h
  end
  return w, h
end

local function draw(path, x, y, color, alpha)
  return string.format("{\\an7\\pos(%.1f,%.1f)\\bord0\\shad0\\fnSans\\fs20\\1c&H%s&\\1a&H%s&\\p1}%s{\\p0}", x, y, color, alpha or "00", path)
end

local function label(text, x, y, size, color, align)
  return string.format("{\\an%d\\pos(%.1f,%.1f)\\bord0\\shad0\\fnMicrosoft YaHei\\fs%d\\1c&H%s&\\1a&H00&}%s", align or 7, x, y, size, color, text)
end

local function title_of(item, index)
  local title = item.title
  if title and title ~= "" then return title end
  local name = item.filename or ""
  name = name:gsub("\\", "/"):match("([^/]+)$") or name
  name = name:gsub("%%(%x%x)", function(hex)
    local byte = tonumber(hex, 16)
    return byte and string.char(byte) or ""
  end)
  if name == "" then return "影片 " .. tostring(index + 1) end
  return name
end

local function hit(x, y)
  if not x or not y then return nil end
  local fallback = nil
  for i = #zones, 1, -1 do
    local zone = zones[i]
    if x >= zone.x and x <= zone.x + zone.w and y >= zone.y and y <= zone.y + zone.h then
      if zone.fn then return zone end
      if not fallback then fallback = zone end
    end
  end
  return fallback
end

local ai_mode = "off"
local ai_target = "zh-TW"
local ai_status = "已關閉"
local ai_langs = {
  { "zh-TW", "繁體中文" },
  { "zh-CN", "簡體中文" },
  { "en-US", "English" },
  { "ja-JP", "日本語" },
  { "ko-KR", "韓文" },
}

local function ai_target_name()
  for _, item in ipairs(ai_langs) do
    if item[1] == ai_target then return item[2] end
  end
  return "繁體中文"
end

local function temp_file(name)
  local temp = os.getenv("TEMP") or os.getenv("TMP") or "."
  return temp .. "\\" .. name
end

local function want_path()
  return temp_file("phoenix-ai-want.txt")
end

local function status_path()
  return temp_file("phoenix-ai-status.txt")
end

local reset_ai_cues = nil
local pull_caption = nil
local function choose_ai(mode, target)
  ai_mode = mode
  if target and target ~= "" then ai_target = target end
  if mode == "off" then ai_status = "已關閉"
  elseif mode == "detect" then ai_status = "正在套用自動偵測"
  else ai_status = "正在套用自動翻譯"
  end
  if reset_ai_cues then reset_ai_cues() end
  local file = io.open(want_path(), "w")
  if not file then
    ai_status = "沒有寫入字幕設定"
    if visible and render then render() end
    return
  end
  file:write(ai_mode .. "|" .. ai_target)
  file:close()
  if visible and render then render() end
end

local function pull_status()
  local file = io.open(status_path(), "rb")
  if not file then return end
  local text = file:read("*a") or ""
  file:close()
  local mode, status = text:match("^([^\t]+)\t([^\r\n]+)")
  if not status or status == "" then return end
  local prev_mode = ai_mode
  if mode == "off" or mode == "detect" or mode == "translate" then ai_mode = mode end
  local changed = status ~= ai_status or ai_mode ~= prev_mode
  if not changed then return end
  ai_status = status
  if ai_mode ~= "off" and prev_mode == "off" and pull_caption then pull_caption() end
  if visible and render then render() end
end

local ai_caption = ""
local ai_caption_drawn = nil
local ai_caption_vis = nil
local ai_caption_w = nil
local ai_caption_h = nil
local ai_cues = {}
local ai_cues_raw = nil
local ai_state_seq = 0
local last_state_write = 0

local function write_ai_state(force_idle, immediate)
  local now = mp.get_time()
  if not immediate and not force_idle and ai_mode == "off" and (now - last_state_write) < 1.0 then
    return
  end
  last_state_write = now
  local idle = force_idle or st.idle
  local paused = force_idle or st.paused
  local pos = force_idle and 0 or (st.time_pos or 0)
  if pos < 0 then pos = 0 end
  local pos_ms = math.floor(pos * 1000 + 0.5)
  ai_state_seq = ai_state_seq + 1
  local file = io.open(temp_file("phoenix-ai-state.txt"), "wb")
  if not file then return end
  file:write(string.format("%d\t%d\t%d\t%d\n", ai_state_seq, idle and 1 or 0, paused and 1 or 0, pos_ms))
  file:close()
end

local function ass_escape(text)
  local s = tostring(text or "")
  s = s:gsub("\r\n", "\n"):gsub("\r", "\n")
  s = s:gsub("\\", "\\\226\129\160")
  s = s:gsub("{", "\\{"):gsub("}", "\\}")
  s = s:gsub("\n", "\\N")
  return s
end

local function wrap_caption(text, max_units)
  local out = {}
  local normalized = tostring(text or ""):gsub("\r\n", "\n"):gsub("\r", "\n")
  for raw in (normalized .. "\n"):gmatch("(.-)\n") do
    local line = raw:gsub("^%s+", ""):gsub("%s+$", "")
    if line ~= "" then
      local cur = ""
      local units = 0
      local i = 1
      local len = #line
      while i <= len do
        local b = line:byte(i)
        local clen = 1
        local w = 1
        if b >= 240 then
          clen = 4
          w = 2
        elseif b >= 224 then
          clen = 3
          w = 2
        elseif b >= 192 then
          clen = 2
          w = 2
        end
        local ch = line:sub(i, i + clen - 1)
        if units + w > max_units and cur ~= "" then
          local head, tail = cur:match("^(.*)%s+([^%s]+)$")
          if head and #head > 0 and w == 1 and ch ~= " " then
            table.insert(out, head)
            cur = tail .. ch
            units = #tail + w
          else
            table.insert(out, (cur:gsub("%s+$", "")))
            cur = (ch == " ") and "" or ch
            units = (ch == " ") and 0 or w
          end
        else
          cur = cur .. ch
          units = units + w
        end
        i = i + clen
      end
      if cur ~= "" then table.insert(out, (cur:gsub("%s+$", ""))) end
    end
  end
  return table.concat(out, "\n")
end

local function render_caption(force)
  if not ai_caption or ai_caption == "" then
    if ai_caption_drawn ~= "" then
      ai_caption_drawn = ""
      ai_caption_vis = visible
      ai_caption_w = nil
      ai_caption_h = nil
      ai_cap:remove()
    end
    return
  end
  local w, h = osd_size()
  if not w or w < 80 or not h or h < 80 then
    w, h = 1280, 720
  end
  if not force and ai_caption == ai_caption_drawn and visible == ai_caption_vis and w == ai_caption_w and h == ai_caption_h then
    return
  end
  local fs = math.max(24, math.min(120, math.floor(h * 0.048 + 0.5)))
  local bord = math.max(1.8, math.min(6.0, fs * 0.068))
  local max_units = math.max(18, math.floor((w * 0.84) / (fs * 0.54)))
  local wrapped = wrap_caption(ai_caption, max_units)
  local cx = math.floor(w / 2 + 0.5)
  local bottom_pad = visible and 136 or math.max(28, math.floor(h * 0.048))
  local y = math.max(fs + 16, h - bottom_pad)
  local data = string.format(
    "{\\an2\\pos(%d,%d)\\fnMicrosoft YaHei\\fs%d\\bord%.1f\\shad1.5\\1c&HFFFFFF&\\1a&H00&\\3c&H000000&\\3a&H00&\\4c&H000000&\\4a&H80&}%s",
    cx,
    y,
    fs,
    bord,
    ass_escape(wrapped)
  )
  ai_caption_drawn = ai_caption
  ai_caption_vis = visible
  ai_caption_w = w
  ai_caption_h = h
  ai_cap:update(w, h, data)
end

local function set_ai_caption(text)
  local next_text = tostring(text or ""):gsub("^%s+", ""):gsub("%s+$", "")
  if next_text == ai_caption then return end
  ai_caption = next_text
  render_caption(false)
end

local function ai_cue_at(now_ms)
  local n = #ai_cues
  if n == 0 then return "" end
  local lo, hi = 1, n + 1
  while lo < hi do
    local mid = math.floor((lo + hi) / 2)
    if ai_cues[mid].s <= now_ms + 150 then
      lo = mid + 1
    else
      hi = mid
    end
  end
  local idx = lo - 1
  if idx < 1 then return "" end
  local hit_cue = ai_cues[idx]
  local nxt = ai_cues[idx + 1]
  local max_end = nxt and math.min(hit_cue.e + 400, nxt.s) or (hit_cue.e + 700)
  if now_ms >= hit_cue.s - 150 and now_ms <= max_end then
    return hit_cue.t
  end
  return ""
end

local function sync_ai_caption(pos_sec)
  if #ai_cues == 0 then return end
  local t = tonumber(pos_sec) or st.time_pos or 0
  set_ai_caption(ai_cue_at(t * 1000))
end

reset_ai_cues = function()
  ai_cues = {}
  ai_cues_raw = nil
  set_ai_caption("")
  write_ai_state(false, true)
end

clear_ai_caption = function()
  ai_cues = {}
  ai_cues_raw = nil
  set_ai_caption("")
  write_ai_state(true, true)
end

local function pull_cues()
  local file = io.open(temp_file("phoenix-ai-cues.tsv"), "rb")
  if not file then return false end
  local raw = file:read("*a") or ""
  file:close()
  if raw == ai_cues_raw then
    if #ai_cues > 0 then sync_ai_caption(nil) end
    return #ai_cues > 0
  end
  if raw == "" then
    ai_cues_raw = ""
    ai_cues = {}
    set_ai_caption("")
    return false
  end
  if not raw:match("^#cues:") or not raw:match("#end%s*$") then
    return #ai_cues > 0
  end
  local parsed = {}
  for line in (raw .. "\n"):gmatch("(.-)\r?\n") do
    if line ~= "" and line:sub(1, 1) ~= "#" then
      local s, e, txt = line:match("^(%d+)\t(%d+)\t(.+)$")
      if s and e and txt then
        parsed[#parsed + 1] = { s = tonumber(s) or 0, e = tonumber(e) or 0, t = txt }
      end
    end
  end
  ai_cues_raw = raw
  ai_cues = parsed
  if #ai_cues == 0 then
    set_ai_caption("")
    return false
  end
  sync_ai_caption(nil)
  return true
end

pull_caption = function()
  write_ai_state(false, false)
  if ai_mode == "off" and #ai_cues == 0 and ai_caption == "" then return end
  if pull_cues() then return end
  local file = io.open(temp_file("phoenix-ai-caption.txt"), "rb")
  if not file then return end
  local text = file:read("*a") or ""
  file:close()
  set_ai_caption(text)
end

mp.register_script_message("phoenix-ai-caption", function(text)
  if #ai_cues > 0 then return end
  set_ai_caption(text or "")
end)

mp.register_script_message("phoenix-ai-status", function(status, mode)
  if status and status ~= "" then ai_status = status end
  if mode == "off" or mode == "detect" or mode == "translate" then ai_mode = mode end
  if visible and render then render() end
end)

-- Precomputed static icons so render() does not redo trig + formatting every frame.
local function stem(cx, y0, y1)
  return capsule(cx, y0, cx, y1, 2.3)
end
local prev_icon = { stem(11, 9, 27), "m 27 8 l 16 18 l 27 28" }
local next_icon = { "m 9 8 l 20 18 l 9 28", stem(25, 9, 27) }
local play_icon = "m 13 8 l 27 18 l 13 28"
local pause_icon = { stem(14.5, 8, 28), stem(21.5, 8, 28) }
local caption_icon_paths = (function()
  local x, y, wdt, hgt, thick = 16, 22, 40, 26, 1.7
  return {
    capsule(x, y, x + wdt, y, thick),
    capsule(x + wdt, y, x + wdt, y + hgt, thick),
    capsule(x + wdt, y + hgt, x, y + hgt, thick),
    capsule(x, y + hgt, x, y, thick),
    capsule(x + 8, y + 9, x + wdt - 8, y + 9, 1.4),
    capsule(x + 8, y + 17, x + wdt - 16, y + 17, 1.4),
  }
end)()
local function build_corner_marks(outward)
  local r = 2.6
  local arm = 14
  local marks = {}
  local function elbow(x, y, sx, sy)
    marks[#marks + 1] = capsule(x, y, x + sx * arm, y, r)
    marks[#marks + 1] = capsule(x, y, x, y + sy * arm, r)
  end
  if outward then
    elbow(20, 20, 1, 1)
    elbow(52, 20, -1, 1)
    elbow(20, 52, 1, -1)
    elbow(52, 52, -1, -1)
  else
    elbow(30, 30, -1, -1)
    elbow(42, 30, 1, -1)
    elbow(30, 42, -1, 1)
    elbow(42, 42, 1, 1)
  end
  return marks
end
local corner_out = build_corner_marks(true)
local corner_in = build_corner_marks(false)
local close_icon_paths = (function()
  local mid = 36
  local arm = 13
  local stroke = 2.8
  return {
    capsule(mid - arm, mid - arm, mid + arm, mid + arm, stroke),
    capsule(mid + arm, mid - arm, mid - arm, mid + arm, stroke),
  }
end)()
local function wave(cx, cy, r, thick)
  local a0, a1, n = -0.85, 0.85, 7
  local pts = {}
  for i = 0, n do
    local a = a0 + (a1 - a0) * (i / n)
    pts[#pts + 1] = string.format("%s %.1f %.1f", i == 0 and "m" or "l", cx + math.cos(a) * (r + thick), cy + math.sin(a) * (r + thick))
  end
  for i = n, 0, -1 do
    local a = a0 + (a1 - a0) * (i / n)
    pts[#pts + 1] = string.format("l %.1f %.1f", cx + math.cos(a) * math.max(0.6, r - thick), cy + math.sin(a) * math.max(0.6, r - thick))
  end
  return table.concat(pts, " ")
end
local speaker_body = "m 16 4.5 l 9 10.5 l 7.2 10.5 l 3.2 12.2 l 3.2 23.8 l 7.2 25.5 l 9 25.5 l 16 31.5"
local speaker_muted = { speaker_body, capsule(22, 10, 33, 26, 1.6), capsule(33, 10, 22, 26, 1.6) }
local speaker_on = { speaker_body, wave(16, 18, 7.2, 1.15), wave(16, 18, 12.2, 1.15) }

mp.add_periodic_timer(0.5, pull_status)
mp.add_periodic_timer(0.2, pull_caption)

local embedded = false
local sized = { w = 0, h = 0 }

function render()
  if not visible then
    osd:remove()
    render_caption(false)
    return
  end
  render_caption(false)
  local w, h = osd_size()
  if not w or w < 80 or not h or h < 80 then
    return
  end
  sized.w, sized.h = w, h
  local c = colors()
  local duration = st.duration or 0
  local position = drag_preview or wheel_preview or st.time_pos or 0
  local paused = st.paused
  local full = st.fullscreen
  local list = playlist_now()
  local current = st.playlist_pos or 0
  local row_h = 34
  local max_rows = math.max(4, math.min(12, math.floor((h - 200) / row_h)))
  local rows = {}
  if #list > 0 then
    local from = math.max(0, current - math.floor(max_rows / 2))
    local to = math.min(#list - 1, from + max_rows - 1)
    from = math.max(0, to - max_rows + 1)
    for i = from, to do
      rows[#rows + 1] = { index = i, text = title_of(list[i + 1] or {}, i), on = i == current }
    end
  end
  if #rows == 0 then rows[1] = { index = -1, text = st.media_title or "影片", on = true } end

  local margin = 28
  local panel_h = 86
  local panel_w = math.max(320, w - margin * 2)
  local panel_x = (w - panel_w) / 2
  local panel_y = h - panel_h - 22
  local list_w = math.min(460, math.max(280, math.floor(w * 0.3)))
  local list_h = 52 + #rows * row_h
  local list_x = w - list_w - 22
  local list_y = panel_y - 12 - list_h
  if list_y < 16 then list_y = 16 end
  ui.panel = { x = panel_x, y = panel_y, w = panel_w, h = panel_h }
  ui.list = { x = list_x, y = list_y, w = list_w, h = list_h }
  zones = {}

  local parts = {
    draw(round_rect(list_w, list_h, 22), list_x, list_y, c.panel, "28"),
    draw(round_rect(panel_w, panel_h, 22), panel_x, panel_y, c.panel, "28"),
    label("播放清單", list_x + 22, list_y + 16, 20, c.dim, 7),
  }
  local max_chars = math.max(12, math.floor((list_w - 56) / 16))
  for i, row in ipairs(rows) do
    local y = list_y + 44 + (i - 1) * row_h
    parts[#parts + 1] = label((row.on and "● " or "    ") .. clip(row.text, max_chars), list_x + 18, y, 22, row.on and c.brass or c.text, 7)
    if row.index >= 0 then
      local target_idx = row.index
      zones[#zones + 1] = {
        x = list_x + 8, y = y - 2, w = list_w - 16, h = row_h,
        fn = function()
          if select_playlist_index then select_playlist_index(target_idx) end
        end,
      }
    end
  end

  local controls_y = panel_y + 25
  local btn = 36
  local glyph = "8AC4E6"
  local function paint(paths, x, y, color)
    if type(paths) ~= "table" then paths = { paths } end
    for _, path in ipairs(paths) do
      if path ~= "" then parts[#parts + 1] = draw(path, x, y, color, "00") end
    end
  end
  local function button(x, icon, fn)
    parts[#parts + 1] = draw(circle_box(btn + 4), x - 2, controls_y - 2, c.brass, "99")
    parts[#parts + 1] = draw(circle_box(btn), x, controls_y, "0A121C", "22")
    parts[#parts + 1] = draw(circle_box(btn - 4), x + 2, controls_y + 2, "183A5C", "78")
    paint(icon, x, controls_y, glyph)
    zones[#zones + 1] = { x = x - 14, y = controls_y - 14, w = btn + 28, h = btn + 28, fn = fn }
  end
  local x0 = panel_x + 18
  button(x0, prev_icon, function() if jump_playlist then jump_playlist(-1) end end)
  button(x0 + 46, paused and play_icon or pause_icon, toggle_pause)
  button(x0 + 92, next_icon, function() if jump_playlist then jump_playlist(1) end end)
  local size = 72
  local gap = 14
  local edge = 28
  local close_x = w - edge - size
  local full_x = full and (close_x - gap - size) or close_x
  local sub_x = full_x - gap - size
  local top_y = edge
  local function chrome_button(x, paths, fn)
    parts[#parts + 1] = draw(circle_box(size), x, top_y, c.panel, "5C")
    for _, path in ipairs(paths) do
      parts[#parts + 1] = draw(path, x, top_y, c.text, "00")
    end
    zones[#zones + 1] = { x = x - 10, y = top_y - 10, w = size + 20, h = size + 20, fn = fn }
  end
  if ai_mode ~= "off" then
    parts[#parts + 1] = draw(circle_box(size + 6), sub_x - 3, top_y - 3, c.brass, "66")
  end
  chrome_button(sub_x, {}, function() subs_open = not subs_open end)
  local ink = (subs_open or ai_mode ~= "off") and c.brass or c.text
  for _, path in ipairs(caption_icon_paths) do
    parts[#parts + 1] = draw(path, sub_x, top_y, ink, "00")
  end
  ui.subs = { x = sub_x, y = top_y, w = size, h = size }
  chrome_button(full_x, full and corner_in or corner_out, toggle_fullscreen)
  ui.full = { x = full_x, y = top_y, w = size, h = size }
  if full then
    chrome_button(close_x, close_icon_paths, close_player)
    ui.close = { x = close_x, y = top_y, w = size, h = size }
  else
    ui.close = nil
  end

  ui.subs_panel = nil
  if subs_open then
    local pw, ph = 320, 252
    local px = math.min(w - pw - 16, math.max(16, sub_x + size - pw))
    local py = top_y + size + 12
    if py + ph > h - 16 then py = math.max(16, h - ph - 16) end
    ui.subs_panel = { x = px, y = py, w = pw, h = ph }
    parts[#parts + 1] = draw(round_rect(pw, ph, 18), px, py, c.panel, "18")
    zones[#zones + 1] = { x = px, y = py, w = pw, h = ph, fn = function() end }
    parts[#parts + 1] = label("AI 字幕", px + 18, py + 16, 22, c.text, 7)
    parts[#parts + 1] = label(clip(ai_status, 24), px + 18, py + 48, 16, c.brass, 7)
    local function choice(text, y, on, fn)
      parts[#parts + 1] = label(text, px + 18, y, 20, on and c.brass or c.text, 7)
      if on then parts[#parts + 1] = label("●", px + pw - 32, y, 18, c.brass, 7) end
      zones[#zones + 1] = { x = px + 8, y = y - 4, w = pw - 16, h = 32, fn = fn }
    end
    choice("關閉", py + 86, ai_mode == "off", function() choose_ai("off") end)
    choice("自動偵測語言", py + 120, ai_mode == "detect", function() choose_ai("detect") end)
    choice("自動翻譯", py + 154, ai_mode == "translate", function() choose_ai("translate", ai_target) end)
    parts[#parts + 1] = label("翻譯  " .. ai_target_name(), px + 18, py + 194, 18, c.dim, 7)
    zones[#zones + 1] = {
      x = px + 8, y = py + 188, w = pw - 16, h = 36,
      fn = function()
        local next_at = 1
        for index, item in ipairs(ai_langs) do
          if item[1] == ai_target then next_at = index % #ai_langs + 1 end
        end
        choose_ai("translate", ai_langs[next_at][1])
      end,
    }
  end

  local time_x = x0 + 146
  parts[#parts + 1] = label(fmt(position), time_x, controls_y + 6, 22, c.brass, 7)
  local remain = duration > 0 and math.max(0, duration - position) or 0
  parts[#parts + 1] = label(fmt(remain), panel_x + panel_w - 22, controls_y + 6, 22, c.dim, 9)

  local bar_x = time_x + 112
  local remain_w = 100
  local vol_w = 120
  local icon_w = 46
  local vol_x = panel_x + panel_w - 18 - remain_w - vol_w
  local bar_w = math.max(36, vol_x - icon_w - 16 - bar_x)
  local bar_y = controls_y + (btn - 4) / 2
  local ratio = duration > 0 and math.min(1, math.max(0, position / duration)) or 0
  bar.x, bar.w = bar_x, bar_w
  parts[#parts + 1] = draw(round_rect(bar_w, 4, 2), bar_x, bar_y, c.track, "00")
  local played = math.max(4, bar_w * ratio)
  parts[#parts + 1] = draw(round_rect(played, 4, 2), bar_x, bar_y, c.glass or c.brass, "28")
  parts[#parts + 1] = draw(round_rect(played, 2, 1), bar_x, bar_y, c.brass, "66")
  local tip = bar_x + bar_w * ratio
  local knob = 12
  parts[#parts + 1] = draw(circle_box(knob + 4), tip - (knob + 4) / 2, bar_y + 2 - (knob + 4) / 2, c.brass, "55")
  parts[#parts + 1] = draw(circle_box(knob), tip - knob / 2, bar_y + 2 - knob / 2, glyph, "00")
  local seek_top = panel_y
  local seek_h = math.max(96, h - seek_top)
  zones[#zones + 1] = { x = bar_x - 12, y = seek_top, w = bar_w + 24, h = seek_h, kind = "seek" }

  local volume = st.volume or 100
  local muted = st.mute
  volbar.x, volbar.w = vol_x, vol_w
  local vol_ratio = muted and 0 or math.min(1, math.max(0, volume / 130))
  local icon_x = vol_x - 44
  paint(muted and speaker_muted or speaker_on, icon_x, controls_y - 2, muted and c.dim or c.text)
  zones[#zones + 1] = {
    x = icon_x - 10, y = panel_y + 6, w = 52, h = panel_h - 12,
    fn = function()
      st.mute = not st.mute
      later({ "cycle", "mute" })
    end,
  }
  local track_h = 14
  local track_y = bar_y - 5
  parts[#parts + 1] = draw(round_rect(vol_w, track_h, 7), vol_x, track_y, c.track, "00")
  local filled = math.max(track_h, vol_w * vol_ratio)
  parts[#parts + 1] = draw(round_rect(filled, track_h, 7), vol_x, track_y, c.brass, "33")
  local vtip = vol_x + math.min(vol_w - 8, math.max(0, vol_w * vol_ratio - 4))
  parts[#parts + 1] = draw(circle_box(18), vtip - 5, track_y - 2, glyph, "00")
  zones[#zones + 1] = { x = vol_x - 12, y = panel_y + 4, w = vol_w + 28, h = panel_h - 8, kind = "volume" }

  osd:update(w, h, table.concat(parts, "\n"))
end

local function cursor_over_chrome()
  local x, y = pointer()
  local w, h = osd_size()
  if not x or not w or w < 80 or not h or h < 80 then return false end
  if y >= h - 36 or x >= w - 28 then return true end
  if y <= 130 and x >= w - 310 then return true end
  local function over(box)
    return box and x >= box.x - 6 and x <= box.x + box.w + 6 and y >= box.y - 6 and y <= box.y + box.h + 6
  end
  return over(ui.panel) or over(ui.list) or over(ui.close) or over(ui.full) or over(ui.subs) or over(ui.subs_panel)
end

local drawn = 0
local drawn_second = -1
local function render_soon()
  local now = mp.get_time()
  if now - drawn < 0.08 then return end
  drawn = now
  render()
end

local size_tries = 0
local function wait_size()
  if closing then return end
  local w, h = osd_size()
  if w and w >= 80 and h and h >= 80 then
    size_tries = 0
    if embedded then visible = true end
    if visible or embedded then
      visible = true
      render()
    end
    return
  end
  size_tries = size_tries + 1
  if size_tries > 40 then return end
  mp.add_timeout(0.1, wait_size)
end

local dim_wait = false
mp.observe_property("osd-dimensions", "native", function(_, dim)
  if type(dim) == "table" and dim.w and dim.h and dim.w >= 80 and dim.h >= 80 then
    st.w, st.h = dim.w, dim.h
  end
  if ai_caption ~= "" then render_caption(false) end
  local w, h = st.w, st.h
  if not w or w < 80 or not h or h < 80 then return end
  if #zones > 0 and math.abs(w - sized.w) < 2 and math.abs(h - sized.h) < 2 then return end
  if dim_wait then return end
  dim_wait = true
  mp.add_timeout(0.05, function()
    dim_wait = false
    if embedded then visible = true end
    if visible then render() end
  end)
end)

mp.register_script_message("phoenix-embed", function()
  embedded = true
  visible = true
  size_tries = 0
  wait_size()
end)

local function sync()
  if subs_open or dragging then
    visible = true
    render()
    return
  end
  if embedded then
    visible = true
    return
  end
  local show = cursor_over_chrome()
  if not show then
    if visible then
      visible = false
      osd:remove()
      render_caption(false)
    end
    return
  end
  local was = visible
  visible = true
  if not was then render() end
end

-- Coalesced non-blocking seek gated on playback-restart (with 450ms fallback guard)
-- so dragging/clicking never stacks overlapping seeks inside MPV/SVP4.
local RAPID_SEEK_SEC = 1.1
local DRAG_THRESHOLD_PX = 4
local CLICK_DEFER_SEC = 0.065
local SEEK_GUARD_SEC = 0.45

local seek_busy = false
local seek_pending = nil
local seek_timer = nil
local seek_guard_timer = nil

local function dispatch_seek()
  if seek_busy or seek_pending == nil then return end
  local target = seek_pending
  seek_pending = nil
  seek_busy = true
  if seek_guard_timer then seek_guard_timer:kill() end
  seek_guard_timer = mp.add_timeout(SEEK_GUARD_SEC, function()
    seek_guard_timer = nil
    if not seek_busy then return end
    seek_busy = false
    if seek_pending ~= nil then dispatch_seek() end
  end)
  later({ "seek", string.format("%.3f", target), "absolute", "keyframes" }, function(success)
    if success == false and seek_busy then
      if seek_guard_timer then seek_guard_timer:kill(); seek_guard_timer = nil end
      seek_busy = false
      if seek_pending ~= nil then dispatch_seek() end
    end
  end)
end

local function finish_seek()
  if seek_guard_timer then seek_guard_timer:kill(); seek_guard_timer = nil end
  if not seek_busy then return end
  seek_busy = false
  if seek_pending ~= nil then dispatch_seek() end
end

local function reset_seek_state()
  if seek_timer then seek_timer:kill(); seek_timer = nil end
  if seek_guard_timer then seek_guard_timer:kill(); seek_guard_timer = nil end
  seek_busy = false
  seek_pending = nil
end

local function queue_seek(target_sec, throttle_ms)
  seek_pending = target_sec
  if not throttle_ms or throttle_ms <= 0 then
    if seek_timer then seek_timer:kill(); seek_timer = nil end
    dispatch_seek()
    return
  end
  if seek_timer then return end
  seek_timer = mp.add_timeout(throttle_ms / 1000, function()
    seek_timer = nil
    dispatch_seek()
  end)
end

local function clear_drag_preview_soon()
  if drag_clear_timer then drag_clear_timer:kill() end
  drag_clear_timer = mp.add_timeout(0.35, function()
    drag_clear_timer = nil
    if not dragging then
      drag_preview = nil
      if visible then render() end
    end
  end)
end

local function target_time_at(x)
  local duration = st.duration or 0
  if duration <= 0 or bar.w <= 0 then return nil end
  local ratio = math.min(1, math.max(0, (x - bar.x) / bar.w))
  return ratio * duration
end

local redraw_at = nil
local function redraw()
  if redraw_at then return end
  redraw_at = mp.add_timeout(0, function()
    redraw_at = nil
    render()
  end)
end

local clicked = false
local press_x, press_y = nil, nil
local last_seek_x = nil
local drag_moved = false
local drag_scrub_sent = false
local down_seek_sent = false
local last_seek_click_at = -100
local click_seek_timer = nil
local picture_toggle = false

local function cancel_click_seek()
  if click_seek_timer then
    click_seek_timer:kill()
    click_seek_timer = nil
  end
end

local function on_picture(y)
  return ui.panel and y and y < ui.panel.y - 6
end
mp.add_forced_key_binding("MBTN_LEFT", "phoenix-click", function(event)
  local kind = event and event.event or "down"
  if kind == "repeat" then return end
  if not visible then visible = true end
  local x, y = pointer()
  local zone = hit(x, y)
  if kind == "down" then
    cancel_click_seek()
    press_x, press_y = x, y
    last_seek_x = nil
    drag_moved = false
    drag_scrub_sent = false
    down_seek_sent = false
    clicked = false
    dragging = false
    picture_toggle = false
    if zone and zone.fn then
      clicked = true
      zone.fn()
      redraw()
    elseif on_picture(y) then
      picture_toggle = true
      toggle_pause()
      redraw()
    elseif zone and zone.kind == "volume" then
      dragging = "volume"
      set_volume_at(x, true)
      redraw()
    elseif zone and zone.kind == "seek" then
      dragging = "seek"
      local t = target_time_at(x)
      if t ~= nil then
        drag_preview = t
        last_seek_x = x
        local now = mp.get_time()
        if (now - last_seek_click_at) < RAPID_SEEK_SEC then
          -- Rapid repeated clicks bypass SVP for instant jumping and keep extending the 1.0s restore timer.
          scrub_msg("pulse")
          down_seek_sent = true
          last_seek_click_at = now
          queue_seek(t, svp_mode() and 35 or 0)
        else
          -- Defer isolated mousedown seek briefly (65ms) so click-and-drag never stalls SVP at the initial point.
          local initial_t = t
          click_seek_timer = mp.add_timeout(CLICK_DEFER_SEC, function()
            click_seek_timer = nil
            if dragging == "seek" and not drag_moved and not down_seek_sent then
              down_seek_sent = true
              last_seek_click_at = mp.get_time()
              queue_seek(initial_t, 0)
            end
          end)
        end
      end
      redraw()
    else
      picture_toggle = true
      toggle_pause()
      redraw()
    end
    return
  end
  if kind == "press" and not clicked and not dragging and not picture_toggle then
    picture_toggle = true
    toggle_pause()
    redraw()
    return
  end
  if kind ~= "up" and kind ~= "press" then return end
  local was = dragging
  local had_drag = drag_moved
  local had_scrub = drag_scrub_sent
  local had_down_seek = down_seek_sent
  cancel_click_seek()
  dragging = false
  drag_moved = false
  drag_scrub_sent = false
  down_seek_sent = false
  press_x, press_y = nil, nil
  if clicked or picture_toggle then
    clicked = false
    picture_toggle = false
    return
  end
  if was == "seek" then
    if not had_drag then
      if not had_down_seek and x then
        local t = target_time_at(x)
        if t ~= nil then
          drag_preview = t
          last_seek_click_at = mp.get_time()
          queue_seek(t, 0)
        end
      end
    else
      if x and (last_seek_x == nil or math.abs(x - last_seek_x) >= 2) then
        local t = target_time_at(x)
        if t ~= nil then
          drag_preview = t
          queue_seek(t, 0)
        end
      end
      last_seek_click_at = mp.get_time()
    end
    if had_scrub then scrub_msg("drag-end") end
    last_seek_x = nil
    clear_drag_preview_soon()
    redraw()
  elseif was == "volume" then
    if x then set_volume_at(x, true) end
    redraw()
  end
end, { complex = true })

local move_timer = nil
local function handle_move()
  if dragging == "seek" then
    local x = pointer()
    if x then
      if not drag_moved and press_x ~= nil and math.abs(x - press_x) >= DRAG_THRESHOLD_PX then
        drag_moved = true
        cancel_click_seek()
        if not drag_scrub_sent then
          drag_scrub_sent = true
          scrub_msg("drag-begin")
        end
      end
      local t = target_time_at(x)
      if t ~= nil then
        drag_preview = t
        if drag_moved then
          last_seek_x = x
          queue_seek(t, 95)
        end
      end
    end
    redraw()
    return
  end
  if dragging == "volume" then
    local x = pointer()
    if x then set_volume_at(x, false) end
    redraw()
    return
  end
  sync()
end

mp.add_forced_key_binding("MOUSE_MOVE", "phoenix-move", function()
  if move_timer then return end
  move_timer = mp.add_timeout(0.025, function()
    move_timer = nil
    handle_move()
  end)
end)

mp.add_forced_key_binding("MOUSE_LEAVE", "phoenix-leave", function()
  if embedded or subs_open then return end
  if move_timer then move_timer:kill(); move_timer = nil end
  cancel_click_seek()
  if drag_scrub_sent then
    drag_scrub_sent = false
    scrub_msg("drag-end")
  end
  dragging = false
  drag_moved = false
  down_seek_sent = false
  drag_preview = nil
  visible = false
  osd:remove()
  render_caption(false)
end)

-- Reactive property observers populate local cache with zero blocking reads.
mp.observe_property("vf", "native", function(_, value)
  vf_cache = type(value) == "table" and value or {}
end)
mp.observe_property("mouse-pos", "native", function(_, pos)
  if type(pos) == "table" and pos.x ~= nil and pos.y ~= nil then
    st.mouse_x = pos.x
    st.mouse_y = pos.y
  end
end)
mp.observe_property("duration", "number", function(_, value)
  st.duration = tonumber(value) or 0
  if visible then render_soon() end
end)
mp.observe_property("time-pos", "number", function(_, value)
  local pos = tonumber(value) or 0
  st.time_pos = pos
  sync_ai_caption(pos)
  if not visible or dragging then return end
  local second = math.floor(pos)
  if second == drawn_second then return end
  drawn_second = second
  render_soon()
end)
mp.observe_property("pause", "bool", function(_, value)
  st.paused = value == true
  write_ai_state(false, true)
  if visible then render() end
end)
mp.observe_property("fullscreen", "bool", function(_, value)
  st.fullscreen = value == true
  if visible then render() end
end)
mp.observe_property("window-minimized", "bool", function(_, value)
  st.minimized = value == true
  if st.minimized then user_window_acted = true end
end)

local pending_playlist_pos = nil
local playlist_switch_timer = nil

mp.observe_property("playlist-pos", "number", function(_, value)
  if playlist_switch_timer then return end
  st.playlist_pos = tonumber(value) or 0
  if visible then render_soon() end
end)
mp.observe_property("media-title", "string", function(_, value)
  st.media_title = (value and value ~= "") and value or "影片"
  if visible then render_soon() end
end)
mp.observe_property("volume", "number", function(_, value)
  st.volume = tonumber(value) or 100
  if visible and dragging ~= "volume" then render_soon() end
end)
mp.observe_property("mute", "bool", function(_, value)
  st.mute = value == true
  if visible then render_soon() end
end)
mp.observe_property("idle-active", "bool", function(_, idle)
  st.idle = idle == true
  if idle then
    ai_cues = {}
    ai_cues_raw = nil
    set_ai_caption("")
  end
  write_ai_state(idle == true, true)
end)
mp.observe_property("playlist", "native", function(_, value)
  playlist_cache = value or {}
  if visible then render_soon() end
end)

mp.add_forced_key_binding("CLOSE_WIN", "phoenix-close-win", close_player)
mp.add_forced_key_binding("q", "phoenix-stop", close_player)
mp.add_forced_key_binding("Q", "phoenix-stop-shift", close_player)

local wheel_hide = nil
local wheel_origin = nil
local wheel_delta = 0
local wheel_ticks = 0
local wheel_flush = nil
local last_wheel_flush_at = -100

local function reveal_bar()
  visible = true
  render_soon()
  if wheel_hide then wheel_hide:kill() end
  wheel_hide = mp.add_timeout(1.2, function()
    wheel_hide = nil
    if not dragging then sync() end
  end)
end

local function clamp_time(value)
  if value < 0 then value = 0 end
  local duration = st.duration or 0
  if duration > 0 and value > duration then value = math.max(0, duration - 0.05) end
  return value
end

local function reset_wheel()
  if wheel_flush then wheel_flush:kill() end
  wheel_flush = nil
  wheel_origin = nil
  wheel_delta = 0
  wheel_ticks = 0
  wheel_preview = nil
end

local function stale_vf_removals()
  local out = {}
  if type(vf_cache) ~= "table" or #vf_cache == 0 then return out end
  local use_svp = svp_mode()
  for i = #vf_cache, 1, -1 do
    local filter = vf_cache[i]
    if type(filter) == "table" then
      local label = tostring(filter.label or "")
      local name = tostring(filter.name or "")
      local low = (label .. " " .. name):lower()
      if label == "phoenix-nv" or label == "phoenix-denoise" then
        out[#out + 1] = { "vf", "remove", "@" .. label }
      elseif use_svp and low:find("vapour", 1, true) then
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

local function switch_playlist_clean(target_idx)
  cancel_click_seek()
  reset_seek_state()
  reset_wheel()
  if drag_scrub_sent then
    drag_scrub_sent = false
  end
  local cmds = { { "script-message", "phoenix-prepare-switch" } }
  for _, rem in ipairs(stale_vf_removals()) do
    cmds[#cmds + 1] = rem
  end
  cmds[#cmds + 1] = { "set", "playlist-pos", tostring(target_idx) }
  run_seq(cmds)
end

select_playlist_index = function(target_idx)
  if playlist_switch_timer then
    playlist_switch_timer:kill()
    playlist_switch_timer = nil
  end
  pending_playlist_pos = nil
  st.playlist_pos = target_idx
  redraw()
  switch_playlist_clean(target_idx)
end

jump_playlist = function(delta)
  local list = playlist_cache
  local base = pending_playlist_pos ~= nil and pending_playlist_pos or (st.playlist_pos or 0)
  local target = base + delta
  if #list == 0 or target < 0 or target >= #list then
    mp.osd_message(delta < 0 and "已經是第一部" or "已經是最後一部", 1)
    return
  end
  pending_playlist_pos = target
  st.playlist_pos = target
  if visible then render_soon() end
  local name = title_of(list[target + 1] or {}, target)
  mp.osd_message((delta < 0 and "上一部" or "下一部") .. "  " .. name, 1.6)
  if playlist_switch_timer then playlist_switch_timer:kill() end
  -- Coalesce rapid Next/Prev taps (180ms) so intermediate videos never trigger SVP VapourSynth reloads.
  playlist_switch_timer = mp.add_timeout(0.18, function()
    playlist_switch_timer = nil
    local commit = pending_playlist_pos
    pending_playlist_pos = nil
    if commit ~= nil then switch_playlist_clean(commit) end
  end)
end

mp.add_forced_key_binding("Ctrl+LEFT", "phoenix-playlist-prev", function() jump_playlist(-1) end)
mp.add_forced_key_binding("Ctrl+RIGHT", "phoenix-playlist-next", function() jump_playlist(1) end)

local function flush_wheel()
  wheel_flush = nil
  local origin = wheel_origin
  local delta = wheel_delta
  local ticks = wheel_ticks
  wheel_origin = nil
  wheel_delta = 0
  wheel_ticks = 0
  wheel_preview = nil
  if not origin or delta == 0 then
    render_soon()
    return
  end
  local now = mp.get_time()
  -- Isolated single wheel notch keeps SVP attached; multi-notch or rapid scrolling bypasses SVP with 1.0s grace restore.
  if ticks >= 2 or (now - last_wheel_flush_at) < RAPID_SEEK_SEC then
    scrub_msg("pulse")
  end
  last_wheel_flush_at = now
  queue_seek(clamp_time(origin + delta), 0)
  reveal_bar()
end

local function wheel_seek(sign)
  return function(event)
    local x, y = pointer()
    local zone = hit(x, y)
    if zone and zone.kind == "volume" then
      local scale = 1
      if type(event) == "table" and tonumber(event.scale) then scale = math.abs(tonumber(event.scale)) end
      if scale < 0.05 then return end
      local level = math.max(0, math.min(130, math.floor((st.volume or 100) - sign * 5 * scale + 0.5)))
      local unmute = level > 0 and st.mute
      st.volume = level
      if unmute then st.mute = false end
      dispatch_volume(level, unmute)
      visible = true
      render()
      return
    end
    local scale = 1
    if type(event) == "table" and tonumber(event.scale) then
      scale = math.abs(tonumber(event.scale))
    end
    if scale < 0.05 then return end
    if not wheel_origin then
      wheel_origin = st.time_pos or 0
      wheel_delta = 0
      wheel_ticks = 0
    end
    wheel_ticks = wheel_ticks + 1
    wheel_delta = wheel_delta + sign * 5 * scale
    wheel_preview = clamp_time(wheel_origin + wheel_delta)
    if wheel_ticks >= 2 or (mp.get_time() - last_wheel_flush_at) < RAPID_SEEK_SEC then
      scrub_msg("pulse")
    end
    if wheel_flush then wheel_flush:kill() end
    wheel_flush = mp.add_timeout(0.15, flush_wheel)
    reveal_bar()
  end
end

mp.add_forced_key_binding("WHEEL_UP", "phoenix-wheel-earlier", wheel_seek(-1), { complex = true })
mp.add_forced_key_binding("WHEEL_DOWN", "phoenix-wheel-later", wheel_seek(1), { complex = true })
mp.add_forced_key_binding("MBTN_BACK", "phoenix-prev-video", function() jump_playlist(-1) end)
mp.add_forced_key_binding("MBTN_FORWARD", "phoenix-next-video", function() jump_playlist(1) end)

mp.register_event("start-file", function()
  closing = false
  user_window_acted = false
  drag_preview = nil
  cancel_click_seek()
  reset_seek_state()
  reset_wheel()
  reset_ai_cues()
  if not playlist_switch_timer then pending_playlist_pos = nil end
  present(false)
end)
mp.register_event("end-file", function()
  cancel_click_seek()
  reset_seek_state()
  reset_wheel()
end)
mp.register_event("file-loaded", function()
  write_ai_state(false, true)
  present(false)
  size_tries = 0
  visible = true
  wait_size()
  mp.add_timeout(0.35, function()
    present(false)
    wait_size()
  end)
  mp.add_timeout(1.0, function()
    present(false)
    wait_size()
  end)
end)
mp.register_event("playback-restart", function()
  finish_seek()
end)
mp.register_event("seek", function()
  if not dragging then drag_preview = nil end
  write_ai_state(false, true)
  sync_ai_caption(nil)
  if visible then render_soon() end
end)

