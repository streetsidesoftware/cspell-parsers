#include "parsers\new\table.h"
const char *newline = "for\never";
const char *tab = "the\train";
const char *quotes = "it\'s \"quoted\" here";
const char *backslash = "back\\slash";
const char *question = "what\?";
const char *controls = "alarm\abell \bspace \form \vertical \rreturn \e[1mbold";
const char quote = '\'';
const char lineFeed = '\n';
const char *octal = "\101live tree \0word \1234 digits";
const char *octalBraces = "\o{101}live tree";
const char *hex = "\x48i there \x1b[0m reset";
const char *hexBraces = "\x{41}bout time";
const char *unicode = "caf\u00e9 visit";
const char *unicodeBraces = "caf\u{e9} visit";
const char *longUnicode = "\U0001F600 smile";
const char *named = "caf\N{LATIN SMALL LETTER E WITH ACUTE} visit";
const char *bytes = "caf\xc3\xa9 and \303\251 visit";
const char *incompleteBytes = "caf\xc3 visit";
const wchar_t *wide = L"caf\xe9 visit";
const char16_t *surrogates = u"\xD83D\xDE00 smile";
const char *continuation = "when\
ever";
const char *spaceBeforeBreak = "when\  
ever";
const char *malformed = "\xZ \u12 \U0001F60 \u{} \o{9} \N{e} \d word";
const char *brokenPath = "pictures\users\xylophone";
const char *unclosed = "\x{41 \u{e9 \o{101 word";
const char *notCharacters = "\ud800 \U00110000 word";
const char *raw = R"(for\never \u00e9)";
const char *prefixed = u8"for\never";
