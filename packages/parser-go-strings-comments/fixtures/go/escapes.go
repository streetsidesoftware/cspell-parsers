package main

var simple = "bell\aback\bform\ffor\never\rthe\train\vtab"
var quotes = "she said \"hi\" and \\left"
var octal = "\101live tree"
var octalTakesThreeDigits = "\1012 trees"
var hex = "\x41live tree"
var unicode = "caf\u00e9 visit"
var longUnicode = "\U0001F600 smile"
var utf8Bytes = "caf\xc3\xa9 \303\251 visit"

var newline = '\n'
var quote = '\''
var backslash = '\\'
var letter = '\u00e9'

var unknown = "\question \'quoted\'"
var tooShort = "\x4 \12 \u12 \U0001F60 word"
var outOfRange = "\400 \ud83d \U00110000 word"
var brokenLine = "when\
ever"
var raw = `for\never \u00e9`
var unterminated = "the end\