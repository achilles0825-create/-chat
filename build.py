# 依照 order.txt 的順序把 src 組回 index.html
from pathlib import Path
root = Path(__file__).parent
files = (root / "order.txt").read_text(encoding="utf-8").split()
(root / "index.html").write_bytes(b"".join((root / f).read_bytes() for f in files))
print("完成：index.html")
