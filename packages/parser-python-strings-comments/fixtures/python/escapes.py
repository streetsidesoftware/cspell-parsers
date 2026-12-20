value = 42

simple = "quote \" apostrophe \' backslash \\ end"
control = "\aalert\bback\fform\nnew\rreturn\ttab\vvertical"
octal = "\101pple \0null"
hexadecimal = "caf\xe9 \x41pple"
short_unicode = "caf\u00e9"
long_unicode = "\U0001f600 caf\U000000e9"
surrogates = "\ud83d\ude00 surrogates"
characters_not_bytes = "caf\xc3\xa9"
unknown = "\query \8 \."
named = "caf\N{LATIN SMALL LETTER E WITH ACUTE} \N{bullet}"
named_turkish = "\N{LATIN CAPITAL LETTER I WITH DOT ABOVE}stanbul"
named_but_not_listed = "\N{GRINNING FACE}"
joined = "sepa\
rated"

bytes_utf8 = b"\xc3\xa9tudes caf\303\251"
bytes_invalid = b"caf\xc3 \xa9tudes"
bytes_only = b"\u00e9 \N{BULLET} \x41pple"

raw = r"caf\u00e9 {{x}}"
raw_bytes = rb"caf\xc3\xa9"

braces = f"{{literal}} {value} caf\u00e9"
plain_braces = "{{literal}}"
raw_braces = rf"\d{{3}} caf\u00e9"
backslash_hole = f"\{value} after"
raw_backslash_hole = rf"\{value} after"
named_in_f_string = f"\N{BULLET} item {value}"

triple = """caf\u00e9
\"quoted\" sepa\
rated"""
