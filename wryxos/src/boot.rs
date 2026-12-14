//! Boot animation sequence

use alloc::string::String;

pub struct BootAnimation {
    stage: u8,
    progress: u8,
    frames_since_stage: u16,
    frames_per_stage: u16,
    complete: bool,
}

impl BootAnimation {
    pub fn new() -> Self {
        Self {
            stage: 0,
            progress: 0,
            frames_since_stage: 0,
            frames_per_stage: 60, // ~1 second at 60fps
            complete: false,
        }
    }

    pub fn tick(&mut self) -> bool {
        if self.complete {
            return false;
        }

        self.frames_since_stage += 1;

        if self.frames_since_stage >= self.frames_per_stage {
            self.frames_since_stage = 0;
            self.stage += 1;

            match self.stage {
                1 => self.progress = 15,
                2 => self.progress = 35,
                3 => self.progress = 60,
                4 => self.progress = 85,
                5 => {
                    self.progress = 100;
                    self.complete = true;
                }
                _ => {}
            }
            return true;
        }
        false
    }

    pub fn is_running(&self) -> bool {
        !self.complete
    }

    pub fn progress(&self) -> u8 {
        self.progress
    }

    pub fn stage(&self) -> u8 {
        self.stage
    }

    pub fn status_text(&self) -> String {
        match self.stage {
            0 => "Initializing WryxOS...".to_string(),
            1 => "Loading kernel modules...".to_string(),
            2 => "Starting system services...".to_string(),
            3 => "Mounting virtual filesystem...".to_string(),
            4 => "Launching desktop environment...".to_string(),
            5 => "Ready!".to_string(),
            _ => "Booting...".to_string(),
        }
    }

    pub fn reset(&mut self) {
        self.stage = 0;
        self.progress = 0;
        self.frames_since_stage = 0;
        self.complete = false;
    }
}