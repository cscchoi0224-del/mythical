use std::path::Path;
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread::JoinHandle;

use crate::{Command, Event, Health, IpcNote, command_line, embedded_args, parse_ipc_line};

pub struct Engine {
    commands: Sender<Command>,
    _thread: Option<JoinHandle<()>>,
}

impl Engine {
    pub fn start(exe: &Path, wid: isize, pipe: &str) -> Result<(Self, Receiver<Event>), String> {
        let (commands, command_rx) = mpsc::channel();
        let (event_tx, events) = mpsc::channel();
        let exe = exe.to_path_buf();
        let pipe = pipe.to_string();
        let thread = std::thread::Builder::new()
            .name("mythical-mpv".into())
            .spawn(move || {
                if let Err(error) = drive(exe, wid, &pipe, command_rx, &event_tx) {
                    let _ = event_tx.send(Event::Died(error));
                }
            })
            .map_err(|error| format!("無法建立 mpv 執行緒：{error}"))?;
        Ok((
            Self {
                commands,
                _thread: Some(thread),
            },
            events,
        ))
    }

    pub fn send(&self, command: Command) -> Result<(), String> {
        self.commands.send(command).map_err(|_| "mpv 執行緒已結束".into())
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        let _ = self.commands.send(Command::Quit);
        if let Some(thread) = self._thread.take() {
            let _ = thread.join();
        }
    }
}

#[cfg(not(windows))]
fn drive(
    _exe: std::path::PathBuf,
    _wid: isize,
    _pipe: &str,
    _commands: Receiver<Command>,
    _events: &Sender<Event>,
) -> Result<(), String> {
    Err("內嵌 mpv 只在 Windows 啟動。".into())
}

#[cfg(windows)]
fn drive(
    exe: std::path::PathBuf,
    wid: isize,
    pipe: &str,
    commands: Receiver<Command>,
    events: &Sender<Event>,
) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    use std::process::{Command as Process, Stdio};

    let mut command = Process::new(&exe);
    command.args(embedded_args(wid, pipe));
    command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped());
    command.creation_flags(0x0800_0000);
    if let Some(dir) = exe.parent() {
        command.current_dir(dir);
        if let Ok(path) = std::env::var("PATH") {
            command.env("PATH", format!("{};{path}", dir.display()));
        }
    }
    let mut child = command.spawn().map_err(|error| format!("無法啟動 {}：{error}", exe.display()))?;
    let log = std::sync::Arc::new(std::sync::Mutex::new(String::new()));
    if let Some(stderr) = child.stderr.take() {
        let log = log.clone();
        std::thread::spawn(move || {
            use std::io::Read;
            let mut reader = stderr;
            let mut buffer = [0u8; 1024];
            loop {
                match reader.read(&mut buffer) {
                    Ok(0) | Err(_) => break,
                    Ok(count) => {
                        let mut text = log.lock().expect("stderr");
                        text.push_str(&String::from_utf8_lossy(&buffer[..count]));
                        if text.len() > 2000 {
                            let drop_to = text.len() - 1500;
                            text.drain(..drop_to);
                        }
                    }
                }
            }
        });
    }
    let mut child = ChildGuard(Some(child));
    let ipc = match connect_pipe(&format!(r"\\.\pipe\{pipe}"), child.as_mut()) {
        Ok(ipc) => ipc,
        Err(error) => return Err(annotate(&error, &log)),
    };
    let mut notes = HealthState::default();
    let mut pending = String::new();
    write_line(&ipc, &command_line(&Command::Volume(100.0)))?;
    for (id, name) in [(1u64, "time-pos"), (2, "duration"), (3, "pause"), (4, "vf"), (5, "hwdec-current")] {
        let line = serde_json::json!({"command": ["observe_property", id, name]}).to_string();
        write_line(&ipc, &line)?;
    }
    loop {
        loop {
            match commands.try_recv() {
                Ok(Command::Quit) => {
                    let _ = write_line(&ipc, &command_line(&Command::Quit));
                    finish(child);
                    return Ok(());
                }
                Ok(command) => write_line(&ipc, &command_line(&command))?,
                Err(std::sync::mpsc::TryRecvError::Empty) => break,
                Err(std::sync::mpsc::TryRecvError::Disconnected) => {
                    let _ = write_line(&ipc, &command_line(&Command::Quit));
                    finish(child);
                    return Ok(());
                }
            }
        }
        if let Some(status) = child.try_wait().map_err(|error| error.to_string())? {
            return Err(annotate(&format!("mpv 已結束：{status}"), &log));
        }
        match read_available(&ipc, &mut pending) {
            Ok(lines) => {
                for line in lines {
                    if let Some(note) = parse_ipc_line(&line) {
                        dispatch(note, &mut notes, events);
                    }
                }
            }
            Err(error) => return Err(error),
        }
        std::thread::sleep(std::time::Duration::from_millis(15));
    }
}

#[derive(Default)]
struct HealthState {
    vf: String,
    hwdec: String,
}

struct ChildGuard(Option<std::process::Child>);

impl ChildGuard {
    fn as_mut(&mut self) -> &mut std::process::Child {
        self.0.as_mut().expect("child")
    }

    fn try_wait(&mut self) -> std::io::Result<Option<std::process::ExitStatus>> {
        self.as_mut().try_wait()
    }
}

