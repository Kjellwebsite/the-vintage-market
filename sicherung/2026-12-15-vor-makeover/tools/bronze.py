from pathlib import Path
p = Path(__file__).resolve().parent.parent / "src/rang3d.ts"
s = p.read_text()
alt = "[[0x8f5a30, 0xbd8550],"
assert alt in s
p.write_text(s.replace(alt, "[[0xa4683a, 0xd0965c],", 1))
print("ok")
