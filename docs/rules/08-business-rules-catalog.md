# 08 — Business Rules Catalog (Rule Engine) — bản 3

Xem `00-project-context.md` cho glossary/enum. File này là nguồn sự thật cho logic trong `modules/rule-engine`. MUST NOT tự thêm luật hoặc điều kiện ngoài file này. Mọi ngưỡng là giá trị mặc định, MUST đọc từ `RuleVersion.condition`, KHÔNG hard-code.

> **Trạng thái cài đặt:** bản 3 chốt 2026-12-19 (Phase 13, cho NCKH), **CHƯA cài** — dữ liệu theo buổi / theo ngày làm ở Phase 14, luật ở Phase 17. Tới khi Phase 17 xong, code đang chạy **bản 2**: `docs/rules/_luu-tru/08-business-rules-catalog-v2.md` (12 luật, điểm danh theo tiết, học lực). Tên bảng dữ liệu ở file này là tên tạm, chốt ở `10` trong Phase 14.

Thay đổi so với bản 2 (định hướng NCKH chốt 2026-12-18, rà lại 2026-12-19): chỉ dùng tương tác trên Moodle — bỏ nguồn kết quả học phần / điểm học lực; điểm danh theo **buổi** (không theo tiết); trắc nghiệm và nộp bài gộp thành "bài"; thêm nhóm **truy cập** (nhật ký khóa); độ mới dữ liệu tính theo buổi (bỏ `freshnessDays`); mỗi lý do có **câu hành động** cho Cố vấn học tập.

**Bảy điều mỗi luật phải đạt:** (1) căn cứ rõ; (2) chỉ dùng dữ liệu có trong quy ước với giảng viên — không có thì không chạy, không đoán; (3) có điều kiện xét — chưa đủ dữ liệu thì "chưa đủ dữ liệu", KHÔNG ghi "an toàn"; (4) ngưỡng đọc từ cấu hình, so sánh bằng số nguyên; (5) không trùng lặp — luật chồng nhau thì gộp nguyên nhân, không nhân đôi mức; (6) câu hành động; (7) ≥ 4 ca kiểm thử: báo, không báo, ca biên đúng ngưỡng, thiếu dữ liệu.

**Hai loại ngưỡng** — ghi rõ trong báo cáo: (1) ngưỡng QUY CHẾ 336/QĐ-ĐHKTCN — chỉ có "vắng > 20% số giờ bị cấm thi" (Điều 7 khoản 2 điểm d); (2) mọi ngưỡng khác là ngưỡng BÁO SỚM do nhóm đề xuất, **chưa hiệu chỉnh** — hiệu chỉnh trên dữ liệu thật chính là việc của đề tài. Admin đổi được cả hai qua phiên bản luật. Lời văn mức quy chế: "đã vượt ngưỡng cấm thi theo quy chế — tham khảo", KHÔNG phải quyết định học vụ.

## Mã luật — giữ mã khi cùng nghĩa, mã mới khi đổi nghĩa (người dùng chốt 2026-12-19)

Một mã chỉ mang một nghĩa trong suốt lịch sử (phiên bản luật, cảnh báo cũ, bài báo 1). Luật giữ nghĩa thì giữ mã (đổi ngưỡng / cách đếm = phiên bản mới); luật đổi nghĩa hoặc mới thì cấp mã chưa từng dùng.

