// Each kind of escape, in each form of string that has it.

pub const PLAIN: &[&str] = &[
    "for\never",
    "the\train\r",
    "she said \"hi\" and it\'s quoted",
    "back\\slash and nul\0",
    "\x41live\x7F",
    "caf\u{e9} visit",
    "\u{1F600} smile",
    "\u{1_F6__00_} underscores",
    "when\
        ever",
    "blank \

        lines",
];

pub const BYTE: &[&[u8]] = &[
    b"for\never",
    b"she said \"hi\"",
    b"\x41live",
    b"caf\xc3\xa9 visit",
    b"\xc3\xa9tudes",
    b"incomplete \xc3 byte",
    b"when\
        ever",
    b"caf\xc3\
        \xa9 split",
];

pub const C: &[&std::ffi::CStr] = &[
    c"for\never",
    c"she said \"hi\"",
    c"\x41live",
    c"caf\xc3\xa9 visit",
    c"\xc3\xa9tudes",
    c"incomplete \xc3 byte",
    c"caf\u{e9} visit",
    c"when\
        ever",
];

// Raw strings have no escapes.
pub const RAW: &str = r"for\never \x41live";
pub const BYTE_RAW: &[u8] = br"for\never \x41live";
pub const C_RAW: &std::ffi::CStr = cr#"for\never \x41live \"hi\""#;

// Malformed escapes stay as they are.
pub const MALFORMED: &[&str] = &[
    "\q \xZ \x4 \xe9 hex",
    "\u{} \u{_1} \u{1234567} \u{41 \u0041 unicode",
    "after \q\never",
];
pub const MALFORMED_BYTE: &[u8] = b"caf\u{e9} visit";

// Well-formed, but no such character exists.
pub const IMPOSSIBLE: &str = "not \u{d800} characters \u{110000} either";

pub const UNTERMINATED: &str = "ends in a tab\t and a backslash\