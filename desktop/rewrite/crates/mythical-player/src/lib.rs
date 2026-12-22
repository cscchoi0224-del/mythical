//! Timeline and transport.
//!
//! Dragging seeks by keyframe and ignores `time-pos` until the pointer is released.
//! The exact seek happens once, on release. Callers throttle keyframe seeks themselves.

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Scrub {
    Follow,
    Dragging { preview_secs: f64 },
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Seek {
    Keyframe(f64),
    Exact(f64),
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Transport {
    pub position: f64,
    pub duration: f64,
    pub paused: bool,
    pub scrub: Scrub,
}

impl Default for Transport {
    fn default() -> Self {
        Self {
            position: 0.0,
            duration: 0.0,
            paused: true,
            scrub: Scrub::Follow,
        }
    }
}

impl Transport {
    pub fn ratio(&self) -> f64 {
        if self.duration <= 0.0 {
            0.0
        } else {
            (self.position / self.duration).clamp(0.0, 1.0)
        }
    }

    pub fn apply_time_pos(&mut self, secs: f64) {
        if matches!(self.scrub, Scrub::Follow) {
            self.position = secs.max(0.0);
        }
    }

    pub fn apply_duration(&mut self, secs: f64) {
        self.duration = secs.max(0.0);
        if self.duration > 0.0 && matches!(self.scrub, Scrub::Follow) {
            self.position = self.position.min(self.duration);
        }
    }

    pub fn pointer_down(&mut self, ratio: f64) -> Seek {
        let t = self.time_at(ratio);
        self.scrub = Scrub::Dragging { preview_secs: t };
        self.position = t;
        Seek::Keyframe(t)
    }

    pub fn pointer_move(&mut self, ratio: f64) -> Option<Seek> {
        if !matches!(self.scrub, Scrub::Dragging { .. }) {
            return None;
        }
        let t = self.time_at(ratio);
        self.scrub = Scrub::Dragging { preview_secs: t };
        self.position = t;
        Some(Seek::Keyframe(t))
    }

    pub fn pointer_up(&mut self) -> Option<Seek> {
        match self.scrub {
            Scrub::Dragging { preview_secs } => {
                self.scrub = Scrub::Follow;
                self.position = preview_secs;
                Some(Seek::Exact(preview_secs))
            }
            Scrub::Follow => None,
        }
    }

    pub fn nudge(&mut self, delta: f64) -> f64 {
        let next = if self.duration <= 0.0 {
            0.0
        } else {
            (self.position + delta).clamp(0.0, self.duration)
        };
        self.position = next;
        self.scrub = Scrub::Follow;
        next
    }

    fn time_at(&self, ratio: f64) -> f64 {
        if self.duration <= 0.0 {
            return 0.0;
        }
        (ratio.clamp(0.0, 1.0) * self.duration).max(0.0)
    }
}

/// Visible window of the timeline. `zoom` 1 shows the whole file.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TimelineView {
    pub zoom: f64,
    pub origin: f64,
}

impl Default for TimelineView {
    fn default() -> Self {
        Self { zoom: 1.0, origin: 0.0 }
    }
}

impl TimelineView {
    pub fn span(self, duration: f64) -> f64 {
        if duration <= 0.0 {
            0.0
        } else {
            duration / self.zoom.max(1.0)
        }
    }

    pub fn time_at(self, duration: f64, ratio: f64) -> f64 {
        let span = self.span(duration);
        (self.origin + ratio.clamp(0.0, 1.0) * span).clamp(0.0, duration.max(0.0))
    }

    pub fn full_ratio(self, duration: f64, screen_ratio: f64) -> f64 {
        if duration <= 0.0 {
            return 0.0;
        }
        (self.time_at(duration, screen_ratio) / duration).clamp(0.0, 1.0)
    }

    pub fn screen_ratio(self, duration: f64, time: f64) -> f64 {
        let span = self.span(duration);
        if span <= 0.0 {
            return 0.0;
        }
        ((time - self.origin) / span).clamp(0.0, 1.0)
    }

    pub fn zoom_by(self, duration: f64, anchor: f64, factor: f64) -> Self {
        let anchor_time = self.time_at(duration, anchor);
        let zoom = (self.zoom * factor).clamp(1.0, 64.0);
        let span = if duration <= 0.0 { 0.0 } else { duration / zoom };
        let mut origin = anchor_time - anchor.clamp(0.0, 1.0) * span;
        if origin < 0.0 {
            origin = 0.0;
        }
        if span > 0.0 && origin + span > duration {
            origin = (duration - span).max(0.0);
        }
        Self { zoom, origin }
    }
}

const VIDEO_EXTENSIONS: &[&str] = &[
    "mkv", "mp4", "mov", "m4v", "avi", "webm", "m2ts", "mts", "ts", "flv", "wmv", "mpg", "mpeg",
];

pub fn is_video_name(name: &str) -> bool {
    let ext = name.rsplit('.').next().unwrap_or("");
    VIDEO_EXTENSIONS.iter().any(|candidate| candidate.eq_ignore_ascii_case(ext)) && name.contains('.')
}

pub fn list_videos(dir: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut files = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return files;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() && path.file_name().and_then(|name| name.to_str()).is_some_and(is_video_name) {
            files.push(path);
        }
    }
    files.sort();
    files
}

