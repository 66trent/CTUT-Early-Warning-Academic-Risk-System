# Kết quả mong đợi — HK2_2025 (theo tuần)

Dữ liệu mô phỏng, xem `README.md`. Mọi con số ở đây tính với 14 luật và ngưỡng mặc định của `docs/rules/08-business-rules-catalog.md`, mốc đánh giá là hết Chủ nhật của tuần.

## Cách kiểm

1. `tinh_ket_qua.py` tính 14 luật từ `bo-du-lieu` **chỉ theo lời đặc tả**, viết riêng bằng Python, không dùng mã của hệ thống. Đây là đối chiếu độc lập bằng chương trình, không phải tính tay.
2. `ket-qua-mong-doi.json`: đủ dấu hiệu của từng sinh viên × lớp học phần × tuần. `bang-doi-chieu.csv`: số liệu trung gian của 1/5 sinh viên ở 4 mốc (T tổng buổi, H buổi đã học, V vắng, D bài đến hạn, B bài bỏ, K buổi không học), để người đọc tự kiểm bằng tay.
3. Test so **đúng và đủ** từng dấu hiệu, thừa hay thiếu đều là lỗi:
   - `tests/integration/hk2-2025-acceptance.test.ts`: nhập đủ 5 lớp rồi đánh giá ở các mốc tuần.
   - `tests/integration/hk2-2025-replay.test.ts`: chạy lại từng tuần 1 → 19 như lệnh `npm run chay-lai`.
   - `tests/integration/moodle-sync-acceptance.test.ts`: đồng bộ thẳng từ Moodle cho cùng kết quả với đường 4 file.

Luật đổi: sửa `08` và `tinh_ket_qua.py` trước, tính lại, rồi mới sửa mã.

## Số sinh viên có dấu hiệu theo tuần

Mức của sinh viên = mức cao nhất trong các dấu hiệu tại đúng mốc đó. Trong hệ thống, một cảnh báo đã mở không tự đóng khi hết dấu hiệu, nên số cảnh báo đang mở bằng hoặc cao hơn bảng này.

| Tuần | Tới ngày | Sinh viên | Rất cao | Cao | Trung bình | Thấp | Tổng dấu hiệu |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | 11/01 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | 18/01 | 15 | 0 | 0 | 15 | 0 | 18 |
| 3 | 25/01 | 26 | 0 | 4 | 21 | 1 | 35 |
| 4 | 01/02 | 63 | 0 | 19 | 38 | 6 | 106 |
| 5 | 08/02 | 84 | 0 | 60 | 18 | 6 | 181 |
| 6 | 15/02 | 81 | 0 | 59 | 15 | 7 | 180 |
| 7 | 22/02 | 81 | 0 | 59 | 15 | 7 | 180 |
| 8 | 01/03 | 124 | 3 | 85 | 28 | 8 | 312 |
| 9 | 08/03 | 138 | 13 | 81 | 35 | 9 | 341 |
| 10 | 15/03 | 147 | 21 | 87 | 28 | 11 | 368 |
| 11 | 22/03 | 160 | 24 | 90 | 34 | 12 | 391 |
| 12 | 29/03 | 182 | 36 | 58 | 74 | 14 | 406 |
| 13 | 05/04 | 191 | 45 | 48 | 84 | 14 | 441 |
| 14 | 12/04 | 199 | 51 | 53 | 77 | 18 | 467 |
| 15 | 19/04 | 208 | 56 | 58 | 77 | 17 | 498 |
| 16 | 26/04 | 216 | 65 | 56 | 78 | 17 | 529 |
| 17 | 03/05 | 230 | 68 | 62 | 80 | 20 | 558 |
| 18 | 10/05 | 230 | 68 | 63 | 79 | 20 | 562 |
| 19 | 17/05 | 230 | 68 | 63 | 79 | 20 | 562 |

Tuần 6, 7 là nghỉ Tết: không có buổi học nên không phát sinh dấu hiệu mới. Tuần 18, 19 không còn buổi học và bài.

## Theo luật

| Luật | Tuần 6 | Tuần 10 | Tuần 15 | Tuần 19 |
|---|---:|---:|---:|---:|
| `ATT-01` | 47 | 104 | 160 | 180 |
| `ATT-03` | 4 | 17 | 36 | 46 |
| `ATT-04` | 8 | 14 | 16 | 25 |
| `ATT-05` | 59 | 83 | 20 | 0 |
| `LMS-02` | 3 | 9 | 5 | 12 |
| `LMS-04` | 0 | 1 | 5 | 8 |
| `LMS-05` | 13 | 42 | 70 | 87 |
| `LMS-06` | 7 | 11 | 18 | 17 |
| `LMS-07` | 0 | 1 | 20 | 34 |
| `LMS-08` | 0 | 0 | 0 | 2 |
| `ENG-01` | 8 | 11 | 21 | 18 |
| `ENG-02` | 10 | 29 | 48 | 43 |
| `ENG-03` | 6 | 3 | 3 | 3 |
| `COMB-01` | 15 | 43 | 76 | 87 |

## Theo lớp học phần (số sinh viên có dấu hiệu)

| Học phần | Tuần 6 | Tuần 10 | Tuần 15 | Tuần 19 |
|---|---:|---:|---:|---:|
| Mạng máy tính | 26 | 34 | 44 | 56 |
| Hệ điều hành | 18 | 34 | 49 | 52 |
| Phân tích và thiết kế HTTT | 11 | 26 | 37 | 38 |
| Trí tuệ nhân tạo | 15 | 26 | 41 | 44 |
| Phân tích CSDL lớn | 12 | 30 | 42 | 44 |

## Nhận xét cần nêu khi báo cáo

- **Luật báo rộng.** Hết tuần 15 có 208/326 sinh viên (64%) có dấu hiệu, trong khi chỉ khoảng 31% được gán nhãn có nguy cơ cuối kỳ. `ATT-01` bắt đầu báo mức Trung bình từ 2 buổi vắng trên 15 nên chiếm phần lớn. Không chỉnh dữ liệu hay ngưỡng cho đẹp số; đây là câu hỏi cho phần so sánh luật với học máy (Phase 19) và cần hỏi giảng viên hướng dẫn.
- **`ATT-05` về 0 ở cuối kỳ** là đúng: luật chỉ dự báo khi còn buổi học.
