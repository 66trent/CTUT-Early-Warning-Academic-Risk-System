# B1 — Số liệu đo lại cho bài báo (8.3)

> Đo ngày **2026-12-16** trên nhánh `phase-12` (commit `665bf6f` + 2 thay đổi chưa commit: `src/db/seeds/base-seed.ts`, `src/modules/data-import/services/moodle-sync.service.ts` — tạo tài khoản hệ thống Moodle). Thay cho số liệu cũ trong báo cáo đồ án (415 test, độ phủ 24/10, hiệu năng 19/10).
> Máy đo: AMD Ryzen 7 8745H, RAM 15,3 GB, Windows 11; Node 22.23.1; PostgreSQL 16.14 trong Docker. Mọi dữ liệu là **giả lập**, không có dữ liệu cá nhân thật.

## 1. Kiểm thử tự động (RQ1)

| Chỉ số | Giá trị | Ghi chú |
|---|---|---|
| Ca kiểm thử | **501 / 501 đạt**, 46 tệp, 0 bỏ qua | `npm test` (Vitest), 119 giây. Trước: 415 test / 36 tệp (24/10) |
| — Đơn vị (hàm thuần, không DB) | 302 ca, 25 tệp | |
| — Tích hợp (PostgreSQL thật) | 199 ca, 21 tệp | gồm nghiệm thu bộ v4, đồng bộ Moodle (máy chủ giả), phân quyền |
| Ca kiểm thử nêu mã luật | 83 ca | ATT-01 17 · ATT-02 9 · LMS-01 8 · LMS-02 5 · LMS-03 8 · LMS-04 7 · ACA-01 7 · ACA-02 7 · ACA-03 5 · ACA-04 5 · COMB-01 7 · COMB-02 7 (1 ca có thể nêu nhiều luật) |
| Chính sách thiếu dữ liệu | 7 ca | thiếu 0/1/2/3 nhóm → FULL / PARTIAL / PARTIAL / INSUFFICIENT; môn không dùng LMS không tính là thiếu |
| Chống rò rỉ thời gian | 1 ca + 4 ca bài LMS đến hạn | thêm điểm danh, lượt làm bài, bài nộp, kết quả học phần phát sinh sau mốc → dấu hiệu và điểm rủi ro giữ nguyên |

### Độ phủ dòng lệnh (`vitest --coverage`, v8)

| Phạm vi | Dòng | Nhánh | Ngưỡng `02` |
|---|---|---|---|
| `rule-engine/evaluator` (12 luật + điểm rủi ro, hàm thuần) | **100%** (405 dòng) | 93,2% | — |
| `modules/rule-engine` | 92,5% | 80,0% | ≥ 90% |
| `modules/data-import` | 87,8% | 72,6% | ≥ 80% |
| `modules/alerts` | 84,4% | 73,6% | ≥ 60% |
| `modules/admin` | 79,3% | 76,0% | ≥ 60% |
| `lib` | 70,6% | 67,4% | ≥ 60% |
| Toàn bộ | 86,0% | 74,1% | — |

## 2. Nghiệm thu bộ dữ liệu chuẩn v4 (RQ1)

Bộ dữ liệu: 6 lớp, **110 sinh viên giả lập**, 13 học phần, 3 học kỳ (`HK2_2024`, `HK3_2024`, `HK1_2025`); **9 đợt nhập, 135 tệp, 3.048 dòng**, 0 dòng lỗi (đúng mong đợi). Kết quả mong đợi tính TAY trước theo đặc tả (`docs/demo-data/KET_QUA_MONG_DOI.md`); test so khớp **toàn bộ** tập dấu hiệu của 110 sinh viên — thừa hay thiếu 1 dấu hiệu đều là lỗi. Kết quả: **khớp 100%** ở cả 3 mốc.

| Mốc dữ liệu | Dấu hiệu | SV có dấu hiệu | Cảnh báo (tích lũy) | Theo luật | Theo mức |
|---|---|---|---|---|---|
| Chạy 1 — 10/10/2025 (giữa kỳ) | 52 | 32 | 32 | ATT-01 16 · ATT-02 4 · LMS-01 9 · LMS-02 3 · LMS-03 8 · LMS-04 4 · COMB-01 4 · COMB-02 4 | Thấp 4 · TB 22 · Cao 15 · Rất cao 11 |
| Chạy 2 — 20/11/2025 | 44 | 31 | 40 | ATT-01 10 · LMS-01 7 · LMS-02 2 · LMS-03 11 · LMS-04 4 · ACA-01 5 · COMB-01 4 · COMB-02 1 | Thấp 4 · TB 20 · Cao 13 · Rất cao 7 |
| Chạy 3 — chốt 31/12/2025 | 42 | 17 | 50 | ACA-01 14 · ACA-02 12 · ACA-03 13 · ACA-04 3 | TB 2 · Cao 33 · Rất cao 7 |

- **Đủ 12/12 luật** được kích hoạt ít nhất 1 lần qua 3 mốc.
- **11 ca biên đúng ngưỡng** (vắng đúng 10%, 15%, 20%; tăng vắng đúng ngưỡng; trắc nghiệm đúng 50%; tín chỉ rớt đúng 25%, 50%; ĐTB đúng 2,0, 1,0, 0,8; ĐTB giảm đúng 1,0) + 1 ca quy đổi A = 3,8 làm đổi kết quả.
- **~30 ca "phải không cảnh báo"** ghi rõ trong tệp mong đợi (dưới ngưỡng, chưa tới hạn, dữ liệu ngoài cửa sổ 14 ngày, sinh viên đối chứng…).
- Thông báo cho Cố vấn học tập: chạy 1: 32 trong ứng dụng / 30 email (mức Thấp không gửi email); chạy 2: 12 / 12 (có thao tác vòng đời); chạy 3: 11 / 11. Chạy lại cùng mốc: không tạo thêm cảnh báo, không gửi lại.
- Mức đủ dữ liệu: có đủ 3 mức Đủ / Một phần / Chưa đủ; sinh viên bảo lưu, đình chỉ, buộc thôi học không được đánh giá.
- 7 tệp minh họa lỗi nhập báo đúng loại lỗi.

