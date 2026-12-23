# Kiểm thử (cập nhật Phase 18, 2026-12-22)

Đối chiếu `docs/rules/02-code-quality.md`.

## Tự động

| Loại | Số lượng | Lệnh | Ghi chú |
|---|---|---|---|
| Unit + tích hợp (Vitest, PostgreSQL thật) | 512 test, 50 file | `npm test` | CI chạy mỗi PR |
| Nghiệm thu HK2_2025 (5 lớp học phần, 326 sinh viên mô phỏng) | 3 file | `hk2-2025-acceptance`, `hk2-2025-replay`, `moodle-sync-acceptance` | So đúng và đủ từng dấu hiệu với kết quả tính độc lập bằng Python (`docs/du-lieu/HK2_2025/`), trên 3 đường: nhập file (5 lớp, 4 mốc), chạy lại 19 tuần (5 lớp), đồng bộ Moodle (2 khóa × 14 sinh viên từ phản hồi đã ghi) |
| End-to-end (Playwright, trên máy) | 2 luồng | `npm run test:e2e` | (1) nạp 2 file 1 lần có dòng lỗi → tải file lỗi → sửa → nạp lại → hoàn tác; (2) Cố vấn học tập xác nhận + ghi can thiệp. Xanh trên image Docker production (2026-12-22) |
| Responsive + chế độ tối | 62 ảnh | `npm run screenshots` | 3 khổ (1440, 768, 390 px) × sáng; khổ desktop × tối; tự kiểm tràn ngang — **0 trang tràn**. Ảnh ở `docs/screenshots/` |

Phase 18 gỡ các test của bộ 12 luật và bộ dữ liệu v2–v4 (số test giảm từ 670 xuống 510, nay 512); chạy lại được ở tag `v1-do-an-3`.

## Độ phủ (dòng lệnh, đo lại 2026-12-22)

| Module | Đạt | Ngưỡng (`02`) |
|---|---|---|
| `modules/rule-engine` | **92,1%** | ≥ 90% |
| `modules/data-import` | **84,8%** | ≥ 80% |
| `modules/alerts` | 81,6% | ≥ 60% |
| `modules/admin` | 78,6% | ≥ 60% |
| `lib` | 68,8% | ≥ 60% |
| Toàn bộ | 84,5% | — |

Lệnh: `npm run test:coverage`.

## Test bắt buộc theo `02`

- Mỗi luật có test đặt tên theo mã luật (`tests/unit/rule-engine/*`).
- Chính sách thiếu dữ liệu FULL / PARTIAL / INSUFFICIENT và chống rò rỉ thời gian (`tests/unit/rule-engine/`).
- Cố vấn học tập A không xem được sinh viên của B (`authz-scope.test.ts`, `alerts.test.ts`).
- Mọi hàm `list*` trả object thuần (`expectPlain`).
