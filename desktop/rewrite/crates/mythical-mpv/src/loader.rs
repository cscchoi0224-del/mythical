use std::ffi::{CStr, CString, c_char, c_void};
use std::os::raw::c_int;
use std::path::PathBuf;
use std::sync::mpsc::{Receiver, Sender};

use libloading::Library;

use crate::{Command, Event, Health, pre_init_options};

const MPV_EVENT_NONE: c_int = 0;
const MPV_EVENT_SHUTDOWN: c_int = 1;
const MPV_EVENT_END_FILE: c_int = 7;
const MPV_EVENT_FILE_LOADED: c_int = 8;
const MPV_EVENT_PROPERTY_CHANGE: c_int = 22;
const MPV_FORMAT_FLAG: c_int = 3;
const MPV_FORMAT_DOUBLE: c_int = 5;

#[repr(C)]
struct MpvEvent {
    event_id: c_int,
    error: c_int,
    reply_userdata: u64,
    data: *mut c_void,
}

#[repr(C)]
struct MpvEventProperty {
    name: *const c_char,
    format: c_int,
    data: *mut c_void,
}

pub struct PlayerHandle {
    ctx: *mut c_void,
    api: Api,
}

struct Api {
    _library: Library,
    create: unsafe extern "C" fn() -> *mut c_void,
    initialize: unsafe extern "C" fn(*mut c_void) -> c_int,
    set_option_string: unsafe extern "C" fn(*mut c_void, *const c_char, *const c_char) -> c_int,
    set_property_string: unsafe extern "C" fn(*mut c_void, *const c_char, *const c_char) -> c_int,
    get_property_string: unsafe extern "C" fn(*mut c_void, *const c_char) -> *mut c_char,
    command: unsafe extern "C" fn(*mut c_void, *const *const c_char) -> c_int,
    observe_property: unsafe extern "C" fn(*mut c_void, u64, *const c_char, c_int) -> c_int,
    wait_event: unsafe extern "C" fn(*mut c_void, f64) -> *mut MpvEvent,
    free: unsafe extern "C" fn(*mut c_void),
    terminate_destroy: unsafe extern "C" fn(*mut c_void),
}

impl Api {
    fn load(path: &PathBuf) -> Result<Self, String> {
        let library = unsafe { Library::new(path) }.map_err(|error| format!("載入 {} 失敗：{error}", path.display()))?;
        macro_rules! sym {
            ($name:literal) => {
                unsafe { library.get($name) }
                    .map(|symbol| *symbol)
                    .map_err(|error| format!("{} 缺少 {}: {error}", path.display(), std::str::from_utf8($name).unwrap_or("symbol")))?
            };
        }
        Ok(Self {
            create: sym!(b"mpv_create\0"),
            initialize: sym!(b"mpv_initialize\0"),
            set_option_string: sym!(b"mpv_set_option_string\0"),
            set_property_string: sym!(b"mpv_set_property_string\0"),
            get_property_string: sym!(b"mpv_get_property_string\0"),
            command: sym!(b"mpv_command\0"),
            observe_property: sym!(b"mpv_observe_property\0"),
            wait_event: sym!(b"mpv_wait_event\0"),
            free: sym!(b"mpv_free\0"),
            terminate_destroy: sym!(b"mpv_terminate_destroy\0"),
            _library: library,
        })
    }
}

impl PlayerHandle {
    pub fn open(dll: PathBuf, wid: isize) -> Result<Self, String> {
        let api = Api::load(&dll)?;
        let ctx = unsafe { (api.create)() };
        if ctx.is_null() {
            return Err("mpv_create 回傳空指標".into());
        }
        for option in pre_init_options(wid) {
            let name = CString::new(option.name).map_err(|_| "選項名稱含 NUL".to_string())?;
            let value = CString::new(option.value).map_err(|_| format!("{} 的值含 NUL", option.name))?;
            let rc = unsafe { (api.set_option_string)(ctx, name.as_ptr(), value.as_ptr()) };
            if rc < 0 {
                unsafe { (api.terminate_destroy)(ctx) };
                return Err(format!("mpv_set_option_string {} 失敗 ({rc})", option.name));
            }
        }
        let rc = unsafe { (api.initialize)(ctx) };
        if rc < 0 {
            unsafe { (api.terminate_destroy)(ctx) };
            return Err(format!("mpv_initialize 失敗 ({rc})"));
        }
        let handle = Self { ctx, api };
        handle.observe(1, "time-pos", MPV_FORMAT_DOUBLE)?;
        handle.observe(2, "duration", MPV_FORMAT_DOUBLE)?;
        handle.observe(3, "pause", MPV_FORMAT_FLAG)?;
        Ok(handle)
    }

    fn observe(&self, id: u64, name: &str, format: c_int) -> Result<(), String> {
        let name = CString::new(name).map_err(|_| "屬性名稱含 NUL".to_string())?;
        let rc = unsafe { (self.api.observe_property)(self.ctx, id, name.as_ptr(), format) };
        if rc < 0 {
            Err(format!("observe_property 失敗 ({rc})"))
        } else {
            Ok(())
        }
    }

