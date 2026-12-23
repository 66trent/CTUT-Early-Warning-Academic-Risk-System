"""Sinh danh sách sinh viên (họ tên GIẢ, mỗi em một họ tên) của 5 lớp sinh hoạt -> sinh-vien.csv.

Chạy: python integrations/moodle/cli/HK2_2025/tao_danh_sach.py (kết quả lặp lại được theo hạt giống).
Có danh sách lớp thật: thay sinh-vien.csv bằng danh sách thật (giữ đúng 5 cột), không commit.
Số thứ tự MSSV bắt đầu từ 901 để không trùng mã sinh viên thật.
"""
import csv
import random
import unicodedata
from pathlib import Path

CLASSES = {"CNTT2411": 72, "KTPM2411": 68, "HTTT2411": 64, "KHMT2411": 60, "KHDL2411": 62}
HO = (["Nguyễn"] * 8 + ["Trần"] * 4 + ["Lê"] * 3 + ["Phạm"] * 2 + ["Huỳnh"] * 2 + ["Võ"] * 2
      + "Phan Trương Đặng Bùi Đỗ Ngô Dương Lý Hồ Mai Lâm Châu Cao Tô Thái Quách Tăng Đinh".split())
DEM_NAM = "Văn|Minh|Hoàng|Quốc|Gia|Hữu|Đức|Thanh|Công|Tuấn|Trọng|Nhật|Phúc|Khánh|Hải|Chí|Thành|Bảo".split("|")
DEM_NU = "Thị|Ngọc|Thị Kim|Thị Mỹ|Thanh|Thị Ngọc|Kim|Bảo|Thị Thu|Hồng|Thị Thanh|Như|Phương|Thùy|Mỹ".split("|")
TEN_NAM = ("An Bình Duy Đạt Hào Hiếu Hùng Huy Khang Khoa Kiệt Lâm Lộc Long Luân Nam Nghĩa Nhân Phát Phong Phúc Quân "
           "Sang Tài Tâm Thắng Thiện Thịnh Tiến Toàn Trí Trung Tú Vinh Vũ Đăng Hậu Khôi Tín Triết").split()
TEN_NU = ("An Anh Châu Diễm Dung Duyên Giang Hà Hân Hiền Hương Lan Linh Loan Mai My Ngân Nghi Ngọc Nhi Nhung Như Oanh "
          "Quyên Quỳnh Tâm Thảo Thư Thúy Thy Tiên Trang Trâm Trinh Trúc Tuyền Uyên Vân Vy Yến").split()


def ascii_name(text: str) -> str:
    text = unicodedata.normalize("NFD", text.replace("đ", "d").replace("Đ", "D"))
    return "".join(c for c in text if unicodedata.category(c) != "Mn").lower().replace(" ", "")


def main() -> None:
    rng = random.Random(20260105)
    seen: set[str] = set()
    rows = []
    for class_id, size in CLASSES.items():
        for i in range(size):
            while True:
                male = rng.random() < 0.68
                name = " ".join([rng.choice(HO), rng.choice(DEM_NAM if male else DEM_NU),
                                 rng.choice(TEN_NAM if male else TEN_NU)])
                if name not in seen:
                    break
            seen.add(name)
            mssv = f"{class_id}{901 + i}"
            email = f"{ascii_name(name.split()[-1])}.{mssv.lower()}@student.ctuet.edu.vn"
            rows.append([mssv, name, email, class_id, "ACTIVE"])
    out = Path(__file__).with_name("sinh-vien.csv")
    with out.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["mssv", "ho_ten", "email", "ma_lop_sinh_hoat", "trang_thai_hoc_vu"])
        writer.writerows(rows)
    print(f"{out}: {len(rows)} sinh viên")


if __name__ == "__main__":
    main()
