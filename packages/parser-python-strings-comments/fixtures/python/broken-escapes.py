too_few_digits = "a \x4 word \u12 \U0001f60 end"
too_large = "a \U00110000 word"
no_digits = "C:\users \xZ \u{zz}"
no_name = "\Nope \N{} end"
in_f_string = f"C:\users {no_digits} \x4 end"
in_bytes = b"\x4 \xZ caf\xc3\xa9"

# Python allows these, so they aren't broken.
unknown = "\question \8"
not_escapes_in_bytes = b"C:\users \Nope \u12"
raw = r"C:\users \x4"
