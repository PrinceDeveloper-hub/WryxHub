//! Screen state enumeration

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Screen {
    Boot,
    Hub,
    Os,
}