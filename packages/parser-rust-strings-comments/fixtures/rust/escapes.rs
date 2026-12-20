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

// Broken escapes with digits. The whole escape is replaced.
pub const BROKEN: &[&str] = &[
    "\x4 \xe9 hex",
    "\u{_1} \u{1234567} \u{41 \u0041 unicode",
    "not \u{d800} characters \u{110000} either",
];
pub const BROKEN_BYTE: &[u8] = b"\x4 caf\u{e9} visit";
pub const BROKEN_C: &std::ffi::CStr = c"\x4 \u{1234567} visit";

// Broken escapes with an unknown letter, or no digits. Only the backslash is replaced.
pub const NO_DIGITS: &[&str] = &[
    "a \question",
    "C:\users",
    "C:\ubuntu",
    "\xZ \u{} \u{zz} \400 word",
    "after \q\never",
];
pub const NO_DIGITS_BYTE: &[u8] = b"C:\users";
pub const NO_DIGITS_C: &std::ffi::CStr = c"C:\users";

// Char literals aren't checked, broken or not.
pub const CHARS: &[char] = &['\x4', '\q', '\u{zz}'];

pub const UNTERMINATED: &str = "ends in a tab\t and a backslash\