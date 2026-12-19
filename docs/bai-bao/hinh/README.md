# Hình bài báo (B6, 2026-12-16)

Mỗi hình có `.png` (chèn vào Word) và `.tiff` (nộp kèm, LZW, ≥ 600 dpi). Nguồn ở `nguon/`; xuất lại: `node docs/bai-bao/hinh/nguon/xuat-hinh.mjs` (Playwright + Pillow, chạy ở gốc repo). Chữ trong hình: Times New Roman 7,5–9 pt ở kích thước in.

| Tệp | Khổ in | Chú thích đề xuất (đặt DƯỚI hình, đậm) |
|---|---|---|
| `hinh-1-kien-truc` | 17 cm (khung toàn trang) | **Hình 1. Kiến trúc và luồng dữ liệu của hệ thống.** ① nạp tệp hoặc đồng bộ chỉ đọc từ Moodle; ② đưa việc vào hàng đợi; ③ thông báo cho cố vấn học tập; ④ thao tác qua giao diện web. Ứng dụng web và worker dùng chung PostgreSQL |
| `hinh-2-danh-gia-vong-doi` | 17 cm | **Hình 2. (a) Trình tự một lần đánh giá theo mốc dữ liệu t; (b) vòng đời cảnh báo.** Cố vấn học tập đóng cảnh báo bằng “Đã bỏ qua” hoặc “Không còn hiệu lực” từ mọi trạng thái đang mở (kể cả Mở lại) |
| `hinh-3-chi-tiet-canh-bao` | thiết kế 8,5 cm (688 dpi); trong bài đặt **7,4 cm** (B8) | **Hình 3. Chi tiết một cảnh báo trên màn hình cố vấn học tập** (dữ liệu giả lập, mốc 20/11/2025; dấu hiệu điểm danh mở rộng để xem số liệu gốc) |
| `hinh-4-do-nhay` | thiết kế 8,4 cm; trong bài đặt **7,4 cm** (B8) | **Hình 4. Độ ổn định thứ hạng khi thay đổi trọng số** (a) Kendall τ-b so với trọng số gốc; (b) tỷ lệ giữ lại nhóm 10% điểm cao nhất |

Nguồn:
- `nguon/hinh-1-kien-truc.svg`, `nguon/hinh-2-danh-gia-vong-doi.svg` — vẽ tay (1 đơn vị = 1 pt).
- `nguon/hinh-3-chup.png` — chụp ứng dụng thật (Playwright, phóng 4×, giao diện sáng), cảnh báo của sinh viên giả lập `KHMT2411904`, tài khoản GV004, DB riêng `ewars_fig` (bộ chuẩn v4, CHỈ chạy 2 mốc 10/10 và 20/11 — trạng thái giữa kỳ). Chụp lại 2026-12-16: vì lần chạy dùng mốc quá khứ nên ứng dụng ghi "phát hiện lần đầu" = ngày chạy máy; trong DB riêng này đã đặt lại `alerts.first_detected_at` = mốc dữ liệu của lần chạy đầu tiên có dấu hiệu (đúng như khi vận hành thật theo lịch), hiện 10/10/2025.
- `nguon/hinh-4-do-nhay.svg` — sinh bằng `nguon/ve-hinh-4.mjs` từ `du-lieu/do-nhay-*.json` (đừng sửa tay). Màu: bảng phân loại mặc định đã kiểm mù màu; thêm 3 hình dấu (tròn / vuông / tam giác) để in đen trắng.

Lưu ý khi dàn trang: quy định tạp chí yêu cầu Shape → Picture (các tệp này đã là ảnh); tổng bảng + hình ≤ 10 (hiện 5 bảng + 4 hình).
