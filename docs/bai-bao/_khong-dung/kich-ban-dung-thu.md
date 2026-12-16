# Kịch bản dùng thử và kế hoạch phân tích phiếu khảo sát (B3)

> Bản nháp 1 (2026-12-16), đi kèm `phieu-khao-sat.md`. Người phụ trách buổi dùng thử = nhóm sinh viên. GVHD duyệt cả 2 tệp trước khi gửi.

## 1. Hình thức (đề xuất, chờ người dùng chốt)

| Phương án | Cách làm | Phần đo được | Đánh giá |
|---|---|---|---|
| **1. Thao tác trực tiếp (đề xuất)** | Mỗi chuyên gia ~20 phút trên máy của nhóm (app chạy localhost), nhóm ngồi cạnh nhưng không gợi ý; trả lời phiếu Google Forms ngay sau đó | A + B + C (SUS) | SUS chỉ có nghĩa khi người trả lời đã tự dùng hệ thống |
| 2. Xem video + ảnh chụp | Gửi link Form kèm video ~3 phút + 3 ảnh chi tiết cảnh báo | A + B, **bỏ C** | Nhanh, không cần hẹn; bài báo chỉ báo CVI + đọc hiểu cảnh báo |

Số chuyên gia: **ít nhất 6** (CVI có nghĩa), mục tiêu 8–10 — Cố vấn học tập / giảng viên Khoa CNTT. Ghi nhận ở bài báo: mẫu thuận tiện, cùng 1 khoa.

## 2. Chuẩn bị máy (trước buổi)

