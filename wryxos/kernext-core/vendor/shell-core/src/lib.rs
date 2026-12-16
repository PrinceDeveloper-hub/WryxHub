//! Minimal vendored subset of the KERNEXT `shell-core` crate.
//!
//! The WryxOS WASM core only needs the canonical branding constants. Keeping
//! them here makes the WASM build self-contained without modifying or depending
//! on the external `terminal/` project. Values are copied verbatim from
//! `terminal/crates/shell-core/src/lib.rs`.

/// Canonical application name used in configuration paths and executable names.
pub const SHELL_NAME: &str = "kernext";

/// Official product wordmark used in user-facing output.
pub const PRODUCT_NAME: &str = "KERNEXT";

/// Official product tagline.
pub const TAGLINE: &str = "The Next Core of Computing.";

/// Short statement of product values.
pub const VALUES: &str = "OPEN • POWERFUL • INDEPENDENT";

/// Official brand statement used next to the tagline.
pub const BRAND_STATEMENT: &str = "Independent. Native. Engineered.";

/// Supporting brand phrase used in the welcome message.
pub const MOTTO: &str = "Build. Execute. Innovate.";

/// Workspace version inherited from the original shell-core crate.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
