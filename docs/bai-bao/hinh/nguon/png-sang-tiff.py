"""PNG → TIFF 600 dpi (LZW, RGB) cho mọi hinh-*.png trong thư mục; Hình 3 lấy từ nguon/hinh-3-chup.png
và đặt dpi theo bề rộng cột 8,5 cm. Dùng: python png-sang-tiff.py <thư mục hình> <dpi>"""
import sys
from pathlib import Path

from PIL import Image

out = Path(sys.argv[1])
dpi = int(sys.argv[2])

# Hình 3: ảnh chụp 4×; bề rộng in 8,5 cm → dpi thực = px / (8,5 / 2,54).
shot = out / "nguon" / "hinh-3-chup.png"
if shot.exists():
    im = Image.open(shot).convert("RGB")
    real = round(im.width / (8.5 / 2.54))
    im.save(out / "hinh-3-chi-tiet-canh-bao.png", dpi=(real, real))
    im.save(out / "hinh-3-chi-tiet-canh-bao.tiff", dpi=(real, real), compression="tiff_lzw")
    print(f"hinh-3: {im.size}, {real} dpi khi in rộng 8,5 cm")

for png in sorted(out.glob("hinh-*.png")):
    if png.name.startswith("hinh-3"):
        continue
    im = Image.open(png).convert("RGB")
    im.save(png, dpi=(dpi, dpi))
    im.save(png.with_suffix(".tiff"), dpi=(dpi, dpi), compression="tiff_lzw")
    cm = im.width / dpi * 2.54
    print(f"{png.stem}: {im.size}, {dpi} dpi, rộng {cm:.1f} cm")