impl Drop for ChildGuard {
    fn drop(&mut self) {
        if let Some(child) = self.0.as_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

fn finish(mut guard: ChildGuard) {
    for _ in 0..40 {
        let done = guard
            .0
            .as_mut()
            .and_then(|child| child.try_wait().ok())
            .flatten()
            .is_some();
        if done {
            guard.0.take();
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(40));
    }
    if let Some(child) = guard.0.as_mut() {
        let _ = child.kill();
        let _ = child.wait();
    }
    guard.0.take();
}

fn annotate(message: &str, log: &std::sync::Mutex<String>) -> String {
    let extra = log.lock().map(|text| text.trim().to_string()).unwrap_or_default();
    if extra.is_empty() {
        message.to_string()
    } else {
        format!("{message} {extra}")
    }
}

fn dispatch(note: IpcNote, state: &mut HealthState, events: &Sender<Event>) {
    let event = match note {
        IpcNote::FileLoaded => Some(Event::FileLoaded),
        IpcNote::Ended { natural } => Some(Event::Ended { natural }),
        IpcNote::TimePos(secs) => Some(Event::TimePos(secs)),
        IpcNote::Duration(secs) => Some(Event::Duration(secs)),
        IpcNote::Pause(paused) => Some(Event::Pause(paused)),
        IpcNote::Vf(text) => {
            state.vf = text;
            Some(Event::Health(Health::from_properties(&state.hwdec, &state.vf)))
        }
        IpcNote::Hwdec(text) => {
            state.hwdec = text;
            Some(Event::Health(Health::from_properties(&state.hwdec, &state.vf)))
        }
    };
    if let Some(event) = event {
        let _ = events.send(event);
    }
}

#[cfg(windows)]
fn connect_pipe(path: &str, child: &mut std::process::Child) -> Result<Pipe, String> {
    for _ in 0..50 {
        if let Some(status) = child.try_wait().map_err(|error| error.to_string())? {
            return Err(format!("mpv 在建立管線前結束了：{status}"));
        }
        match Pipe::open(path) {
            Ok(pipe) => return Ok(pipe),
            Err(_) => std::thread::sleep(std::time::Duration::from_millis(40)),
        }
    }
    Err(format!("連不上 {path}。若已有別的 mpv 佔用 mpvpipe，先關掉它。"))
}

#[cfg(windows)]
struct Pipe {
    handle: *mut core::ffi::c_void,
}

#[cfg(windows)]
impl Pipe {
    fn open(path: &str) -> Result<Self, String> {
        use std::ffi::c_void;
        use windows_sys::Win32::Foundation::INVALID_HANDLE_VALUE;
        use windows_sys::Win32::Storage::FileSystem::{CreateFileW, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING};

        let wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
        let handle = unsafe {
            CreateFileW(
                wide.as_ptr(),
                0x8000_0000 | 0x4000_0000,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                std::ptr::null(),
                OPEN_EXISTING,
                0x80,
                std::ptr::null_mut(),
            )
        };
        if handle.is_null() || handle == INVALID_HANDLE_VALUE {
            Err("pipe".into())
        } else {
            Ok(Self { handle: handle as *mut c_void })
        }
    }
}

#[cfg(windows)]
fn write_line(pipe: &Pipe, line: &str) -> Result<(), String> {
    use windows_sys::Win32::Storage::FileSystem::WriteFile;
    let mut bytes = line.as_bytes().to_vec();
    bytes.push(b'\n');
    let mut written = 0u32;
    let ok = unsafe {
        WriteFile(
            pipe.handle,
            bytes.as_ptr(),
            bytes.len() as u32,
            &mut written,
            std::ptr::null_mut(),
        )
    };
    if ok == 0 {
        Err("寫入 mpv 管線失敗".into())
    } else {
        Ok(())
    }
}

#[cfg(windows)]
fn read_available(pipe: &Pipe, pending: &mut String) -> Result<Vec<String>, String> {
    use windows_sys::Win32::Storage::FileSystem::ReadFile;
    use windows_sys::Win32::System::Pipes::PeekNamedPipe;

    let mut available = 0u32;
    let ok = unsafe { PeekNamedPipe(pipe.handle, std::ptr::null_mut(), 0, std::ptr::null_mut(), &mut available, std::ptr::null_mut()) };
    if ok == 0 {
        return Err("mpv 管線已斷開".into());
    }
    if available == 0 {
        return Ok(Vec::new());
    }
    let mut buffer = vec![0u8; available.min(16_384) as usize];
    let mut read = 0u32;
    let ok = unsafe { ReadFile(pipe.handle, buffer.as_mut_ptr(), buffer.len() as u32, &mut read, std::ptr::null_mut()) };
    if ok == 0 {
        return Err("讀取 mpv 管線失敗".into());
    }
    pending.push_str(&String::from_utf8_lossy(&buffer[..read as usize]));
    let mut lines = Vec::new();
    while let Some(index) = pending.find('\n') {
        let line = pending.drain(..=index).collect::<String>();
        let line = line.trim();
        if !line.is_empty() {
            lines.push(line.to_string());
        }
    }
    Ok(lines)
}

#[cfg(windows)]
impl Drop for Pipe {
    fn drop(&mut self) {
        use windows_sys::Win32::Foundation::CloseHandle;
        unsafe {
            CloseHandle(pipe_handle(self.handle));
        }
    }
}

#[cfg(windows)]
fn pipe_handle(handle: *mut core::ffi::c_void) -> *mut core::ffi::c_void {
    handle
}
