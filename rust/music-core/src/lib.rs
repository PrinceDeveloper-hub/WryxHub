/**
 * WryxHub Music Core — minimal Rust/WASM module
 *
 * Phase 1: Queue management, repeat modes, track positioning.
 * Keeps the Rust core independent of React components.
 * TypeScript wrapper will communicate via wasm-bindgen.
 *
 * Does NOT contain provider credentials, streaming URLs, or DRM.
 * Audio playback remains browser-native (HTMLAudioElement/Web Audio API).
 */

// ---------------------------------------------------------------------------
// Repeat mode
// ---------------------------------------------------------------------------

/// Repeat mode for queue playback
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RepeatMode {
    Off,
    One, // repeat current track
    All, // repeat the entire queue
}

// Implement Default for RepeatMode so it can be used in structs
impl Default for RepeatMode {
    fn default() -> Self {
        RepeatMode::Off
    }
}

// ---------------------------------------------------------------------------
// Track position
// ---------------------------------------------------------------------------

/// A track's position/identity in the music queue
#[derive(Clone, Debug, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct TrackPosition {
    /// Unique track identifier (e.g. "jamendo-12345")
    pub id: String,
    /// Track title
    pub title: String,
    /// Artist name
    pub artist: String,
    /// Duration in seconds
    pub duration_sec: f64,
    /// Vibe/preset: "lofi", "synthwave", "raid", "ambient"
    pub vibe: String,
}

// ---------------------------------------------------------------------------
// Music queue state
// ---------------------------------------------------------------------------

/// Ordered queue of tracks with playback state management
#[derive(Clone, Debug, Default)]
pub struct Queue {
    /// Ordered tracks
    tracks: Vec<TrackPosition>,
    /// Current playback index (None = stopped)
    current_index: Option<usize>,
    /// Shuffle mode
    shuffle: bool,
    /// Repeat mode
    repeat: RepeatMode,
}

impl Queue {
    /// Create a new empty queue
    pub fn new() -> Self {
        Self {
            tracks: Vec::new(),
            current_index: None,
            shuffle: false,
            repeat: RepeatMode::default(),
        }
    }

    /// Number of tracks in the queue
    pub fn len(&self) -> usize {
        self.tracks.len()
    }

    /// Is the queue empty?
    pub fn is_empty(&self) -> bool {
        self.tracks.is_empty()
    }

    /// Append a track to the end of the queue
    pub fn push(&mut self, track: TrackPosition) {
        self.tracks.push(track);
    }

    /// Remove a track from the queue by its id
    ///
    /// Returns `true` if a track was removed, `false` if no track with
    /// the given id was found.
    pub fn remove(&mut self, id: &str) -> bool {
        if let Some(pos) = self.tracks.iter().position(|t| t.id == id) {
            self.tracks.remove(pos);
            true
        } else {
            false
        }
    }

    /// Reorder the queue: move the track at position `from` to position `to`
    ///
    /// Returns `Ok(())` on success, or an `Err` string if `from` or `to`
    /// are out of bounds.
    pub fn reorder(&mut self, from: usize, to: usize) -> Result<(), String> {
        let len = self.tracks.len();
        if from >= len || to >= len {
            return Err("invalid position".to_string());
        }
        if from == to {
            return Ok(());
        }
        let track = self.tracks.remove(from);
        self.tracks.insert(to, track);
        Ok(())
    }

    /// Set whether shuffle mode is enabled
    pub fn set_shuffle(&mut self, shuffle: bool) {
        self.shuffle = shuffle;
    }

    /// Toggle shuffle mode
    pub fn toggle_shuffle(&mut self) {
        self.shuffle = !self.shuffle;
    }

    /// Whether shuffle mode is currently enabled
    pub fn shuffle_enabled(&self) -> bool {
        self.shuffle
    }

    /// Set the repeat mode
    pub fn set_repeat(&mut self, mode: RepeatMode) {
        self.repeat = mode;
    }

    /// The current repeat mode
    pub fn repeat_mode(&self) -> &RepeatMode {
        &self.repeat
    }

    /// Set the current playback track index
    pub fn set_current_index(&mut self, idx: Option<usize>) {
        self.current_index = idx;
    }

    /// The current playback track index, if any
    pub fn current_index(&self) -> Option<usize> {
        self.current_index
    }

    /// Get a track at the given zero-based index
    pub fn track_at(&self, idx: usize) -> Option<&TrackPosition> {
        self.tracks.get(idx)
    }

    /// The currently playing track, if any
    pub fn current_track(&self) -> Option<&TrackPosition> {
        self.current_index.and_then(|i| self.tracks.get(i))
    }

    /// Calculate the next track according to the repeat mode
    ///
    /// Returns a tuple of (track_id, should_loop).
    /// The caller (player layer) is responsible for updating
    /// `current_index` after this call.
    pub fn next_track(&self) -> (Option<String>, bool) {
        if self.tracks.is_empty() {
            return (None, false);
        }

        match self.repeat {
            RepeatMode::One => {
                let id = self.current_track().map(|t| t.id.clone());
                return (id, true); // loop current track
            }
            RepeatMode::All => {
                let i = self.current_index.unwrap_or(0);
                let next = (i + 1) % self.tracks.len();
                let id = self.tracks[next].id.clone();
                return (Some(id), false);
            }
            RepeatMode::Off => {
                let i = self.current_index.unwrap_or(0);
                if i >= self.tracks.len() - 1 {
                    return (None, false); // end of queue
                }
                let next = i + 1;
                let id = self.tracks[next].id.clone();
                return (Some(id), false);
            }
        }
    }

    /// Calculate the previous track
    ///
    /// Returns a tuple of (track_id, made_progress).
    pub fn previous_track(&self) -> (Option<String>, bool) {
        if self.tracks.is_empty() {
            return (None, false);
        }
        let i = self.current_index.unwrap_or(0);
        if i <= 0 {
            return (None, false);
        }
        let prev = i - 1;
        let id = self.tracks[prev].id.clone();
        return (Some(id), false);
    }

    /// Shuffle the queue in place using a deterministic Fischer-Yates pass.
    ///
    /// After shuffling, the current index is reset to the first track.
    pub fn shuffle_queue(&mut self) {
        if self.tracks.len() <= 1 {
            return;
        }

        // Deterministic xorshift-based PRNG
        let mut state: u32 = 1;
        for t in &self.tracks {
            state ^= t.id.as_bytes()[0] as u32;
        }

        let mut indices: Vec<usize> = (0..self.tracks.len()).collect();
        let len = indices.len();
        let mut i = 0;
        while i < len {
            state ^= state << 13;
            state ^= state >> 17;
            state ^= state << 5;
            let j = (state as usize) % (len - i) + i;
            indices.swap(i, j);
            i += 1;
        }

        let mut new_tracks = Vec::with_capacity(self.tracks.len());
        for &idx in &indices {
            new_tracks.push(self.tracks[idx].clone());
        }
        self.tracks = new_tracks;

        // Reset current index to the first track after shuffling
        self.current_index = Some(0);
    }
}