| Mã | Tên | Bản 3 so với trước |
|---|---|---|
| `ATT-01` | Vắng gần ngưỡng cấm thi | Giữ nghĩa; đếm theo buổi thay vì tiết |
| `ATT-03` | Đi trễ nhiều | Đúng nghĩa `ATT-03` của bản 1 (bản 2 đã bỏ vì không có dữ liệu) |
| `ATT-04` | Vắng liên tiếp | Mới |
| `ATT-05` | Nhịp vắng (dự báo cấm thi) | Mới |
| `LMS-02` | Điểm bài thấp | Giữ nghĩa; 3 bài có điểm gần nhất, mọi loại bài có điểm |
| `LMS-04` | Nộp trễ nhiều | Giữ nghĩa; đếm theo tỷ lệ |
| `LMS-05` | Bỏ bài | Mới (trắc nghiệm + nộp bài, theo tỷ lệ) — thay `LMS-01` + `LMS-03` |
| `LMS-06` | Bỏ bài liên tiếp | Mới |
| `LMS-07` | Nộp sát giờ chót | Mới, thử nghiệm |
| `LMS-08` | Làm trắc nghiệm quá nhanh | Mới, thử nghiệm |
| `ENG-01` | Không có hoạt động học | Mới (nhóm truy cập) |
| `ENG-02` | Hoạt động học giảm mạnh | Mới |
| `ENG-03` | Không xem tài liệu | Mới, thử nghiệm |
| `COMB-01` | Nhiều nguồn cùng xấu | Giữ nghĩa; 3 nguồn mới: điểm danh · bài · truy cập |

**Ngừng dùng** (giữ code + lịch sử, ẩn khỏi giao diện và bộ demo mới — `RuleVersion` chuyển `ARCHIVED`, không tạo dấu hiệu mới): `ATT-02` (vắng tăng nhanh 14 ngày), `LMS-01` (bỏ bài trắc nghiệm, đếm bài), `LMS-03` (không nộp bài thực hành), `ACA-01..04`, `COMB-02`, thành phần học lực của điểm ưu tiên. Lý do: không còn thu kết quả học phần; điểm danh từng buổi cho phép đo vắng liên tiếp / nhịp vắng chính xác hơn; trắc nghiệm và nộp bài gộp thành "bài".

Mọi luật bản 3 có phạm vi `PER_COURSE` (`scopeId` = `courseId`), xét `Enrollment` `REGISTERED` tại `asOf`. Không còn luật `PER_STUDENT`.

## Nguồn dữ liệu (Phase 14)

| Nhóm | Nguồn (tên tạm) | Lấy từ |
|---|---|---|
| Điểm danh | Buổi học `ClassSession` (lớp học phần × học kỳ × bắt đầu × thời lượng × nhóm, mã ổn định) + trạng thái từng buổi `SessionAttendance` (`Enrollment` × buổi: `P` / `L` / `E` / `A`) | File điểm danh + sao lưu khóa của giảng viên (bộ dữ liệu chuẩn); đồng bộ Moodle cho demo |
| Bài | `LmsActivity` (trắc nghiệm `QUIZ` hoặc nộp bài `ASSIGNMENT`, mã ổn định, hạn chung, **áp dụng cho ai**: cả lớp / nhóm / danh sách, hạn riêng theo nhóm, lúc mở nộp) + `LmsQuizAttempt` + `LmsAssignmentSubmission` (+ điểm chấm nếu nguồn có) | Sao lưu khóa (bài, hạn, nhóm), sổ điểm, nhật ký khóa |
| Truy cập | Truy cập theo ngày `DailyActivity` (`Enrollment` × ngày: số thao tác học, số lần xem trang khóa, có thao tác điểm danh) + tài liệu `LearningResource` (đăng lúc nào, áp dụng cho ai) + lượt mở đầu tiên | Nhật ký khóa |

