# B5 — Phân tích độ nhạy trọng số điểm rủi ro (RQ4, mục 8.2)

> Đo ngày **2026-12-16**, nhánh `phase-12` (commit `665bf6f` + thay đổi chưa commit như `so-lieu-do-lai.md`). Mọi dữ liệu là **giả lập**.
> Script: `scripts/weight-sensitivity.ts` (`npm run sensitivity -- --as-of=YYYY-MM-DD --out=…`). Kết quả thô: `hinh/du-lieu/do-nhay-*.json`. Hình 4: `hinh/hinh-4-do-nhay.{png,tiff}`.

## 1. Cách làm

- **Chỉ đọc DB** (phiên `READ ONLY`). Lấy `risk_score_logs` của 1 lần đánh giá toàn học kỳ; tính lại điểm từ giá trị chuẩn hóa từng nhóm đã lưu (`componentsUsed`) theo đúng công thức (1)–(3) — không chạy lại luật. Kiểm: tính lại với trọng số gốc **trùng khớp điểm đã lưu** (lệch tối đa 0) ở cả 3 tập.
- **Kịch bản trọng số** (điểm danh / LMS / học lực): lưới ±0,1 quanh gốc 0,4 / 0,3 / 0,3, tổng = 1, mỗi trọng số trong [0,2; 0,5] → 6 phương án; thêm phương án bằng nhau (⅓ mỗi nhóm). Tổng 7.
- **Chỉ số so với trọng số gốc:**
  - Kendall τ-b giữa thứ hạng theo điểm (τ-b vì có nhiều điểm bằng nhau).
  - τ-b của **thứ tự ưu tiên thật** trên màn hình cố vấn học tập: mức cảnh báo giảm dần, rồi điểm giảm dần (mức = mức cao nhất của các dấu hiệu trong chính lần chạy đó).
  - Số sinh viên giữ nguyên trong nhóm 10% và 20% điểm cao nhất (hòa tách theo mã sinh viên).
  - Số sinh viên đổi mức đủ dữ liệu; τ-b riêng nhóm `PARTIAL`; độ lệch điểm lớn nhất.
- **3 tập dữ liệu:**
  - Bộ chuẩn v4, mốc 10/10/2025 và 20/11/2025 — 110 sinh viên, 107 được đánh giá (3 bảo lưu / đình chỉ / thôi học), 106 có điểm (94 `FULL`, 12 `PARTIAL`, 1 `INSUFFICIENT`). Dựng lại ở DB riêng `ewars_sens` bằng `demo:reset -- --yes --evaluate=2` (khớp mong đợi: 32 rồi thêm 8 cảnh báo) — DB demo chính không bị đụng.
  - `ewars_perf` — 5.000 sinh viên sinh ngẫu nhiên, mốc 10/10/2026, tất cả `FULL` (lần đo của B1).

## 2. Kết quả

| Trọng số | τ-b điểm: v4 10/10 · v4 20/11 · 5.000 SV | τ-b ưu tiên: v4 10/10 · 20/11 · 5.000 | Giữ nhóm 10% đầu: v4 10/10 · 20/11 · 5.000 | Giữ nhóm 20% đầu: 5.000 |
|---|---|---|---|---|
| 0,3 / 0,3 / 0,4 | 0,979 · 0,912 · 0,925 | 0,992 · 0,953 · 0,976 | 11/11 · 10/11 · 409/500 (81,8%) | 944/1000 |
| 0,3 / 0,4 / 0,3 | 0,966 · 0,900 · 0,929 | 0,995 · 0,959 · 0,973 | 9/11 · 10/11 · 473/500 | 981/1000 |
| 0,4 / 0,2 / 0,4 | 0,938 · 0,956 · 0,954 | 0,989 · 0,990 · 0,985 | 10/11 · 11/11 · 459/500 | 967/1000 |
| 0,4 / 0,4 / 0,2 | 0,980 · 0,965 · 0,930 | 0,992 · 0,993 · 0,972 | 11/11 · 9/11 · 483/500 | 937/1000 |
| 0,5 / 0,2 / 0,3 | 0,942 · 0,915 · 0,953 | 0,994 · 0,963 · 0,984 | 10/11 · 10/11 · 473/500 | 988/1000 |
| 0,5 / 0,3 / 0,2 | 0,962 · 0,933 · 0,919 | 0,992 · 0,966 · 0,968 | 11/11 · 9/11 · 472/500 | 929/1000 |
| bằng nhau | 0,988 · 0,956 · 0,962 | 0,996 · 0,984 · 0,987 | 11/11 · 11/11 · 473/500 | 985/1000 |
| **Khoảng** | **0,900–0,988** | **0,953–0,996** | **v4: 9–11/11; 5.000: 81,8–96,6%** | **92,9–98,8%** |