    fn command(&self, args: &[&str]) -> Result<(), String> {
        let owned: Vec<CString> = args
            .iter()
            .map(|arg| CString::new(*arg).map_err(|_| "指令含 NUL".to_string()))
            .collect::<Result<_, _>>()?;
        let mut ptrs: Vec<*const c_char> = owned.iter().map(|arg| arg.as_ptr()).collect();
        ptrs.push(std::ptr::null());
        let rc = unsafe { (self.api.command)(self.ctx, ptrs.as_ptr()) };
        if rc < 0 {
            Err(format!("mpv_command {args:?} 失敗 ({rc})"))
        } else {
            Ok(())
        }
    }

    fn set_property(&self, name: &str, value: &str) -> Result<(), String> {
        let name = CString::new(name).map_err(|_| "屬性名稱含 NUL".to_string())?;
        let value = CString::new(value).map_err(|_| "屬性值含 NUL".to_string())?;
        let rc = unsafe { (self.api.set_property_string)(self.ctx, name.as_ptr(), value.as_ptr()) };
        if rc < 0 {
            Err(format!("set_property 失敗 ({rc})"))
        } else {
            Ok(())
        }
    }

    fn property_string(&self, name: &str) -> String {
        let Ok(name) = CString::new(name) else {
            return String::new();
        };
        let raw = unsafe { (self.api.get_property_string)(self.ctx, name.as_ptr()) };
        if raw.is_null() {
            return String::new();
        }
        let text = unsafe { CStr::from_ptr(raw) }.to_string_lossy().into_owned();
        unsafe { (self.api.free)(raw.cast()) };
        text
    }

    fn apply(&self, command: Command) -> Result<bool, String> {
        match command {
            Command::Load(path) => self.command(&["loadfile", &path, "replace"])?,
            Command::Pause(paused) => self.set_property("pause", if paused { "yes" } else { "no" })?,
            Command::Stop => self.command(&["stop"])?,
            Command::SeekKeyframe(secs) => {
                let text = secs.to_string();
                self.command(&["seek", &text, "absolute+keyframes"])?;
            }
            Command::SeekExact(secs) => {
                let text = secs.to_string();
                self.command(&["seek", &text, "absolute+exact"])?;
            }
            Command::Volume(volume) => self.set_property("volume", &volume.to_string())?,
            Command::Quit => return Ok(true),
        }
        Ok(false)
    }

    fn health(&self) -> Health {
        Health::from_properties(&self.property_string("hwdec-current"), &self.property_string("vf"))
    }
}

impl Drop for PlayerHandle {
    fn drop(&mut self) {
        if !self.ctx.is_null() {
            unsafe { (self.api.terminate_destroy)(self.ctx) };
            self.ctx = std::ptr::null_mut();
        }
    }
}

pub fn drive(dll: PathBuf, wid: isize, commands: Receiver<Command>, events: &Sender<Event>) -> Result<(), String> {
    let handle = PlayerHandle::open(dll, wid)?;
    loop {
        match commands.try_recv() {
            Ok(command) => {
                if handle.apply(command)? {
                    break;
                }
            }
            Err(std::sync::mpsc::TryRecvError::Empty) => {}
            Err(std::sync::mpsc::TryRecvError::Disconnected) => break,
        }
        let event = unsafe { (handle.api.wait_event)(handle.ctx, 0.05) };
        if event.is_null() {
            continue;
        }
        let event = unsafe { &*event };
        match event.event_id {
            MPV_EVENT_NONE => {}
            MPV_EVENT_SHUTDOWN => break,
            MPV_EVENT_FILE_LOADED => {
                let _ = events.send(Event::FileLoaded);
                let _ = events.send(Event::Health(handle.health()));
            }
            MPV_EVENT_END_FILE => {
                let _ = events.send(Event::Ended { natural: true });
            }
            MPV_EVENT_PROPERTY_CHANGE => {
                if event.data.is_null() {
                    continue;
                }
                let property = unsafe { &*(event.data as *const MpvEventProperty) };
                dispatch_property(property, events);
            }
            _ => {}
        }
    }
    Ok(())
}

fn dispatch_property(property: &MpvEventProperty, events: &Sender<Event>) {
    if property.name.is_null() || property.data.is_null() {
        return;
    }
    let name = unsafe { CStr::from_ptr(property.name) }.to_string_lossy();
    let event = match (name.as_ref(), property.format) {
        ("time-pos", MPV_FORMAT_DOUBLE) => Some(Event::TimePos(unsafe { *(property.data as *const f64) })),
        ("duration", MPV_FORMAT_DOUBLE) => Some(Event::Duration(unsafe { *(property.data as *const f64) })),
        ("pause", MPV_FORMAT_FLAG) => Some(Event::Pause(unsafe { *(property.data as *const c_int) } != 0)),
        _ => None,
    };
    if let Some(event) = event {
        let _ = events.send(event);
    }
}