## 3. Hiệu năng quy mô toàn trường (RQ4)

Dữ liệu giả `ewars_perf` (`perf:seed`, PRNG có hạt cố định): **5.000 sinh viên**, 100 lớp, 50 Cố vấn học tập, 40 học phần, 2 học kỳ. Học kỳ đo: 25.000 lượt đăng ký học phần, 50.000 dòng điểm danh (2 ngày chốt), 2.000 bài trắc nghiệm (~91.400 lượt làm), **1.000 bài thực hành / 50.000 dòng trạng thái nộp** (bổ sung 2026-12-16 — trước đây dữ liệu đo không có bài thực hành nên LMS-03/04 không được thử); học kỳ trước 10.000 kết quả học phần (có học lại). Mốc dữ liệu 10/10/2026 (giữa kỳ → nhóm ACA-01…04 chưa có kết quả học kỳ này, không xét; 8/12 luật kích hoạt).

Đo 3 lần (`perf:measure`), báo **trung vị** (min–max):

| Lần chạy đánh giá | Sinh viên | Dấu hiệu | Cảnh báo mới / cập nhật | Thời gian | Bộ nhớ heap cao nhất |
|---|---|---|---|---|---|
| Cả học kỳ — lần đầu (tạo cảnh báo) | 5.000 | 25.475 | 4.764 / 0 | **29,2 giây** (27,8–29,8) | ≤ 214 MB |
| Cả học kỳ — chạy lại (cập nhật) | 5.000 | 25.475 | 0 / 4.764 | 16,4 giây (16,2–18,3) | ≤ 221 MB |
| Theo 1 học phần | 650 | 652 | 0 / 353 | 2,8 giây (2,5–2,9) | ≤ 221 MB |

Dấu hiệu theo luật (lần đầu): ATT-01 8.494 · ATT-02 2.178 · LMS-01 6.707 · LMS-02 868 · LMS-03 2.567 · LMS-04 185 · COMB-01 4.441 · COMB-02 35. Mức đủ dữ liệu: 5.000 FULL. Cảnh báo theo mức: Thấp 7 · TB 2.416 · Cao 183 · Rất cao 2.158. Dữ liệu giả cố ý có tỷ lệ bất thường rất cao (95% sinh viên có cảnh báo) → số đo là **cận trên**, không phản ánh tỷ lệ rủi ro thật.

Truy vấn màn hình (trung vị của 3 lần đo; mỗi lần đo = trung vị 5 lần sau 1 lần làm nóng):

| Màn hình | ms |
|---|---|
| Danh sách cảnh báo Admin (trang 1, 20 dòng) / lọc 1 khoa | 21 / 14 |
| Cảnh báo cần xử lý của 1 Cố vấn học tập | 11 |
| Chi tiết 1 cảnh báo | 16 |
| Hồ sơ học tập 1 sinh viên | 8 |
| Tổng quan Admin toàn trường / 1 khoa | 87 / 64 |
| Tổng quan Cố vấn học tập (số liệu chung / lớp, sinh viên cần chú ý) | 54 / 3 |
| Tìm sinh viên / tìm nhanh Ctrl+K | 10 / 21 |
| Chậm nhất | **87 ms** (< 300 ms theo `05`) |

So với lần đo 19/10 (27,1 giây, 21.835 dấu hiệu, không có bài thực hành): thời gian tăng ~8% do thêm 50.000 dòng bài thực hành và 3.640 dấu hiệu.

## 4. Câu dùng được trong bài (nháp, số đã khớp lần đo này)

- "Bộ kiểm thử gồm 501 ca (302 ca đơn vị, 199 ca tích hợp trên PostgreSQL), đạt 100%; mã nguồn bộ đánh giá luật được phủ 100% dòng lệnh và 93,2% nhánh."
- "Trên bộ dữ liệu chuẩn 110 sinh viên, 3.048 dòng, kết quả của hệ thống khớp hoàn toàn với 138 dấu hiệu tính tay ở 3 mốc dữ liệu (52, 44, 42), bao gồm 11 ca đúng ngưỡng biên."
- "Một lần đánh giá toàn học kỳ cho 5.000 sinh viên mất 29,2 giây (trung vị 3 lần), bộ nhớ dưới 225 MB; mọi màn hình truy vấn dưới 90 ms."

## 5. Cách đo lại

```bash
npx vitest run --coverage --coverage.reporter=json-summary --reporter=json --outputFile.json=<tệp>
# DB _perf: migration:run → perf:seed (tự bổ sung bài thực hành nếu dữ liệu cũ chưa có) → perf:measure ×3
DATABASE_URL=…/ewars_perf npm run migration:run
DATABASE_URL=…/ewars_perf npm run perf:seed
DATABASE_URL=…/ewars_perf npm run perf:measure
```

Thay đổi code kèm theo lần đo: `scripts/perf-seed.ts` thêm `seedAssignments` (2 bài thực hành / lớp học phần; đúng hạn ~88%, trễ ~6%, không nộp ~6%; sinh viên "rủi ro" 15% có tỷ lệ cao hơn). DB `ewars_perf` đã chạy thêm 7 migration (Phase 8f → 12).
