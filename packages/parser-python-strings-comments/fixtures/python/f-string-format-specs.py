import datetime

value = 42
width = 8
d = [1, 2, 3]
today = datetime.date(2026, 1, 31)

hexadecimal = f"{value:#x} hex"
name = "other"  # note

triple = f"""
first {value:#x} line
second line
"""
after_triple = "after triple"

conversion = f"{value!r:#>10} converted"
nested_width = f"{value:{width}} nested width"
nested_alternate = f"{value:#{width}x} nested alternate"
nested_string = f"{value:{'#>'}{width}} nested string"
quote_in_triple = f"""{today:%d "of" %B} quoted"""
escaped_quote = f"{today:%d \"of\" %B} escaped"
walrus_lookalike = f"{value:=#10} equals"

# These colons don't start a format spec, so each "#" after them starts a real comment.
in_slice = f"{d[1:2]  # slice comment
} slice"
in_dict = f"{ {1: 2}[1]  # dict comment
} dict"
in_string = f"{'a:b'  # string comment
} string"
in_lambda = f"{(lambda n: n)(value)  # lambda comment
} lambda"

slice_then_spec = f"{d[1:2][0]:#x} slice spec"
dict_then_spec = f"{ {1: 2}[1]:#x} dict spec"
lambda_then_spec = f"{(lambda n: n)(value):#x} lambda spec"
comment_then_spec = f"{
    value  # before the spec
    :#x} after the comment"

done = "done"  # the end