"Của em" = áp dụng cho `Enrollment` đó: buổi / bài / tài liệu của cả lớp học phần hoặc của nhóm em thuộc. Em không thuộc nhóm của 1 buổi / bài thì buổi / bài đó KHÔNG tồn tại với em (không vào mẫu số, không tính "không nộp"). Sinh viên vào khóa muộn: buổi / bài trước ngày ghi danh có tính cho em không — **chờ chốt ở Phase 14** (câu hỏi #8; đề xuất: không tính, như Moodle).

## Thời điểm tính và chống rò rỉ thời gian

Mỗi lần chạy có mốc `asOf` (`EvaluationRun.asOf`); chạy lại cho NCKH dùng mốc **theo tuần học**: tuần k = 7 ngày thứ k tính đều từ `Term.startDate` (không bỏ tuần nghỉ), `asOf` = hết ngày cuối tuần k giờ Việt Nam (Phase 16). MUST chỉ dùng:

- Buổi có `startAt ≤ asOf` (= "đã học"); trạng thái điểm danh của các buổi đó (có lúc ghi thì lúc ghi `≤ asOf`; không có thì coi như ghi lúc buổi học — giới hạn).
- Tổng số buổi cả học kỳ `T`: các buổi đã được tạo tại `asOf` (có lúc tạo); nguồn không có lúc tạo → toàn bộ lịch buổi (quy ước giảng viên tạo đủ lịch từ đầu kỳ — giới hạn).
- Lượt làm trắc nghiệm `startedAt ≤ asOf`, chỉ tính nộp khi `submittedAt ≤ asOf`; bài nộp `submittedAt ≤ asOf`; điểm chấm có lúc chấm `≤ asOf` (không có lúc chấm → giới hạn).
- Truy cập theo ngày có ngày `≤` ngày của `asOf`; tài liệu đăng `≤ asOf`.

## Trình tự xử lý bắt buộc — không được đảo thứ tự

1. Loại dữ liệu `INVALID`.
2. Xác định trạng thái `Enrollment` tại `asOf`.
3. Áp dụng ngoại lệ (mục "Ngoại lệ") — MUST chạy TRƯỚC bước 4 và 6.
4. Xác định `DataStatus` 3 nhóm (điểm danh · bài · truy cập) và chỉ số thành phần.
5. Tính điểm ưu tiên (`RiskScore`).
6. Chạy `ATT-*`, `LMS-*`, `ENG-*`; rồi `COMB-01` trên kết quả vừa có của cùng `Enrollment`.
7. Gộp nguyên nhân (mục cuối). 8. Severity của `Alert` = max. 9. Tạo / cập nhật `Alert`. 10. Gửi thông báo theo `06`.

Cách kích hoạt đánh giá giữ như bản 2 (tự động sau nạp, thủ công, lịch đêm, cùng 1 job, chỉ `RuleVersion` `ACTIVE`). **Chốt học kỳ** không còn bước tính học lực: lần chạy cuối `TERM_CLOSING` tính như mọi lần chạy rồi đặt `Term.closedAt`.

## Tham số dùng chung — `condition` của `RISK-SCORE`

`{ weights: { attendance 0.4, lms 0.4, engagement 0.2 }, attendance: { takeGraceHours 48, maxUntakenPercent 30, countExcused true, normalizer 0.2 }, lms: { minDueActivities 2, participationThreshold 0.5, graceDays 3 }, engagement: { normalizerSessions 3, logLagDays 1 } }`

- Trọng số tạm 0,4 · 0,4 · 0,2 — cuối đề tài thay bằng trọng số học được (hồi quy logistic). Điểm danh và bài ngang nhau vì đều có hậu quả trực tiếp tới học phần; truy cập nhẹ hơn vì sinh viên có thể học ngoài Moodle.
- Mốc `asOf` theo ngày = hết ngày đó giờ Việt Nam (không vượt quá hiện tại).

## DataStatus từng nhóm (bước 4) — độ mới tính theo buổi

**Điểm danh** (lớp học phần × nhóm của em):
- Buổi đã học được "đã điểm danh" khi có ≥ 1 trạng thái được ghi cho lớp / nhóm của buổi đó.
- Buổi đã học chưa điểm danh, chưa quá `takeGraceHours` (48 giờ) → **chờ**, bỏ qua (chưa tính). Quá 48 giờ → **bỏ sót**: không tính vào `H`, ghi kiểm tra chất lượng (báo Admin / giảng viên).
- `MISSING`: lớp học phần chưa có lịch buổi, hoặc chưa có buổi nào đã học và đã điểm danh.
- `STALE`: số buổi bỏ sót × 100 > `maxUntakenPercent` (30) × số buổi đã học quá 48 giờ — điểm danh của khóa tạm không đáng tin, không chạy `ATT-*`.
- `INVALID`: trạng thái điểm danh trỏ tới buổi không thuộc lịch, hoặc 1 em có 2 trạng thái cho 1 buổi (dữ liệu xung đột).
- Ngược lại `AVAILABLE`.

**Bài**: `NOT_APPLICABLE` khi em có < `minDueActivities` (2) bài đến hạn tại `asOf` (khóa "ít bài" không gây báo nhầm — ghi kiểm tra chất lượng); ngược lại `AVAILABLE`.

**Truy cập**: `MISSING` khi lớp học phần chưa có nhật ký; `STALE` khi nhật ký chỉ phủ tới trước `asOf − logLagDays` (1 ngày); `NOT_APPLICABLE` khi khóa chưa đăng tài liệu hay bài nào áp dụng cho em tại `asOf` (không có gì để học trên Moodle); ngược lại `AVAILABLE`.

Ký hiệu cho 1 `Enrollment` tại `asOf`: `T` = tổng số buổi của em cả học kỳ · `H` = số buổi đã học, đã điểm danh và em có trạng thái · `V` = số buổi trong `H` em vắng (`A`, cộng `E` khi `countExcused`) · `D` = số bài của em đã đến hạn · `B` = số bài bỏ. Ô trống của em ở 1 buổi đã điểm danh → không biết, buổi đó không vào `H` (Moodle tự ghi Vắng khi hết buổi theo quy ước giảng viên, nên ô trống hiếm).

## Điểm ưu tiên (`RiskScore`) — chuẩn hóa về [0, 1]

- Điểm danh: `min(1, (ΣV / ΣT) / normalizer)` trên các `Enrollment` điểm danh `AVAILABLE` (0,20 = ngưỡng cấm thi).
- Bài: `ΣB / ΣD` trên các `Enrollment` bài `AVAILABLE`.
- Truy cập: trung bình `min(1, K / normalizerSessions)` trên các `Enrollment` truy cập `AVAILABLE` (`K` ở `ENG-01`; 3 buổi = mức Cao).
- Nhóm không `AVAILABLE` bị loại khỏi tử và mẫu (renormalize). `DataCompletenessLevel` như `00`: thiếu 1–2 nhóm → `PARTIAL`, thiếu cả 3 → `INSUFFICIENT` (`NOT_APPLICABLE` không tính là thiếu). Điểm ưu tiên CHỈ để hiển thị và sắp xếp — KHÔNG tạo `RuleTrigger` / `Alert`.

## Nhóm điểm danh

**ATT-01 — Vắng gần ngưỡng cấm thi.** Căn cứ: Quy chế 336 Điều 7 khoản 2 điểm d — nghỉ vượt quá 20% số giờ của học phần (cả có phép và không phép) bị cấm thi. Tỷ lệ `V / T` (mẫu số cả học kỳ → đầu kỳ không bị phóng đại). `V × 100 ≥ 10 × T` → `MEDIUM`; `≥ 15 × T` → `HIGH`; `> 20 × T` → `CRITICAL`. Đúng 20% là `HIGH`. Lấy dải cao nhất. Câu hành động: chưa vượt → "đã vắng V/T buổi, còn được vắng N buổi" với `N = ⌊20 × T / 100⌋ − V`; đã vượt → "đã vắng V/T buổi, vượt ngưỡng cấm thi theo quy chế — tham khảo". Giới hạn giữ từ bản 2 (người dùng chốt 2026-12-16): quy chế đòi học phần thực hành tham gia 100%, luật dùng chung 20% cho mọi học phần. Hệ thống chỉ cảnh báo — MUST NOT ghi điểm F / cấm thi.

**ATT-03 — Đi trễ nhiều** (thử nghiệm). Số buổi `L` trong `H` `≥ 3` → `LOW`. Câu: "đã đi trễ N buổi".

**ATT-04 — Vắng liên tiếp.** Căn cứ: vắng nhiều buổi liền là dấu hiệu bỏ học sớm. Xếp các buổi trong `H` của em theo thời gian; đếm chuỗi buổi vắng liền nhau tính từ buổi gần nhất trở về trước. Tính **cả `A` và `E`** (người dùng chốt 2026-12-19: bắt được em nghỉ dài dù có phép), cấu hình `countExcused` riêng của luật. Buổi chờ / bỏ sót điểm danh và buổi em không có trạng thái: bỏ qua (không cộng, không ngắt chuỗi); buổi `P` / `L` ngắt chuỗi. `≥ 2` → `MEDIUM`; `≥ 3` → `HIGH`. Câu: "đang vắng N buổi liên tiếp (gần nhất ngày …)".

**ATT-05 — Nhịp vắng (dự báo cấm thi).** Căn cứ: góp ý giảng viên (tài liệu nội bộ) — giữ nhịp vắng hiện tại tới cuối kỳ sẽ vượt ngưỡng. Chỉ xét khi `H ≥ minSessions` (5) và em CHƯA vượt ngưỡng ở `ATT-01` (`V × 100 ≤ 20 × T` — đã vượt thì `ATT-01` đã nói). `V ≥ 2` và `V × 100 > 20 × H` → `MEDIUM`. Câu: "vắng V/H buổi đã học; giữ nhịp này cuối kỳ khoảng ⌈V × T / H⌉/T buổi — vượt ngưỡng cấm thi".

## Nhóm bài (trắc nghiệm + nộp bài)

Bài **của em đến hạn** tại `asOf`: hạn của em `≤ asOf`. Hạn của em = gia hạn cá nhân nếu có, không thì hạn riêng của nhóm em, không thì hạn chung. Trắc nghiệm không có hạn (dự phòng như bản 2): đến hạn khi tỷ lệ sinh viên của lớp có ≥ 1 lượt nộp `≥ participationThreshold` VÀ đã qua `graceDays` từ lượt làm đầu tiên của lớp. Bài **bỏ** = đến hạn mà em chưa nộp tại `asOf` (trắc nghiệm: không có lượt nộp; nộp bài: không có `submittedAt ≤ asOf`). Nộp sau hạn nhưng trước `asOf` = nộp trễ, không phải bỏ. Thứ tự bài = theo hạn của em.

**LMS-05 — Bỏ bài.** `B ≥ 2` và `B × 100 ≥ 20 × D` → `MEDIUM`; `B ≥ 3` và `B × 100 ≥ 40 × D` → `HIGH`. Câu: "đã bỏ B/D bài đến hạn (gần nhất: …)". Tính theo tỷ lệ vì mỗi kỳ có khoảng 15 bài (mỗi buổi 1 bài).

**LMS-06 — Bỏ bài liên tiếp.** Đếm chuỗi bài bỏ liền nhau tính từ bài đến hạn gần nhất trở về trước; bài đã nộp (kể cả trễ) ngắt chuỗi. `≥ 2` → `MEDIUM`; `≥ 3` → `HIGH`. Câu: "đã bỏ N bài liên tiếp gần nhất".

**LMS-02 — Điểm bài thấp.** Bài có điểm tại `asOf`: trắc nghiệm em đã nộp có `maxScore` (lấy lượt cao nhất); nộp bài đã chấm (nếu nguồn có điểm và lúc chấm). Bài thực hành không chấm điểm không xét. Lấy `k` = 3 bài có điểm gần nhất; tỷ lệ mỗi bài làm tròn tới phần vạn thành số nguyên `p = round(10000 × score / maxScore)`; `Σp < 5000 × k` → `MEDIUM`. Chưa đủ 3 bài có điểm → không xét. Lượt `maxScore` NULL bị bỏ + kiểm tra chất lượng. Câu: "điểm trung bình 3 bài gần nhất x%".

**LMS-04 — Nộp trễ nhiều.** Trong các bài em đã nộp tại `asOf`, `L` = số bài nộp sau hạn của em: `L ≥ 2` và `L × 100 ≥ 30 × số bài đã nộp` → `LOW`. Câu: "nộp trễ L/N bài".

**LMS-07 — Nộp sát giờ chót** (thử nghiệm). Chỉ nộp bài (`ASSIGNMENT`) mở nộp `≥ 24` giờ trước hạn (bài làm ngay trên lớp, mở ngắn — và trắc nghiệm — không xét; không biết lúc mở → không xét). Trong các bài như vậy em nộp đúng hạn (cần `≥ 4`), số bài nộp trong `lastHours` (2) giờ cuối trước hạn `× 100 ≥ 60 ×` số bài → `LOW`.

**LMS-08 — Làm trắc nghiệm quá nhanh** (thử nghiệm). Với mỗi trắc nghiệm có `≥ 5` lượt nộp của lớp: lượt nộp của em có thời gian làm `× 100 < 25 ×` trung vị thời gian làm của lớp. `≥ 2` bài như vậy → `LOW`. Câu: "N bài trắc nghiệm làm nhanh bất thường".

## Nhóm truy cập (nhật ký khóa)

**Thao tác học** (người dùng chốt 2026-12-19): mở tài liệu / đường dẫn, xem hoặc làm trắc nghiệm, xem hoặc nộp bài, diễn đàn. KHÔNG tính: xem trang khóa, điểm danh, xem điểm, hồ sơ — sinh viên mở trang khóa để bấm điểm danh, tính vào thì luật truy cập trùng luật vắng. **Ngày có hoạt động học** = ngày (giờ Việt Nam) có ≥ 1 thao tác học. Bảng ghép sự kiện nhật ký → thao tác học chốt ở Phase 15 (theo nhãn tiếng Việt / tiếng Anh của phiên bản Moodle trường).

**ENG-01 — Không có hoạt động học** (chốt 2026-12-19: tính theo buổi học, không theo ngày — lớp 1 buổi/tuần thì em chăm cũng cách 7 ngày giữa 2 lần). `K` = số buổi của em có `lần hoạt động học gần nhất < startAt ≤ asOf` (chưa từng có thì đếm từ đầu học kỳ). Cần lớp học phần có lịch buổi. `K ≥ 2` → `MEDIUM`; `K ≥ 3` → `HIGH`. Tuần nghỉ không có buổi nên tự không tính. Câu: "chưa học gì trên Moodle từ ngày … (đã qua K buổi)".

**ENG-02 — Hoạt động học giảm mạnh** (chốt 2026-12-19: chỉ tính tuần có buổi). Tuần học như mục "Thời điểm tính"; **tuần có buổi** = tuần có ≥ 1 buổi của em; chỉ dùng tuần đã kết thúc tại `asOf`. Gần đây = 2 tuần có buổi gần nhất; nền = các tuần có buổi trước đó, cần `≥ 2` (tổng `≥ 4` tuần có buổi). `r` = tổng ngày có hoạt động học của 2 tuần gần đây, `b` = tổng của `n` tuần nền. Trung bình / tuần gần đây < 50% trung bình / tuần nền (`r / 2 < 0,5 × b / n`, so số nguyên `r × n < b`) và `b > 0` → `MEDIUM`. Tuần nghỉ (Tết) bị loại khỏi cả hai phía. Câu: "số ngày học trên Moodle giảm từ x xuống y ngày/tuần".

**ENG-03 — Không xem tài liệu** (thử nghiệm). Tài liệu của em đăng trước `asOf` ít nhất `graceDays` (3) ngày; cần `≥ 3` tài liệu. Số tài liệu em đã mở `× 100 < 30 ×` số tài liệu → `LOW`. Câu: "mới mở x/y tài liệu".

## Nhóm kết hợp

**COMB-01 — Nhiều nguồn cùng xấu.** Trên cùng `Enrollment`, cùng lần chạy: có dấu hiệu `≥ MEDIUM` ở `≥ 2` trong 3 nguồn — điểm danh (`ATT-01`, `ATT-04`, `ATT-05`) · bài (`LMS-05`, `LMS-06`, `LMS-02`) · truy cập (`ENG-01`, `ENG-02`) → `CRITICAL`. Luật mức `LOW` không tính.

## Luật thử nghiệm

`ATT-03`, `LMS-07`, `LMS-08`, `ENG-03` (người dùng chốt 2026-12-19): chạy như luật thường, mức `LOW` — chỉ hiện trong ứng dụng, không email, không tính vào `COMB-01`. Khi chấm hiệu quả vẫn tách từng luật; luật không giúp được thì ngừng dùng ở phiên bản sau.

## Ngoại lệ — bước 3, chặn TRƯỚC khi luật chạy

- `Enrollment` `WITHDRAWN` (Admin đánh dấu) → bỏ qua mọi luật của `Enrollment` đó.
- Học kỳ đã chốt → không tạo `EvaluationRun`.
- Điểm danh không `AVAILABLE` → không chạy `ATT-*`. Lớp học phần không có lịch buổi → không chạy `ENG-01`, `ENG-02`.
- Bài `NOT_APPLICABLE` → không chạy `LMS-*`.
- Truy cập không `AVAILABLE` → không chạy `ENG-*`.

## Kiểm tra chất lượng dữ liệu theo khóa — báo Admin / giảng viên, KHÔNG cảnh báo sinh viên

Chỉ 3 mục đổi `DataStatus` (đã ghi ở trên): buổi bỏ sót điểm danh không vào `H`; bỏ sót `> 30%` → điểm danh `STALE`; em có `< 2` bài đến hạn → bài `NOT_APPLICABLE`. Các mục chỉ báo: tổng số buổi `T` tăng sau tuần 2 (lịch không tạo đủ từ đầu); nhiều buổi liền "cả lớp có mặt" hoặc nhiều buổi điểm danh cùng lúc (điểm danh cho có); bấm điểm danh ngoài mạng trường (cờ IP); ký hiệu điểm danh lạ; em có nhật ký mà không có trong điểm danh (bị hủy ghi danh); khóa có bài không có hạn nộp. Kết quả cuối kỳ là một phần kết quả nghiên cứu ("nguồn dữ liệu đạt x% đầy đủ").

## Chấm hiệu quả (NCKH, Phase 19)

- **Đáp án** "không hoàn thành học phần" (sinh viên × học phần, tính từ dữ liệu CẢ học kỳ): Đ1 vắng > 20% số buổi; Đ2 tổng điểm các bài có điểm < 50% điểm tối đa (ngưỡng chờ GVHD xác nhận; môn không có bài chấm điểm → Đ2 không áp dụng); Đ3 bỏ ngang — không có sự kiện nào trong nhật ký khóa ở 3 tuần học cuối.
- Mốc chấm = từng tuần học k; kết quả lấy từ `RuleTrigger` (sinh viên × học phần) của lần chạy tuần k, KHÔNG từ mức của `Alert` (gộp theo sinh viên).
- Báo **cả 2 con số** (người dùng chốt 2026-12-19, nên hỏi GVHD xác nhận): (a) trên toàn bộ; (b) chỉ trên các ca **chưa thỏa đáp án tại mốc** (tính đáp án trên dữ liệu tới hết tuần k — VD đã vắng > 20% ở tuần k thì loại khỏi (b)). (b) là con số chính khi nói "báo sớm": luật vắng "đoán trúng" Đ1 khi em đã vượt ngưỡng là nhờ đáp án đã lộ, không phải báo sớm.
- Chỉ số: độ nhạy, độ chính xác, báo trước mấy tuần, số cảnh báo mỗi lớp, khoảng tin cậy. Tách riêng từng luật (`ATT-01/04/05` có thể cùng báo 1 em — không gộp khi chấm) và từng điều kiện Đ1–Đ3.

## Giới hạn đã biết — ghi vào báo cáo, MUST NOT tự "vá" bằng logic đoán

- Học phần thực hành đòi tham gia 100% (quy chế), `ATT-01` dùng chung 20%.
- Trạng thái điểm danh gắn với ngày buổi học, không với lúc giảng viên ghi / sửa (nguồn không có lúc ghi) — chạy lại ở tuần k có thể "biết" ô giảng viên sửa vào tuần sau (lệch ≤ 1 ngày theo quy ước sửa trong 24 giờ).
- Lúc nộp lấy theo lần nộp đầu trong nhật ký nếu có; không có thì lần sửa cuối — em nộp đúng hạn rồi sửa sau hạn có thể thành "nộp trễ".
- Tổng số buổi `T` dựa vào việc giảng viên tạo đủ lịch từ đầu kỳ.
- Sinh viên học ngoài Moodle (tài liệu qua Zalo, Drive) → nhóm truy cập báo nhầm; bài nộp giấy không tính.
- Sinh viên bị hủy ghi danh biến mất khỏi file điểm danh / sổ điểm — chỉ còn trong nhật ký (đã dặn giảng viên không hủy).
- Không biết sinh viên rút học phần từ dữ liệu nguồn → Admin đánh dấu tay (giảng viên nhắn danh sách).
- Trắc nghiệm không có hạn → chỉ bắt được bài đa số lớp đã làm.
- Nhóm của em lấy theo danh sách nhóm hiện tại của khóa — em đổi nhóm giữa kỳ thì các buổi / bài trước đó tính theo nhóm mới.

Cảnh báo nghi báo sai do các giới hạn này: Cố vấn học tập dùng `DISMISSED` kèm lý do.

## Gộp nguyên nhân & chống trùng cảnh báo (bước 7–9) — giữ như bản 2

- **1 `Alert` / sinh viên / học kỳ** — gộp mọi dấu hiệu `(ruleCode, scopeId)`; tối đa 1 `Alert` chưa đóng / `(studentId, termId)`. `severity` = max các dấu hiệu hiện tại.
- Chưa có → tạo `OPEN` (thông báo). Đang mở → cập nhật; tăng mức → thông báo; lần chạy theo 1 học phần chỉ được TĂNG mức.
- **Dữ liệu quá hạn ≠ hết dấu hiệu**: lần chạy cả học kỳ giữ dấu hiệu `ATT-*` / `COMB-*` của học phần có điểm danh `STALE` ở lần chạy đó; tương tự giữ `ENG-*` / `COMB-*` của học phần có truy cập `STALE`.
- Đang mở mà không còn dấu hiệu → không tự đóng, ghi "lần đánh giá gần nhất không còn dấu hiệu". Đã đóng → mở lại khi có dấu hiệu MỚI hoặc NẶNG HƠN (`REOPENED`); `INVALIDATED` không mở lại.
- `asOf` cũ hơn `Alert.lastAsOf` → chỉ gắn bằng chứng. Hoàn tác lô làm mất hết dấu hiệu → `INVALIDATED`. Chạy lại (retry) không tạo `Alert` / thông báo trùng.
- Chạy lại theo tuần cho NCKH (Phase 16) dùng 1 học kỳ chạy lại riêng; email chỉ ra MailHog; người thực hiện là tài khoản hệ thống.