- **Mức đủ dữ liệu: 0 sinh viên đổi** ở cả 21 lần so (đúng thiết kế — mức chỉ phụ thuộc nhóm nào có dữ liệu). **Mức cảnh báo không phụ thuộc trọng số** (= mức cao nhất của các luật) → không đo, nêu là tính chất thiết kế.
- Điểm lệch tối đa ≤ 0,100 (thang 0–1).
- Thứ tự ưu tiên thật ổn định hơn thứ hạng theo điểm (τ-b ≥ 0,953) vì mức cảnh báo xếp trước, trọng số chỉ đổi thứ tự **trong cùng một mức**.
- Bộ chuẩn v4: nhóm 10% đầu (11 sinh viên) đổi nhiều nhất 2 người. Dữ liệu 5.000: phương án tăng trọng số học lực (0,3 / 0,3 / 0,4) đổi nhiều nhất — 91/500 sinh viên ra/vào nhóm 10% đầu; các phương án còn lại giữ ≥ 91,8%.
- **Nhóm `PARTIAL` (12 sinh viên, mốc 20/11):** τ-b = 1 ở 6/7 phương án; riêng 0,5 / 0,2 / 0,3 τ-b = 0,135. Nguyên nhân: 10 sinh viên năm nhất chỉ có điểm danh (môn không dùng LMS, chưa có học kỳ trước) → điểm = tỷ lệ vắng chuẩn hóa, **không đổi theo trọng số**; 2 sinh viên chuyển đến có điểm danh + LMS tăng từ 0,095 lên 0,119 và vượt 8 bạn năm nhất cùng điểm 0,111. Trên tập nhỏ nhiều điểm bằng nhau, một cặp vượt nhau làm τ-b giảm mạnh → trọng số chỉ thực sự quan trọng khi so sinh viên **có tập nhóm dữ liệu khác nhau**.
- Nhiều điểm bằng nhau ở bộ chuẩn (35 và 28 giá trị khác nhau / 106 sinh viên; 5.000 sinh viên: 362 giá trị) → τ-b trên bộ chuẩn dao động mạnh hơn, nên đọc kèm số người đổi nhóm đầu.

## 3. Giới hạn (ghi trong bài)

- Cả 3 tập do nhóm tự sinh; tập 5.000 sinh viên do bộ sinh ngẫu nhiên có tỷ lệ bất thường rất cao (95% có dấu hiệu) → độ nhạy phản ánh phân bố giả lập, chưa phải dữ liệu thật.
- Lưới chỉ ±0,1 (và phương án bằng nhau); không thử trọng số cực đoan (1 nhóm ≥ 0,6).
- Không có “thứ hạng đúng” để so → chỉ đo **độ ổn định**, không đo độ chính xác của thứ hạng.

## 4. Câu dùng được trong bài (nháp)

- “Khi thay đổi mỗi trọng số ±0,1 hoặc dùng trọng số bằng nhau, hệ số Kendall τ-b giữa thứ hạng mới và thứ hạng gốc nằm trong khoảng 0,90–0,99 trên cả ba tập dữ liệu; với thứ tự ưu tiên thực tế (mức cảnh báo trước, điểm rủi ro sau) khoảng này là 0,95–1,00.”
- “Nhóm 10% sinh viên có điểm cao nhất giữ lại 81,8–100% thành viên; mức cảnh báo và mức đủ dữ liệu không thay đổi ở mọi phương án vì không phụ thuộc trọng số.”
- (Thảo luận) “Trọng số chỉ ảnh hưởng rõ khi so sánh sinh viên có tập nhóm dữ liệu khác nhau, ví dụ sinh viên năm nhất chưa có điểm học kỳ trước — đây là chỗ cần hiệu chỉnh khi có dữ liệu thật.”

## 5. Chạy lại

```bash
# DB riêng cho bộ chuẩn (không đụng DB demo): tạo DB ewars_sens, chạy worker ở máy với DATABASE_URL trỏ tới nó, rồi
DATABASE_URL=…/ewars_sens POSTGRES_DB=ewars_sens npm run demo:reset -- --yes --evaluate=2
DATABASE_URL=…/ewars_sens npm run sensitivity -- --as-of=2025-11-20 --out=docs/bai-bao/hinh/du-lieu/do-nhay-v4-20-11.json
DATABASE_URL=…/ewars_sens npm run sensitivity -- --as-of=2025-10-10 --out=docs/bai-bao/hinh/du-lieu/do-nhay-v4-10-10.json
DATABASE_URL=…/ewars_perf npm run sensitivity -- --as-of=2026-10-10 --out=docs/bai-bao/hinh/du-lieu/do-nhay-perf.json
node docs/bai-bao/hinh/nguon/ve-hinh-4.mjs && node docs/bai-bao/hinh/nguon/xuat-hinh.mjs
```
