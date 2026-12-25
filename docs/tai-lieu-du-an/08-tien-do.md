# 8. Tiến độ và việc còn lại

[← Chương 7](07-nghien-cuu.md) · [Mục lục](README.md) · [Chương 9 →](09-hoi-dap.md)

Cập nhật: 23/12/2026.

## 8.1. Đã đi qua những gì

Dự án chia thành các **phase** (giai đoạn nhỏ). Mỗi phase xong phải chạy được, có kiểm thử, có ghi lại.

| Phase | Nội dung | Ghi chú |
|---|---|---|
| 0–2 | Dựng nền: Docker, đăng nhập, khoa, lớp, học kỳ | |
| 3–4 | Nhập dữ liệu, bộ luật đầu tiên | |
| 5–7 | Cảnh báo, màn hình cố vấn và sinh viên, vận hành | |
| 8–9 | Chỉnh theo dữ liệu thực tế của trường, làm lại giao diện | |
| 10 | Kết nối Moodle | Trang này làm lại ở phase 18b (23/12/2026): tự nhận lớp, tự nhập |
| 11–12 | Làm mới giao diện, cố vấn gửi email cho sinh viên | Hết chặng Đồ án 3, mốc `v1-do-an-3` |
| 13 | Dọn dẹp, viết lại bộ luật cho nghiên cứu | Bắt đầu chặng nghiên cứu |
| 14 | Lưu dữ liệu theo từng buổi, từng bài, từng ngày | |
| 15 | Lệnh ghép 4 file của giảng viên | |
| 16 | Lệnh chạy lại theo tuần | |
| 17 | Cài 14 luật mới | |
| 18 | Bộ dữ liệu mô phỏng 5 lớp, bỏ hẳn bộ luật cũ | Vừa xong |
| **19** | **Công cụ nghiên cứu** | **Việc tiếp theo** |

Có 545 bài kiểm thử tự động. Kết quả của 14 luật được đối chiếu với một chương trình Python viết độc lập, khớp 100% ở cả 19 tuần.

## 8.2. Việc tiếp theo: Phase 19

| Việc | Đầu ra |
|---|---|
| Xuất dấu hiệu theo tuần, chỉ dùng mã giả | Bảng để cho học máy học |
| Tính đáp án Đ1–Đ3 | Cột nhãn của bảng trên |
| Bảng chỉ số | Độ nhạy, độ chính xác, báo trước mấy tuần, khoảng tin cậy |
| Bảng chất lượng dữ liệu | Bao nhiêu buổi quên điểm danh, khóa nào ít bài |
| Sổ tay Python mẫu | Người mới chạy được từng bước |

Phase này xong khi chạy trọn được chuỗi **ghép → chạy lại → xuất → chấm** trên dữ liệu mô phỏng.

## 8.3. Lịch dự kiến

| Thời gian | Việc |
|---|---|
| Từ nay đến khi học kỳ 2 bắt đầu | Phase 19, học kiến thức học máy, chuẩn bị hướng dẫn cho giảng viên |
| Trong học kỳ 2, 2026–2027 (khoảng tháng 1–4/2027) | Các lớp học bình thường, nhóm chỉ thu dữ liệu. Sau 2–3 tuần xin thử file của một lớp để bắt lỗi sớm |
| Cuối học kỳ | Nhận 4 file mỗi lớp, ghép, chạy lại |
| Sau đó | Huấn luyện, so sánh, viết báo cáo |

## 8.4. Đang chờ người khác trả lời

Những câu này nhóm **không tự quyết được**:

| Câu hỏi | Hỏi ai | Ảnh hưởng |
|---|---|---|
| Ngưỡng 50% của Đ2 có hợp lý không, bài không nộp có tính 0 không? | Giảng viên hướng dẫn | Đáp án sai thì mọi so sánh đều sai |
| "3 tuần cuối" của Đ3 tính theo tuần có dạy hay tuần trên lịch? | Giảng viên hướng dẫn | Tỷ lệ em có vấn đề đổi từ 29,9% tới 34,9% |
| Báo hai con số (a) và (b) như chương 7 có được không? | Giảng viên hướng dẫn | Cách trình bày kết quả |
| Bộ luật đang báo rộng, chỉnh ngưỡng theo hướng nào? | Giảng viên hướng dẫn | Bước L1 |
| Moodle của trường cài phần mở rộng Điểm danh bản nào? (Đã biết: Moodle 4.1.22+, tiếng Việt) | Giảng viên hoặc quản trị Moodle | Hướng dẫn tải file, lệnh ghép |
| Danh sách lớp thật khi nào có? | Nhà trường | Nhập sinh viên trước khi nhập dữ liệu |
| Dữ liệu thật đặt ở máy nào, ai giữ bảng ghép mã? | Cả nhóm và giảng viên hướng dẫn | Bảo vệ dữ liệu cá nhân |

## 8.5. Người mới bắt đầu từ đâu

Gợi ý, nhóm tự điều chỉnh:

1. **Cài hệ thống** theo [hướng dẫn](../huong-dan-cai-dat.md) và làm bài thực hành ở chương 5.
2. **Đọc chương 4 và chương 7**, tự tính tay thêm 2 sinh viên trong `bang-doi-chieu.csv`.
3. **Chạy thử** quy trình ở mục 7.7.
4. Chọn một hướng để đi sâu:

| Hướng | Hợp với người | Việc đầu tiên |
|---|---|---|
| Học máy và số liệu | Thích Python, thống kê | Học Kaggle Learn, sau đó tập trên `bo-du-lieu` |
| Dữ liệu và quy trình | Cẩn thận, thích kiểm tra | Tự tải 4 file từ Moodle của nhóm, chạy lệnh ghép, đọc báo cáo kiểm tra |
| Viết và trình bày | Thích đọc, viết | Tìm nghiên cứu đã công bố làm căn cứ cho các luật đang ghi "nhóm đề xuất" |
| Phần mềm | Biết hoặc muốn học lập trình web | Đọc chương 6, chạy test, sửa một câu chữ nhỏ và mở pull request đầu tiên |

Việc "tìm căn cứ cho luật" rất cần và người mới làm được ngay: 10 trong 14 luật hiện ghi căn cứ là "Nhóm đề xuất" và chưa có tài liệu nghiên cứu nào dẫn kèm.

[← Chương 7](07-nghien-cuu.md) · [Mục lục](README.md) · [Chương 9: Hỏi đáp →](09-hoi-dap.md)
