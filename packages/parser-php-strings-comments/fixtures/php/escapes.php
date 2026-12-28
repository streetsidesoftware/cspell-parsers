<?php

$single = 'it\'s a C:\\temp path, for\never \"quoted\" \x41';
$double = "She said \"hi\", it\'s fine";
$controls = "for\never the\train on\reset very\vast \e[31mred\e[0m form\feed";
$dollar = "costs \$five in C:\\temp";
$octal = "\101live \0 \1234";
$hex = "\x41live \x9tab \X42right";
$codePoint = "caf\u{e9} \u{1F600} smile";
$bytes = "caf\xc3\xa9 \303\251tudes \501";
$invalidBytes = "caf\xc3 bar \xa9 \xe2\x82";
$broken = "\u{zz} \u{} \u{41 word \u{110000}";
$unknown = "\quiet \xZed \u00e9 \{brace} \8";
$hole = "\tname: {$names["for\never"]} \{$name}\n";
$oldHole = "\tname: ${names['for\never']} \${name}\n";

$heredoc = <<<EOT
  She said \"hi\", it\'s \x41live
  costs \$five: {$names['for\never']}\tthen C:\\temp \
EOT;

$nowdoc = <<<'EOT'
  She said \"hi\", for\never \x41live \\ \u{e9}
EOT;

$unterminated = "ends in a\tbackslash \