1. Docker đang chạy `postgres`, `redis`, `minio`, `mailhog`, `app`, `worker` (`docker compose --profile dev up -d --build app worker`; kiểm `docker ps` — bẫy #0, #39 HANDOFF).
2. Đưa dữ liệu về mốc giữa kỳ: `npm run demo:reset -- --yes --evaluate=1` (bộ demo v4, chỉ chạy mốc 10/10/2025 → lớp KTPM2411 có 11 cảnh báo "Mới").
3. Mở trình duyệt ở `/login`, để sẵn nút đăng nhập nhanh **Cố vấn học tập GV001 — KTPM2411**.
4. Kiểm nhanh: 3 cảnh báo dùng ở Phần B đúng như bảng dưới.

| Sinh viên | Mức | Dấu hiệu (mốc 10/10/2025) | Dùng ở |
|---|---|---|---|
| KTPM2411902 | Trung bình | ATT-01: vắng Logic học 3/30 tiết = đúng 10% | B1 |
| KTPM2411905 | Cao | LMS-01: không làm 2 bài trắc nghiệm Logic học đã quá hạn | B2 |
| KTPM2411910 | Rất cao | ATT-01 vắng PTTK 7/60 (11,7%) + LMS-03 không nộp 1 bài thực hành + COMB-01 | B3 |

Sau buổi dùng thử và **trước buổi bảo vệ**: chạy lại `npm run demo:reset -- --yes` (trạng thái chuẩn chưa đánh giá).

## 3. Trình tự một lượt (~20 phút / chuyên gia)

| Bước | Người phụ trách nói / làm | Thời gian |
|---|---|---|
| 0 | Giới thiệu mục đích (đọc đoạn "Lời mời"), mời đọc + tick đồng thuận, trả lời Phần 0 và Phần A trên Form | 10 phút |
| 1 | Bấm đăng nhập nhanh GV001. Nói: "Thầy/Cô là Cố vấn học tập lớp KTPM2411, hôm nay là 10/10/2025. Mời Thầy/Cô làm lần lượt 5 việc trên tờ hướng dẫn." Không giải thích thêm giao diện | — |
| 2 | Chuyên gia tự làm T1–T5; người phụ trách ghi bảng quan sát (mục 4) | 6–8 phút |
| 3 | Chuyên gia trả lời Phần B, C, D trên Form | 4 phút |
| 4 | Đăng xuất; ghi mã lượt (CG01, CG02…) vào bảng quan sát — KHÔNG ghi tên | — |

**Tờ hướng dẫn cho chuyên gia (in ra):**
- **T1.** Mở danh sách cảnh báo cần xử lý. Có bao nhiêu sinh viên ở mức Rất cao? *(đáp án: 3 — 903, 910, 913)*
- **T2.** Mở chi tiết cảnh báo của **KTPM2411910**. Đọc vì sao sinh viên bị cảnh báo.
- **T3.** Xác nhận cảnh báo của sinh viên **[người phụ trách ghi mã]** và ghi 1 can thiệp loại "Hẹn gặp".
- **T4.** Mở hồ sơ học tập của **KTPM2411902**. Tỷ lệ vắng học phần Logic học là bao nhiêu? *(đáp án: 10%)*
- **T5.** Mở chi tiết cảnh báo của **KTPM2411905**. Mức cảnh báo và lý do là gì?

**T3 không làm trên 3 sinh viên của Phần B.** Mỗi chuyên gia 1 sinh viên khác nhau trong 8 cảnh báo còn lại: 903 · 904 · 906 · 908 · 909 · 911 · 913 · 920 → đủ cho 8 chuyên gia không cần đặt lại dữ liệu; từ chuyên gia thứ 9 chạy lại bước 2 của mục 2. Xác nhận có ô "Gửi email cho sinh viên" mặc định bật — thư đi vào MailHog (dữ liệu giả), không ra ngoài.

## 4. Bảng quan sát của người phụ trách (không đưa vào Form)

| Mã lượt | T1 | T2 | T3 | T4 | T5 | Cần gợi ý ở bước nào | Ghi chú |
|---|---|---|---|---|---|---|---|
| CG01 | ✔/✖, giây | | | | | | |

Tỷ lệ hoàn thành nhiệm vụ không cần gợi ý → có thể báo kèm SUS ở mục Kết quả (thống kê mô tả).

## 5. Dựng Google Forms

- Mỗi "Phần" của `phieu-khao-sat.md` = 1 mục (section). Đ1 bắt buộc; chọn "Không đồng ý" → chuyển tới cuối Form.
- Phần A: mỗi luật 1 câu **lưới trắc nghiệm** hoặc thang tuyến tính 1–4, mô tả luật đặt ở phần mô tả câu; ô góp ý là câu trả lời ngắn không bắt buộc. Phần B4–B9, C: lưới trắc nghiệm 1–5 (bật "Yêu cầu 1 câu trả lời mỗi hàng").
- Cài đặt: **TẮT thu thập email**, TẮT "Giới hạn 1 câu trả lời" (cần đăng nhập Google), không hiện điểm. Kiểm soát trùng lặp bằng mã lượt CG01… (câu ngắn đầu Phần 0, người phụ trách điền).
- Không đưa đáp án B1–B3 vào Form.

## 6. Kế hoạch phân tích (B4)

Thống kê mô tả, không kiểm định (mẫu nhỏ). Ghi rõ N, ngày thu.

| Chỉ số | Cách tính | Ngưỡng diễn giải |
|---|---|---|
| I-CVI từng luật (A1–A12) | Số chuyên gia chấm 3 hoặc 4 ÷ N | ≥ 0,78 khi N ≥ 6 [Polit 2007 — kiểm lại khi có bản gốc]; N = 6 nghĩa là ≥ 5/6 |
| Kappa hiệu chỉnh (tùy chọn) | k* = (I-CVI − pc) / (1 − pc), pc = C(N, A) × 0,5^N, A = số chấm 3–4 | > 0,74 tốt |
| S-CVI/Ave | Trung bình I-CVI của 12 luật | ≥ 0,90 |
| S-CVI/UA | Tỷ lệ luật có I-CVI = 1 | tham khảo |
| A13, A14 | Như I-CVI, báo riêng | — |
| Đọc hiểu B1–B3 | % chuyên gia trả lời đúng mỗi câu và cả 3 câu | ≥ 80% (tiêu chí mục 6 kế hoạch) |
| Likert B4–B9 | Trung vị, % chọn 4–5 | B4 ≥ 80% đồng ý |
| SUS | (Σ câu lẻ (điểm − 1) + Σ câu chẵn (5 − điểm)) × 2,5 → 0–100 mỗi người; báo trung bình, độ lệch chuẩn, trung vị | mốc 68 [Bangor 2008]; mục tiêu ≥ 75 |
| Câu mở A15, B10, D1 | Gom chủ đề, đếm số người nêu | Luật I-CVI < 0,78 → bàn ở Thảo luận + đề xuất sửa ngưỡng |

Kết quả → Bảng 4 bài báo: cột Luật · I-CVI · Góp ý chính; dòng cuối S-CVI/Ave, S-CVI/UA; khối dưới: đọc hiểu, Likert, SUS. Báo trung thực kể cả khi dưới ngưỡng.

## 7. Câu dùng cho mục 2.7 bài báo (nháp)

"Bộ luật được thẩm định nội dung bởi N Cố vấn học tập và giảng viên Khoa Công nghệ thông tin (mẫu thuận tiện), chấm mức phù hợp của từng luật trên thang 4 mức; chỉ số hiệu lực nội dung cấp luật (I-CVI) và cấp bộ luật (S-CVI/Ave) được tính theo Polit và cộng sự [n]. Sau khi tự thao tác 5 nhiệm vụ trên hệ thống với dữ liệu giả lập, người tham gia trả lời 3 câu đọc hiểu cảnh báo, 6 câu Likert 5 mức và thang SUS [n]. Phiếu ẩn danh, có đồng thuận tham gia."
