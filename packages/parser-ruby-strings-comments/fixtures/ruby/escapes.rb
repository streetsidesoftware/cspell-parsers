# Single-quoted strings have two escapes. Any other backslash stays.
single = 'it\'s a back\\slash and a raw\ntab'

# Double-quoted strings.
quotes = "say \"hello\" now"
named = "bell\alert back\bspace tab\tstop new\nline"
more_named = "vertical\vtab form\ffeed carriage\return escape\end space\ssuit"
octal = "\101pple \60 \1012"
hex = "\x41pple \x9tab"
unicode = "caf\u00e9 visit"
code_points = "\u{48 65 6C 6C 6F} \u{1F600} smile"
control = "one\cxtwo\C-xthree\c?four"
meta = "one\M-xtwo\M-\C-xthree\c\M-xfour"
bytes = "caf\xc3\xa9 and caf\303\251"
invalid_bytes = "caf\xc3 and \xa9tudes"
unknown = "\quick \zebra"
broken = "\xZ \u12 word C:\users \u{41 \Music"
invalid_code_points = "\u{110000} \ud800 word"
continued = "when\
ever"

# An escaped "#" opens no hole, and each piece between holes has its own map.
escaped_hole = "price\t\#{amount} due"
holes = "one\ttwo #{single + "in\tner"} three\tfour #{hex}\nfive"

# Backtick commands.
command = `echo \`date\` one\ttwo #{hex} three\tfour`

# Heredocs.
interpolated = <<~TEXT
  one\ttwo \#{amount} #{hex} three\tfour
  when\
  ever caf\u00e9
TEXT

raw = <<~'RAW'
  it\'s raw\ntext, a back\\slash, caf\u00e9, and \#{amount}
RAW

# A string that ends in a backslash at the end of the file.
unfinished = "one\ttwo\