pub fn clock(secs: f64) -> String {
    if !secs.is_finite() || secs < 0.0 {
        return "0:00".into();
    }
    let total = secs.floor() as u64;
    let hours = total / 3600;
    let minutes = (total / 60) % 60;
    let seconds = total % 60;
    if hours > 0 {
        format!("{hours}:{minutes:02}:{seconds:02}")
    } else {
        format!("{minutes}:{seconds:02}")
    }
}

/// Drops keyframe seeks that arrive faster than `interval_ms`.
#[derive(Debug, Clone, Copy)]
pub struct SeekThrottle {
    last_ms: u64,
    interval_ms: u64,
    started: bool,
}

impl SeekThrottle {
    pub fn at_30hz() -> Self {
        Self {
            last_ms: 0,
            interval_ms: 33,
            started: false,
        }
    }

    pub fn allow(&mut self, now_ms: u64) -> bool {
        if !self.started || now_ms.saturating_sub(self.last_ms) >= self.interval_ms {
            self.started = true;
            self.last_ms = now_ms;
            true
        } else {
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drag_ignores_playback_clock_until_release() {
        let mut transport = Transport {
            duration: 100.0,
            ..Transport::default()
        };
        assert_eq!(transport.pointer_down(0.10), Seek::Keyframe(10.0));
        transport.apply_time_pos(4.0);
        assert_eq!(transport.position, 10.0);
        assert_eq!(transport.pointer_move(0.25), Some(Seek::Keyframe(25.0)));
        transport.apply_time_pos(12.0);
        assert_eq!(transport.position, 25.0);
        assert_eq!(transport.pointer_up(), Some(Seek::Exact(25.0)));
        assert_eq!(transport.scrub, Scrub::Follow);
        transport.apply_time_pos(25.4);
        assert_eq!(transport.position, 25.4);
    }

    #[test]
    fn move_without_drag_does_not_seek() {
        let mut transport = Transport {
            duration: 10.0,
            ..Transport::default()
        };
        assert_eq!(transport.pointer_move(0.5), None);
        assert_eq!(transport.pointer_up(), None);
    }

    #[test]
    fn zero_duration_seek_stays_at_origin() {
        let mut transport = Transport::default();
        assert_eq!(transport.pointer_down(0.8), Seek::Keyframe(0.0));
    }

    #[test]
    fn throttle_keeps_the_first_event_and_then_waits() {
        let mut throttle = SeekThrottle::at_30hz();
        assert!(throttle.allow(1_000));
        assert!(!throttle.allow(1_010));
        assert!(throttle.allow(1_033));
    }

    #[test]
    fn zoom_keeps_the_anchor_and_full_ratio_matches() {
        let view = TimelineView::default().zoom_by(100.0, 0.5, 2.0);
        assert!((view.time_at(100.0, 0.5) - 50.0).abs() < 0.01);
        assert!((view.full_ratio(100.0, 0.5) - 0.5).abs() < 0.01);
        assert!(view.zoom >= 1.9);
    }

    #[test]
    fn video_names_and_clock() {
        assert!(is_video_name("a.MKV"));
        assert!(!is_video_name("notes.txt"));
        assert_eq!(clock(65.0), "1:05");
        assert_eq!(clock(3661.0), "1:01:01");
    }
}
