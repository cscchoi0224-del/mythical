//! A borderless window for mpv's `--wid`.
//!
//! It is an owned popup, the same shape as the Electron embed host. A child
//! of the GPUI window sits under the DXGI swapchain, so the picture never
//! shows. This window is positioned in screen pixels over the video slot.

use std::sync::atomic::{AtomicIsize, Ordering};

#[derive(Debug)]
pub struct VideoHost {
    hwnd: AtomicIsize,
}

impl VideoHost {
    pub fn attach(owner: isize) -> Result<Self, String> {
        attach_popup(owner).map(|hwnd| Self {
            hwnd: AtomicIsize::new(hwnd),
        })
    }

    pub fn hwnd(&self) -> isize {
        self.hwnd.load(Ordering::SeqCst)
    }

    pub fn sync(&self, x: i32, y: i32, width: i32, height: i32) {
        place(self.hwnd(), x, y, width, height);
    }
}

/// `x` and `y` are screen pixels. A tiny size hides the window.
pub fn place(hwnd: isize, x: i32, y: i32, width: i32, height: i32) {
    if hwnd == 0 {
        return;
    }
    if width < 8 || height < 8 {
        hide(hwnd);
    } else {
        move_popup(hwnd, x, y, width, height);
    }
}

/// Screen position of the owner's client origin. `(0, 0)` when unknown.
pub fn client_origin(owner: isize) -> (i32, i32) {
    client_origin_of(owner)
}

pub fn iconic(owner: isize) -> bool {
    is_iconic(owner)
}

#[cfg(windows)]
fn attach_popup(owner: isize) -> Result<isize, String> {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, SetWindowLongPtrW, WS_CLIPSIBLINGS, WS_POPUP, WS_VISIBLE,
    };

    if owner == 0 {
        return Err("GPUI 還沒給出視窗 HWND".into());
    }
    const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
    const WS_EX_NOACTIVATE: u32 = 0x0800_0000;
    const GWLP_HWNDPARENT: i32 = -8;
    let class = wide("STATIC");
    let title = wide("mythical-video");
    let hwnd = unsafe {
        CreateWindowExW(
            WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            class.as_ptr(),
            title.as_ptr(),
            WS_POPUP | WS_VISIBLE | WS_CLIPSIBLINGS,
            0,
            0,
            1,
            1,
            owner as *mut c_void,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null(),
        )
    };
    if hwnd.is_null() {
        return Err("CreateWindowExW 沒有建立影片視窗".into());
    }
    unsafe {
        SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, owner);
    }
    Ok(hwnd as isize)
}

#[cfg(windows)]
fn move_popup(hwnd: isize, x: i32, y: i32, width: i32, height: i32) {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::WindowsAndMessaging::{SetWindowPos, ShowWindow, SW_SHOWNA};

    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    unsafe {
        SetWindowPos(
            hwnd as *mut c_void,
            std::ptr::null_mut(),
            x,
            y,
            width,
            height,
            SWP_NOZORDER | SWP_NOACTIVATE,
        );
        ShowWindow(hwnd as *mut c_void, SW_SHOWNA);
    }
}

#[cfg(windows)]
fn hide(hwnd: isize) {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE};
    unsafe {
        ShowWindow(hwnd as *mut c_void, SW_HIDE);
    }
}

#[cfg(windows)]
fn client_origin_of(owner: isize) -> (i32, i32) {
    use std::ffi::c_void;
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    if owner == 0 {
        return (0, 0);
    }
    let mut point = POINT { x: 0, y: 0 };
    let ok = unsafe { ClientToScreen(owner as *mut c_void, &mut point) };
    if ok == 0 { (0, 0) } else { (point.x, point.y) }
}

#[cfg(windows)]
fn is_iconic(owner: isize) -> bool {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::WindowsAndMessaging::IsIconic;
    owner != 0 && unsafe { IsIconic(owner as *mut c_void) } != 0
}

#[cfg(windows)]
fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(not(windows))]
fn attach_popup(_owner: isize) -> Result<isize, String> {
    Err("影片視窗只在 Windows 建立。這個環境沒有 HWND。".into())
}

#[cfg(not(windows))]
fn move_popup(_hwnd: isize, _x: i32, _y: i32, _width: i32, _height: i32) {}

#[cfg(not(windows))]
fn hide(_hwnd: isize) {}

#[cfg(not(windows))]
fn client_origin_of(_owner: isize) -> (i32, i32) {
    (0, 0)
}

#[cfg(not(windows))]
fn is_iconic(_owner: isize) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn non_windows_host_fails_closed() {
        if cfg!(windows) {
            return;
        }
        let error = VideoHost::attach(1).err().expect("linux must refuse");
        assert!(error.contains("Windows"));
    }
}
