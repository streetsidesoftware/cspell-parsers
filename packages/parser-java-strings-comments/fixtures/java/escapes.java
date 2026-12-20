public class Escapes {
    String newline = "for\never";
    String tab = "the\train";
    String otherSimple = "a\bb\sc\fd\re";
    String quotes = "it\'s \"quoted\" here";
    String backslash = "C:\\new\\temp";
    char quote = '\'';
    char tabChar = '\t';

    String octal = "\101live \60 \0end \377";
    String octalStops = "\400 \378";

    String unicode = "caf\u00e9 visit";
    String manyU = "caf\uuu00E9 visit";
    String surrogatePair = "\ud83d\ude00 smile";
    String halfPair = "smile \ud83d visit";
    String notUnicode = "caf\\u00e9 visit";
    String unicodeBackslash = "for\u005cnever \u005c" \u005c\u005c \u005c\u006e";

    String malformed = "\quit \u12 word";

    String textBlock = """
        caf\u00e9 \"""quoted\""" and a \
        joined line,\n
        keeps trailing space\s
        """;

    String unterminated = "the end\