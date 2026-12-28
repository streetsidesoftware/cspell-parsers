public class Escapes
{
    // Regular strings have backslash escapes.
    string quotes = "say \"hello\" it\'s a back\\slash";
    string simple = "bell\alert back\bspace escape\end form\feed new\nline carriage\return tab\tstop vertical\vtab";
    string nul = "one\0two";
    string hex = "\x0048ello \x9tab \x20ACuro";
    string unicode = "caf\u00e9 visit \U0001F600 smile \ud83d\ude00 pair \ud83d half \U00110000 past";

    // Broken escapes become U+FFFD: only the backslash, or the whole escape when it has too few digits.
    string broken = "\quick \xZebra C:\users \400 \u12 \U0001F60 C:\ubuntu word";

    char quote = '\'';
    char accent = '\u00e9';

    // Verbatim strings have no backslash escapes, only a doubled quote.
    string verbatim = @"""Hello"" she said, in C:\new\u00e9";

    // Interpolated strings also have doubled braces. Each piece between holes has its own map.
    string interpolated = $"one\ttwo {{braces}} \"{name + "in\tner"}\" three\tfour {{{count}}}";
    string verbatimInterpolated = $@"""{name}"" in {{braces}} C:\new";

    // Raw strings have no escapes.
    string raw = """one\ttwo ""pair"" {{braces}}""";

    // A string that ends in a backslash at the end of the file.
    string unfinished = "one\ttwo\