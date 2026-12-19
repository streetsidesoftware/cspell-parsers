const newline = "for\never";
const tab = 'the\train';
const quotes = 'it\'s \"quoted\" here';
const unicode = "caf\u00e9 visit";
const hex = "\x41live tree";
const codePoint = `\u{1F600} smile`;
const continuation = 'when\
ever';
const malformed = "\xZ \u12 word";
const template = `one\ntwo ${newline} three\tfour`;
const rawPath = String.raw`C:\new ${tab} \temp`;
const spacedRawPath = String.raw `C:\new`;
