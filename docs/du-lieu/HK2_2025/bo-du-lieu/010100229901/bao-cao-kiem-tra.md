# Báo cáo kiểm tra chéo — Phân tích cơ sở dữ liệu lớn

Mã lớp học phần: **010100229901** · Moodle 5.3 (Build: 20261005) · bộ ghép 1.0.0

## Nguồn

- Sao lưu: `docs\du-lieu\HK2_2025\tep-giang-vien\010100229901\sao-luu.mbz`
- Điểm danh: `docs\du-lieu\HK2_2025\tep-giang-vien\010100229901\diem-danh.xlsx`
- Sổ điểm: `docs\du-lieu\HK2_2025\tep-giang-vien\010100229901\so-diem.xlsx`
- Nhật ký: `docs\du-lieu\HK2_2025\tep-giang-vien\010100229901\nhat-ky.xlsx`
- Sao lưu lúc: 2026-12-22 16:25 · nhật ký phủ 2025-12-26 09:00 → 2026-12-22 16:25 (10169 sự kiện) · sổ điểm tải lúc 2026-12-22 16:25

## Đối chiếu số lượng

| Mục | Số |
|---|---:|
| Sinh viên trong file điểm danh | 62 |
| Dòng sổ điểm | 62 |
| Buổi trong sao lưu / cột buổi trong file điểm danh | 15 / 15 |
| Bài (trắc nghiệm + nộp bài) | 8 |
| Tài liệu | 15 |
| Nhóm | 0 |

MSSV lấy từ: cột mã trong file điểm danh; id Moodle trong nhật ký ghép bằng: cột mã trong file điểm danh.

## Cần xem (2)

### Có gia hạn cá nhân — nhật ký không ghi hạn mới nên KHÔNG ghi hạn riêng; nộp sau hạn chung sẽ bị tính trễ (hỏi giảng viên hạn mới rồi thêm tay vào han-rieng.csv)

Mã: `EXTENSION_GRANTED`

- KHDL2411914 – Đếm từ với MapReduce (cấp lúc 2026-02-12T23:59:00+07:00)

### Có nhật ký mà không có trong file điểm danh (thường là em đã bị hủy ghi danh) — thao tác của các em này bị bỏ

Mã: `LOG_WITHOUT_ATTENDANCE`

- id Moodle 356 – Tín Dương Bảo: 32 thao tác (có sự kiện hủy ghi danh)
- id Moodle 357 – Phát Nguyễn Minh: 67 thao tác (có sự kiện hủy ghi danh)

## Thông tin (1)

### Ô điểm danh có chữ nhưng không phải trạng thái (thường là buổi trước khi em ghi danh) — không tạo dòng

Mã: `ATTENDANCE_NOTES`

- "User enrolment starts ##.##.####": 1 ô
- "←": 1 ô

## Bộ dữ liệu chuẩn đã ghi

| File | Số dòng |
|---|---:|
| `lop-hoc-phan.csv` | 1 |
| `ghi-danh.csv` | 62 |
| `nhom.csv` | 0 |
| `buoi-hoc.csv` | 15 |
| `ky-hieu-diem-danh.csv` | 4 |
| `diem-danh-buoi.csv` | 928 |
| `bai.csv` | 8 |
| `han-rieng.csv` | 0 |
| `luot-trac-nghiem.csv` | 99 |
| `nop-bai.csv` | 258 |
| `diem-bai.csv` | 357 |
| `tai-lieu.csv` | 15 |
| `mo-tai-lieu.csv` | 753 |
| `truy-cap-ngay.csv` | 3120 |
