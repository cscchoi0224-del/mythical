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

    fn time_at(&self, ratio: f64) -> f64 {
        if self.duration <= 0.0 {
            return 0.0;
        }
        (ratio.clamp(0.0, 1.0) * self.duration).max(0.0)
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
}
