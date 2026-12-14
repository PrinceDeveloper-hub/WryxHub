//! Clock and time management

use alloc::string::String;

pub struct Clock {
    display: String,
}

impl Clock {
    pub fn new() -> Self {
        Self {
            display: "00:00".to_string(),
        }
    }

    pub fn set_display(&mut self, time_str: &str) {
        self.display = time_str.to_string();
    }

    pub fn get_display(&self) -> &str {
        &self.display
    }

    /// Get current time as formatted string (uses web-time when available)
    pub fn now() -> String {
        #[cfg(target_arch = "wasm32")]
        {
            use web_time::SystemTime;
            let now = SystemTime::now();
            let duration = now.duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default();
            let secs = duration.as_secs();
            let hours = (secs / 3600) % 24;
            let mins = (secs % 3600) / 60;
            format!("{:02}:{:02}", hours, mins)
        }
        #[cfg(not(target_arch = "wasm32"))]
        {
            "00:00".to_string()
        }
    }
}