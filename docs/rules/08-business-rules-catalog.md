# 08 — Business Rules Catalog (Rule Engine) — bản 3

Xem `00-project-context.md` cho glossary/enum. File này là nguồn sự thật cho logic trong `modules/rule-engine`. MUST NOT tự thêm luật hoặc điều kiện ngoài file này. Mọi ngưỡng là giá trị mặc định, MUST đọc từ `RuleVersion.condition`, KHÔNG hard-code.

> **Trạng thái cài đặt:** chốt 2026-12-19 (Phase 13), cài ở Phase 17, từ **Phase 18 (2026-12-22) là bộ luật DUY NHẤT** cho mọi học kỳ — `src/modules/rule-engine/evaluator/`. Bộ 12 luật cũ (điểm danh theo tiết, học lực) đã gỡ khỏi code; đặc tả lưu ở `docs/rules/_luu-tru/08-business-rules-catalog-v2.md`, code ở tag `v1-do-an-3`. Những câu dưới đây nhắc "bộ 2 / bộ 3 song song" là lịch sử quyết định.

Thay đổi so với bản 2 (định hướng NCKH chốt 2026-12-18, rà lại 2026-12-19): chỉ dùng tương tác trên Moodle — bỏ nguồn kết quả học phần / điểm học lực; điểm danh theo **buổi** (không theo tiết); trắc nghiệm và nộp bài gộp thành "bài"; thêm nhóm **truy cập** (nhật ký khóa); độ mới dữ liệu tính theo buổi (bỏ `freshnessDays`); mỗi lý do có **câu hành động** cho Cố vấn học tập.

**Rà soát như hội đồng (2026-12-19, người dùng chọn từng điểm):** (1) `COMB-01` hạ xuống `HIGH` — `CRITICAL` chỉ còn cho vượt ngưỡng quy chế; (2) vắng đếm theo BUỔI cho mọi học phần (môn 2 hay 3 tiết / buổi dùng chung), buổi dài không đều chỉ báo kiểm tra chất lượng; (3) `ATT-05` lên `HIGH`, vẫn không xét khi em đã vượt ngưỡng; (4) buổi không em nào có mặt = **buổi nghi lỗi**, loại khỏi mọi phép đếm (sửa 2026-12-22: vẫn nằm trong `T`); (5) `ATT-04` giữ cả `A` và `E`; (6) `LMS-07` giữ "mở nộp ≥ 24 giờ", không đặt giờ mở thì lấy lúc thêm bài; (7) `ENG-03` tính tài liệu theo buổi (thay "đăng ≥ 3 ngày"); (8) điểm ưu tiên truy cập giữ trung bình `K/3`; (9) `ENG-02` cần nền ≥ 1 ngày học / tuần; (10) chấm: con số (b) chỉ loại ca đã thỏa Đ1 tại mốc, Đ2 tính bài không nộp = 0 điểm (cả hai chờ GVHD xác nhận). Sửa thêm theo nguyên tắc sẵn có, không đổi nghĩa luật: cột căn cứ ghi trung thực; câu hành động cho `LMS-07`, `COMB-01`; bảng ca kiểm thử; em có < 2 bài đến hạn → bài `MISSING` (chưa đủ dữ liệu), không phải `NOT_APPLICABLE`; `LMS-04` chỉ xét nộp bài (giữ nghĩa bản 2); chống rò rỉ cho điểm chấm, gia hạn, hạn riêng nhóm; `LMS-08` dùng lượt đầu và so trung vị bằng số nguyên; thứ tự bài cùng hạn; `ENG-03` cần lịch buổi.

**Bảy điều mỗi luật phải đạt:** (1) căn cứ rõ; (2) chỉ dùng dữ liệu có trong quy ước với giảng viên — không có thì không chạy, không đoán; (3) có điều kiện xét — chưa đủ dữ liệu thì "chưa đủ dữ liệu", KHÔNG ghi "an toàn"; (4) ngưỡng đọc từ cấu hình, so sánh bằng số nguyên; (5) không trùng lặp — luật chồng nhau thì gộp nguyên nhân, không nhân đôi mức; (6) câu hành động; (7) ≥ 4 ca kiểm thử: báo, không báo, ca biên đúng ngưỡng, thiếu dữ liệu (mục "Ca kiểm thử tối thiểu").

**Hai loại ngưỡng** — ghi rõ trong báo cáo: (1) ngưỡng QUY CHẾ 336/QĐ-ĐHKTCN — chỉ có "vắng > 20% số giờ bị cấm thi" (Điều 7 khoản 2 điểm d; đếm theo buổi — xem "Ký hiệu"); (2) mọi ngưỡng khác là ngưỡng BÁO SỚM do nhóm đề xuất, **chưa hiệu chỉnh** — hiệu chỉnh trên dữ liệu thật chính là việc của đề tài. Admin đổi được cả hai qua phiên bản luật. Lời văn mức quy chế: "đã vượt ngưỡng cấm thi theo quy chế — tham khảo", KHÔNG phải quyết định học vụ.

**Ý nghĩa mức `CRITICAL`** (rà soát 2026-12-19): CHỈ dành cho đã vượt ngưỡng quy chế (`ATT-01` > 20%). Mọi luật khác, kể cả `COMB-01`, tối đa `HIGH`.

**Chốt khi cài (Phase 17, 2026-12-20).** Người dùng chọn: (1) 2 bộ song song (trên); (2) buổi nghi lỗi cũng bị loại khỏi phép đếm của nhóm truy cập (`ENG-01`, `ENG-02`, `ENG-03`, điểm ưu tiên truy cập); (3) "nhiều buổi liền cả lớp có mặt" và "nhiều buổi điểm danh cùng lúc" chờ ngưỡng ở Phase 19. Agent đề xuất, người dùng DUYỆT 2026-12-21: **buổi / tuần cả lớp không có thao tác học thì không tính cho nhóm truy cập** (mở rộng nguyên tắc buổi nghi lỗi — chạy lại bản diễn tập thấy 3 tuần cuối kỳ cả lớp không học gì vì hết nội dung mới, `ENG-01` / `ENG-02` báo cả 59 em; chi tiết ở `ENG-01`, `ENG-02`). Agent chốt theo nguyên tắc sẵn có: `LMS-02` bài không có hạn xếp theo lúc có điểm, nộp bài phải có lần nộp mới tính điểm; điểm trắc nghiệm chỉ lấy từ sổ điểm (`LmsGrade`); thao tác học không rõ giờ → coi như cuối ngày đó; "`lastHours` giờ cuối" của `LMS-07` tính cả đúng mốc; buổi nghi lỗi chỉ vào tử số `STALE` khi đã quá hạn chờ (cùng mẫu số); lời nhắn email theo luật viết chung cho 2 bộ ("buổi", "bài"); tên luật dùng chung mã hiển thị theo bộ 3; chạy thử luật trên học kỳ chạy lại dùng mốc = hết tuần chạy lại hiện tại; 3 mục kiểm tra "ký hiệu điểm danh lạ", "có nhật ký mà không có điểm danh", "nhiều hạn nhóm" báo ở lệnh ghép 4 file (`12`), không lặp ở lần đánh giá. Giao diện học kỳ chạy lại: hồ sơ sinh viên hiện số liệu theo buổi / bài / truy cập tính bằng CHÍNH phép tính của luật tại mốc hết tuần đang chạy lại (không "biết trước" tuần sau) — ẩn biểu đồ vắng theo ngày chốt và điểm trung bình (bản 2); ma trận lớp bỏ cột "Cả học kỳ" (mọi luật bản 3 theo học phần).

**Rà soát sau Phase 17 (người dùng duyệt 2026-12-21):** (1) **bài nghi lỗi** — bài đã đến hạn mà không em nào nộp bị loại khỏi phép đếm bài (mục "Nhóm bài"); (2) email Cố vấn học tập gửi sinh viên KHÔNG kèm 4 luật thử nghiệm (mục "Luật thử nghiệm", `06`); (3) agent chốt theo nguyên tắc "không trùng lặp": `ATT-05` lấy ngưỡng cấm thi và cách đếm vắng có phép theo `ATT-01` đang áp dụng (bỏ 2 trường riêng của `ATT-05` — trước đây Admin đổi ngưỡng `ATT-01` thì `ATT-05` vẫn so 20%); hồ sơ sinh viên đếm vắng như `ATT-01`.

**Sửa sau rà soát Phase 18 (người dùng duyệt 2026-12-22):** buổi nghi lỗi **vẫn nằm trong `T`**, chỉ không vào `H`, `V`. Trước đó `T` trừ buổi nghi lỗi nên khóa 15 buổi có 1 buổi quên mở điểm danh thì em vắng 3 buổi thành 3/14 = 21,4% và bị ghi "đã vượt ngưỡng cấm thi", trong khi quy chế tính trên tổng số giờ của học phần: 3/15 = 20%, chưa vượt. Buổi quên mở vẫn là buổi có dạy; chỉ thiếu dữ liệu ai có mặt.

## Mã luật — giữ mã khi cùng nghĩa, mã mới khi đổi nghĩa (người dùng chốt 2026-12-19)

Một mã chỉ mang một nghĩa trong suốt lịch sử (phiên bản luật, cảnh báo cũ, bài báo 1). Luật giữ nghĩa thì giữ mã (đổi ngưỡng / cách đếm / mức = phiên bản mới); luật đổi nghĩa hoặc mới thì cấp mã chưa từng dùng.

| Mã | Tên | Mức | Căn cứ | Bản 3 so với trước |
|---|---|---|---|---|
| `ATT-01` | Vắng gần ngưỡng cấm thi | TB / Cao / Rất cao | Quy chế 336, Điều 7.2d | Giữ nghĩa; đếm theo buổi thay vì tiết |
| `ATT-03` | Đi trễ nhiều | Thấp | Nhóm đề xuất (ký hiệu `L` có trong quy ước) | Đúng nghĩa `ATT-03` của bản 1 (bản 2 đã bỏ vì không có dữ liệu) |
| `ATT-04` | Vắng liên tiếp | TB / Cao | Nhóm đề xuất | Mới |
| `ATT-05` | Nhịp vắng (dự báo cấm thi) | Cao | Góp ý giảng viên — "hệ số" (tài liệu nội bộ) | Mới |
| `LMS-02` | Điểm bài thấp | TB | Nhóm đề xuất (kế thừa bản 2) | Giữ nghĩa; 3 bài có điểm gần nhất, mọi loại bài có điểm |
| `LMS-04` | Nộp trễ nhiều | Thấp | Nhóm đề xuất (kế thừa bản 2) | Giữ nghĩa (chỉ nộp bài); đếm theo tỷ lệ |
| `LMS-05` | Bỏ bài | TB / Cao | Nhóm đề xuất | Mới (trắc nghiệm + nộp bài, theo tỷ lệ) — thay `LMS-01` + `LMS-03` |
| `LMS-06` | Bỏ bài liên tiếp | TB / Cao | Nhóm đề xuất | Mới |
| `LMS-07` | Nộp sát giờ chót | Thấp | Góp ý giảng viên — "dựa vào thời gian nộp bài" (nội bộ) | Mới, thử nghiệm |
| `LMS-08` | Làm trắc nghiệm quá nhanh | Thấp | Góp ý giảng viên — "dựa vào thời gian làm bài" (nội bộ) | Mới, thử nghiệm |
| `ENG-01` | Không có hoạt động học | TB / Cao | Nhóm đề xuất | Mới (nhóm truy cập) |
| `ENG-02` | Hoạt động học giảm mạnh | TB | Nhóm đề xuất | Mới |
| `ENG-03` | Không xem tài liệu | Thấp | Nhóm đề xuất | Mới, thử nghiệm |
| `COMB-01` | Nhiều nguồn cùng xấu | Cao | Nhóm đề xuất (kế thừa bản 2) | Giữ nghĩa; 3 nguồn mới: điểm danh · bài · truy cập; hạ từ `CRITICAL` xuống `HIGH` |

**Căn cứ** "Nhóm đề xuất" = giả thuyết của nhóm, ngưỡng chưa hiệu chỉnh, kiểm định trong đề tài; khi viết báo cáo NCKH cần dẫn tài liệu nghiên cứu cho từng luật loại này — hiện CHƯA có, MUST NOT tự điền. "Góp ý giảng viên" ghi chi tiết ở tài liệu nội bộ (không ghi tên người vào repo).

**Đã gỡ** (Phase 18): `ATT-02` (vắng tăng nhanh 14 ngày), `LMS-01` (bỏ bài trắc nghiệm, đếm bài), `LMS-03` (không nộp bài thực hành), `ACA-01..04`, `COMB-02`, thành phần học lực của điểm ưu tiên. DB nào đã có dấu hiệu từ các luật này thì phiên bản luật chuyển `ARCHIVED` để cảnh báo cũ đọc được (`11`). Lý do: không còn thu kết quả học phần; điểm danh từng buổi cho phép đo vắng liên tiếp / nhịp vắng chính xác hơn; trắc nghiệm và nộp bài gộp thành "bài".

Mọi luật bản 3 có phạm vi `PER_COURSE` (`scopeId` = `courseId`), xét `Enrollment` `REGISTERED` tại `asOf`. Không còn luật `PER_STUDENT`.

## Nguồn dữ liệu (Phase 14)

| Nhóm | Nguồn (tên tạm) | Lấy từ (4 file cuối kỳ của giảng viên; demo: đồng bộ Moodle) |
|---|---|---|
| Điểm danh | Buổi học `ClassSession` (lớp học phần × học kỳ × bắt đầu × thời lượng × nhóm, mã ổn định) + trạng thái từng buổi `SessionAttendance` (`Enrollment` × buổi: `P` / `L` / `E` / `A`) | Sao lưu khóa: lịch buổi, thời lượng, nhóm. File điểm danh: trạng thái từng buổi |
| Bài | `LmsActivity` (trắc nghiệm `QUIZ` hoặc nộp bài `ASSIGNMENT`, mã ổn định, hạn chung, **áp dụng cho ai**: cả lớp / nhóm / danh sách, hạn riêng theo nhóm, giờ cho nộp từ, lúc thêm bài) + `LmsQuizAttempt` + `LmsAssignmentSubmission` (+ điểm, lúc chấm, gia hạn cá nhân + lúc cấp) | Sao lưu khóa: bài, hạn, nhóm, hạn riêng nhóm, giờ cho nộp từ, lúc thêm bài. Sổ điểm: điểm. Nhật ký: lúc nộp, lúc bắt đầu / nộp lượt trắc nghiệm, lúc chấm, lúc cấp gia hạn / đặt hạn riêng |
| Truy cập | Truy cập theo ngày `DailyActivity` (`Enrollment` × ngày: số thao tác học, số lần xem trang khóa, có thao tác điểm danh) + tài liệu `LearningResource` (đăng lúc nào, áp dụng cho ai) + lượt mở đầu tiên | Nhật ký khóa (+ sao lưu: danh sách tài liệu) |

"Của em" = áp dụng cho `Enrollment` đó: buổi / bài / tài liệu của cả lớp học phần hoặc của nhóm em thuộc. Em không thuộc nhóm của 1 buổi / bài thì buổi / bài đó KHÔNG tồn tại với em (không vào mẫu số, không tính "không nộp"). Sinh viên vào khóa muộn (**câu #8, người dùng chốt 2026-12-20: KHÔNG tính**, như Moodle): buổi có `startAt <` `Enrollment.enrolledAt`, bài có hạn của em `<` `enrolledAt`, tài liệu có `postedAt <` `enrolledAt` không tồn tại với em (không vào `T`, `D`, không tính "không nộp", không tính "chưa mở"); `enrolledAt` NULL = có mặt từ đầu học kỳ. Nguồn: `ghi-danh.csv` của bộ dữ liệu chuẩn (lệnh ghép lấy từ nhật ký khóa — `12`).

## Thời điểm tính và chống rò rỉ thời gian

Mỗi lần chạy có mốc `asOf` (`EvaluationRun.asOf`); chạy lại cho NCKH dùng mốc **theo tuần học**: tuần k = 7 ngày thứ k tính đều từ `Term.startDate` (không bỏ tuần nghỉ), `asOf` = hết ngày cuối tuần k giờ Việt Nam (Phase 16). MUST chỉ dùng:

- Buổi có `startAt ≤ asOf` (= "đã học"); trạng thái điểm danh của các buổi đó (có lúc ghi thì lúc ghi `≤ asOf`; không có thì coi như ghi lúc buổi học — giới hạn). Buổi nghi lỗi xác định từ các trạng thái đó.
- Tổng số buổi cả học kỳ `T`: các buổi đã được tạo tại `asOf` (có lúc tạo); nguồn không có lúc tạo → toàn bộ lịch buổi (quy ước giảng viên tạo đủ lịch từ đầu kỳ — giới hạn). Số bài cả học kỳ của lớp học phần (CHỈ để xét "khóa ít bài") lấy theo sao lưu cuối kỳ — biết trước cấu trúc khóa, chỉ ảnh hưởng nhãn đủ dữ liệu, không ảnh hưởng luật (giới hạn).
- Lượt làm trắc nghiệm `startedAt ≤ asOf`, chỉ tính nộp khi `submittedAt ≤ asOf`; bài nộp `submittedAt ≤ asOf`.
- **Điểm** chỉ dùng khi biết lúc có điểm `≤ asOf`: trắc nghiệm — điểm của bài trong sổ điểm (điểm sau lượt cuối, quy ước 1 lần làm), dùng khi MỌI lượt nộp của em `≤ asOf`; nộp bài — lúc chấm trong nhật ký `≤ asOf`. Không xác định được lúc → KHÔNG dùng điểm đó + kiểm tra chất lượng. (Demo đồng bộ Moodle có điểm từng lượt: dùng lượt `≤ asOf` theo cách tính điểm của bài.)
- **Gia hạn cá nhân / hạn riêng nhóm** chỉ dùng khi lúc cấp / lúc đặt `≤ asOf` (nhật ký); nhật ký không có → coi như đặt trước hạn chung (giới hạn).
- Truy cập theo ngày có ngày `≤` ngày của `asOf`; tài liệu đăng `≤ asOf`; lượt mở tài liệu `≤ asOf`.

## Trình tự xử lý bắt buộc — không được đảo thứ tự

1. Loại dữ liệu `INVALID`.
2. Xác định trạng thái `Enrollment` tại `asOf`.
3. Áp dụng ngoại lệ (mục "Ngoại lệ") — MUST chạy TRƯỚC bước 4 và 6.
4. Xác định `DataStatus` 3 nhóm (điểm danh · bài · truy cập) và chỉ số thành phần.
5. Tính điểm ưu tiên (`RiskScore`).
6. Chạy `ATT-*`, `LMS-*`, `ENG-*`; rồi `COMB-01` trên kết quả vừa có của cùng `Enrollment`.
7. Gộp nguyên nhân (mục cuối). 8. Severity của `Alert` = max. 9. Tạo / cập nhật `Alert`. 10. Gửi thông báo theo `06`.

Cách kích hoạt đánh giá (tự động sau nạp, thủ công, lịch đêm, cùng 1 job, chỉ `RuleVersion` `ACTIVE`). **Chốt học kỳ** không còn bước tính học lực: lần chạy cuối `TERM_CLOSING` tính như mọi lần chạy rồi đặt `Term.closedAt`. **Mốc của lần chạy tự động** (sau nạp, lịch đêm, hạn nộp — Phase 18b, 2026-12-23): `asOf` = bây giờ, nhưng không vượt quá `Term.endDate`. Học kỳ đã kết thúc mà chưa chốt vẫn nhận dữ liệu bổ sung (giảng viên sửa điểm danh sau tuần cuối); nếu lấy mốc bây giờ thì buổi học cuối thành quá hạn (`freshnessDays`) và mất hết `ATT-*`. Admin bấm chạy thì giữ mốc Admin chọn.

## Tham số dùng chung — `condition` của `RISK-SCORE`

`{ weights: { attendance 0.4, lms 0.4, engagement 0.2 }, attendance: { takeGraceHours 48, maxUntakenPercent 30, countExcused true, normalizer 0.2 }, lms: { minDueActivities 2, participationThreshold 0.5, graceDays 3 }, engagement: { normalizerSessions 3, logLagDays 1 } }`

- Trọng số tạm 0,4 · 0,4 · 0,2 — cuối đề tài thay bằng trọng số học được (hồi quy logistic). Điểm danh và bài ngang nhau vì đều có hậu quả trực tiếp tới học phần; truy cập nhẹ hơn vì sinh viên có thể học ngoài Moodle.
- Mốc `asOf` theo ngày = hết ngày đó giờ Việt Nam (không vượt quá hiện tại).

## DataStatus từng nhóm (bước 4) — độ mới tính theo buổi

**Điểm danh** (lớp học phần × nhóm của em):
- Buổi đã học được "đã điểm danh" khi có ≥ 1 trạng thái được ghi cho lớp / nhóm của buổi đó.
- **Buổi nghi lỗi** (rà soát 2026-12-19): buổi đã điểm danh mà KHÔNG em nào của lớp / nhóm của buổi có `P` hoặc `L` — buổi nghỉ mà giảng viên không xóa, hoặc quên mở cho sinh viên tự điểm danh (quy ước bật "không bấm → tự thành Vắng") → bỏ khỏi `H`, `V` của MỌI em, ghi kiểm tra chất lượng. Vẫn nằm trong `T` như buổi bỏ sót (sửa 2026-12-22): thiếu dữ liệu điểm danh không làm học phần ngắn đi, và MUST NOT đẩy em qua ngưỡng quy chế.
- Buổi đã học chưa điểm danh, chưa quá `takeGraceHours` (48 giờ) → **chờ**, bỏ qua (chưa tính). Quá 48 giờ → **bỏ sót**: không tính vào `H`, ghi kiểm tra chất lượng (báo Admin / giảng viên).
- `MISSING`: lớp học phần chưa có lịch buổi, hoặc chưa có buổi nào đã học, đã điểm danh và không nghi lỗi.
- `STALE`: (số buổi bỏ sót + số buổi nghi lỗi) × 100 > `maxUntakenPercent` (30) × số buổi đã học quá 48 giờ — điểm danh của khóa tạm không đáng tin, không chạy `ATT-*`.
- `INVALID`: trạng thái điểm danh trỏ tới buổi không thuộc lịch, hoặc 1 em có 2 trạng thái cho 1 buổi (dữ liệu xung đột).
- Ngược lại `AVAILABLE`.

**Bài**: `NOT_APPLICABLE` khi lớp học phần có < `minDueActivities` (2) bài cả học kỳ (khóa "ít bài" — ghi kiểm tra chất lượng); ngược lại `MISSING` khi em có < 2 bài đến hạn tại `asOf`, không tính bài nghi lỗi ("chưa đủ dữ liệu", thường gặp ở đầu kỳ); ngược lại `AVAILABLE`.

**Truy cập**: `MISSING` khi lớp học phần chưa có nhật ký; `STALE` khi nhật ký chỉ phủ tới trước `asOf − logLagDays` (1 ngày); `NOT_APPLICABLE` khi khóa chưa đăng tài liệu hay bài nào áp dụng cho em tại `asOf` (không có gì để học trên Moodle — xét cả nội dung đăng trước lúc em vào khóa, em vào muộn vẫn mở được; `ENG-03` mới bỏ tài liệu đó khỏi phép đếm); ngược lại `AVAILABLE`.

**Ký hiệu** cho 1 `Enrollment` tại `asOf`: `T` = tổng số buổi của em cả học kỳ (gồm cả buổi bỏ sót, buổi nghi lỗi) · `H` = số buổi đã học, đã điểm danh, không nghi lỗi và em có trạng thái · `V` = số buổi trong `H` em vắng (`A`, cộng `E` khi `countExcused`) · `D` = số bài của em đã đến hạn (trừ bài nghi lỗi) · `B` = số bài bỏ. Ô trống của em ở 1 buổi đã điểm danh → không biết, buổi đó không vào `H` (Moodle tự ghi Vắng khi hết buổi theo quy ước giảng viên, nên ô trống hiếm).

**Đếm theo buổi cho mọi học phần** (người dùng chốt 2026-12-19): quy chế tính 20% *số giờ*; khi các buổi của em dài bằng nhau thì tỷ lệ theo buổi đúng bằng tỷ lệ theo giờ — dù môn 2 tiết hay 3 tiết / buổi — nên mọi học phần dùng chung 1 luật và 1 câu hành động ("còn được vắng N buổi"). Buổi của em dài không đều (VD lý thuyết cả lớp + thực hành theo nhóm) → kiểm tra chất lượng "thời lượng buổi không đều" + giới hạn; thời lượng buổi vẫn được lưu.

## Điểm ưu tiên (`RiskScore`) — chuẩn hóa về [0, 1]

- Điểm danh: `min(1, (ΣV / ΣT) / normalizer)` trên các `Enrollment` điểm danh `AVAILABLE` (0,20 = ngưỡng cấm thi).
- Bài: `ΣB / ΣD` trên các `Enrollment` bài `AVAILABLE`.
- Truy cập: trung bình `min(1, K / normalizerSessions)` trên các `Enrollment` truy cập `AVAILABLE` VÀ có lịch buổi (`K` ở `ENG-01`, cần lịch; 3 buổi = mức Cao). Rà soát 2026-12-19 giữ cách này: `K` đo "đang vắng mặt trên Moodle bao lâu" (về 0 khi em học lại), khác 2 nhóm kia (tỷ lệ cộng dồn) — chấp nhận vì khớp ngưỡng `ENG-01`; cách gộp + trọng số thay bằng mô hình học được cuối đề tài.
- Nhóm không `AVAILABLE` bị loại khỏi tử và mẫu (renormalize). `DataCompletenessLevel` như `00`: thiếu 1–2 nhóm → `PARTIAL`, thiếu cả 3 → `INSUFFICIENT` (`NOT_APPLICABLE` không tính là thiếu). Điểm ưu tiên CHỈ để hiển thị và sắp xếp — KHÔNG tạo `RuleTrigger` / `Alert`.

## Nhóm điểm danh

**ATT-01 — Vắng gần ngưỡng cấm thi.** Căn cứ: Quy chế 336 Điều 7 khoản 2 điểm d — nghỉ vượt quá 20% số giờ của học phần (cả có phép và không phép) bị cấm thi. Tỷ lệ `V / T` (mẫu số cả học kỳ → đầu kỳ không bị phóng đại). `V × 100 ≥ 10 × T` → `MEDIUM`; `≥ 15 × T` → `HIGH`; `> 20 × T` → `CRITICAL`. Đúng 20% là `HIGH`. Lấy dải cao nhất. Câu hành động: chưa vượt → "đã vắng V/T buổi, còn được vắng N buổi" với `N = ⌊20 × T / 100⌋ − V`; đã vượt → "đã vắng V/T buổi, vượt ngưỡng cấm thi theo quy chế — tham khảo". Giới hạn giữ từ bản 2 (người dùng chốt 2026-12-16): quy chế đòi học phần thực hành tham gia 100%, luật dùng chung 20% cho mọi học phần. Hệ thống chỉ cảnh báo — MUST NOT ghi điểm F / cấm thi.

Ngưỡng quy ra buổi (cùng 1 luật cho mọi học phần):

| `T` (buổi cả kỳ) | TB từ vắng | Cao từ vắng | Rất cao từ vắng | Được vắng tối đa |
|---|---|---|---|---|
| 10 | 1 | 2 | 3 | 2 |
| 12 | 2 | 2 | 3 | 2 |
| 15 | 2 | 3 | 4 | 3 |
| 20 | 2 | 3 | 5 | 4 |
| 30 | 3 | 5 | 7 | 6 |

**ATT-03 — Đi trễ nhiều** (thử nghiệm). Số buổi `L` trong `H` `≥ 3` → `LOW`. Câu: "đã đi trễ N buổi".

**ATT-04 — Vắng liên tiếp.** Căn cứ: vắng nhiều buổi liền là dấu hiệu bỏ học sớm (nhóm đề xuất). Xếp các buổi trong `H` của em theo thời gian; đếm chuỗi buổi vắng liền nhau tính từ buổi gần nhất trở về trước. Tính **cả `A` và `E`** (người dùng chốt 2026-12-19, giữ ở lần rà soát: bắt được em nghỉ dài dù có phép), cấu hình `countExcused` riêng của luật. Buổi chờ / bỏ sót điểm danh, buổi nghi lỗi và buổi em không có trạng thái: bỏ qua (không cộng, không ngắt chuỗi); buổi `P` / `L` ngắt chuỗi. `≥ 2` → `MEDIUM`; `≥ 3` → `HIGH`. Câu: "đang vắng N buổi liên tiếp (gần nhất ngày …)". Ghi chú: với `T ≤ 20`, `ATT-04` không bao giờ nặng hơn `ATT-01` (chuỗi N buổi ⇒ `V ≥ N`); giá trị riêng là câu "đang vắng" (hết khi em đi học lại) và dấu hiệu riêng cho nghiên cứu. Em nghỉ có phép liên tiếp → `ATT-01` + `ATT-04` cùng mức, 2 lý do cho cùng các buổi — người dùng chấp nhận.

**ATT-05 — Nhịp vắng (dự báo cấm thi).** Căn cứ: góp ý giảng viên (tài liệu nội bộ) — giữ nhịp vắng hiện tại tới cuối kỳ sẽ vượt ngưỡng. Chỉ xét khi `H ≥ minSessions` (5) và em CHƯA vượt ngưỡng ở `ATT-01` (`V × 100 ≤ 20 × T` — đã vượt thì `ATT-01` đã nói). Ngưỡng cấm thi (20) và cách đếm `V` (có tính `E` hay không) lấy theo phiên bản `ATT-01` đang áp dụng — 1 nguồn, `ATT-05` chỉ có `minSessions`, `minAbsences`, mức (rà soát 2026-12-21); `ATT-01` không có dải "vượt quá" → `ATT-05` không chạy. `V ≥ 2` và số buổi vắng dự báo cuối kỳ `V + V × R / H` vượt ngưỡng — so số nguyên `V × (H + R) × 100 > 20 × T × H` → `HIGH`, với `R` = số buổi của em còn lại (chưa học, hoặc đang chờ điểm danh). Khóa không thiếu điểm danh buổi nào thì `H + R = T` và điều kiện đúng bằng `V × 100 > 20 × H`. Buổi bỏ sót / nghi lỗi đã qua nên không vào `R`; hết buổi (`R` = 0) thì không dự báo nữa (sửa 2026-12-22 cùng `ATT-01`). Lý do chọn mức `HIGH` (rà soát 2026-12-19: mức `MEDIUM` không bao giờ báo sớm / nặng hơn `ATT-01` khi `T ≤ 20`; `HIGH` báo nặng sớm hơn 1 buổi vắng — VD `T` = 15, đã học 5, vắng 2: `ATT-01` `MEDIUM`, `ATT-05` `HIGH`). Câu: "vắng V/H buổi đã học; giữ nhịp này cuối kỳ khoảng ⌈V × (H + R) / H⌉/T buổi — vượt ngưỡng cấm thi". Không xét khi đã vượt: không ảnh hưởng con số chấm (b) vì ca đó đã thỏa Đ1 tại mốc.

## Nhóm bài (trắc nghiệm + nộp bài)

Bài **của em đến hạn** tại `asOf`: hạn của em `≤ asOf`. Hạn của em = gia hạn cá nhân (đã cấp tại `asOf`) nếu có, không thì hạn riêng của nhóm em (đã đặt tại `asOf`), không thì hạn chung. Trắc nghiệm không có hạn (dự phòng như bản 2): đến hạn khi tỷ lệ sinh viên của lớp có ≥ 1 lượt nộp `≥ participationThreshold` VÀ đã qua `graceDays` từ lượt làm đầu tiên của lớp — mốc thỏa cả hai coi là hạn của bài. Bài **bỏ** = đến hạn mà em chưa nộp tại `asOf` (trắc nghiệm: không có lượt nộp; nộp bài: không có `submittedAt ≤ asOf`). Nộp sau hạn nhưng trước `asOf` = nộp trễ, không phải bỏ. **Thứ tự bài** = theo hạn của em; cùng hạn → theo mã bài.

**Bài nghi lỗi** (người dùng duyệt 2026-12-21, cùng nguyên tắc buổi nghi lỗi): bài đã đến hạn tại `asOf` (hạn chung, hoặc hạn riêng nhóm sớm nhất đã đặt) mà KHÔNG em nào thuộc đối tượng của bài (chưa rút, đã vào khóa) có lần nộp `≤ asOf` — trắc nghiệm: lượt nộp; nộp bài: lần nộp. Thường là bài giảng viên tạo chỉ để nhập điểm bài làm giấy, hoặc bài không dùng. Bỏ khỏi `D`, `B`, chuỗi `LMS-06` (không cộng, không ngắt chuỗi) và điểm ưu tiên của MỌI em; ghi kiểm tra chất lượng. Xét lại ở mỗi mốc: có em nộp sau đó thì từ mốc đó bài tính bình thường. Trắc nghiệm không hạn không bao giờ nghi lỗi (chưa ai nộp thì chưa đến hạn). Bài nghi lỗi không có lần nộp nên `LMS-02` (cần lần nộp), `LMS-04`, `LMS-07`, `LMS-08` vốn không dùng tới.

**LMS-05 — Bỏ bài.** `B ≥ 2` và `B × 100 ≥ 20 × D` → `MEDIUM`; `B ≥ 3` và `B × 100 ≥ 40 × D` → `HIGH`. Câu: "đã bỏ B/D bài đến hạn (gần nhất: …)". Tính theo tỷ lệ vì mỗi kỳ có khoảng 15 bài (mỗi buổi 1 bài).

**LMS-06 — Bỏ bài liên tiếp.** Đếm chuỗi bài bỏ liền nhau tính từ bài đến hạn gần nhất trở về trước; bài đã nộp (kể cả trễ) ngắt chuỗi. `≥ 2` → `MEDIUM`; `≥ 3` → `HIGH`. Câu: "đã bỏ N bài liên tiếp gần nhất".

**LMS-02 — Điểm bài thấp.** Bài có điểm tại `asOf`: trắc nghiệm em đã nộp, có `maxScore`, điểm dùng được theo mục "Thời điểm tính"; nộp bài đã chấm với lúc chấm `≤ asOf`. Bài thực hành không chấm điểm không xét. Lấy `k` = 3 bài có điểm gần nhất (thứ tự bài như trên); tỷ lệ mỗi bài làm tròn (nửa lên) tới phần vạn thành số nguyên `p = round(10000 × score / maxScore)`; `Σp < 5000 × k` → `MEDIUM`. Chưa đủ 3 bài có điểm → không xét. `maxScore` NULL hoặc 0 bị bỏ + kiểm tra chất lượng. Câu: "điểm trung bình 3 bài gần nhất x%".

**LMS-04 — Nộp trễ nhiều.** Chỉ nộp bài (`ASSIGNMENT`): trắc nghiệm đóng đúng giờ nên gần như không thể trễ, tính vào sẽ pha loãng tỷ lệ (giữ nghĩa bản 2 — bài thực hành nộp trễ). Trong `N` nộp bài em đã nộp tại `asOf`, `S` = số bài nộp sau hạn của em: `S ≥ 2` và `S × 100 ≥ 30 × N` → `LOW`. Câu: "nộp trễ S/N bài".

**LMS-07 — Nộp sát giờ chót** (thử nghiệm). Chỉ nộp bài (`ASSIGNMENT`) mở nộp `≥ 24` giờ trước hạn của em — loại bài làm ngay trên lớp (mở ngắn, ai cũng nộp sát hạn); trắc nghiệm không xét. Lúc mở = giờ "cho nộp từ"; bài không đặt giờ này → lúc bài được thêm vào khóa (sao lưu) (người dùng chốt 2026-12-19). Trong các bài như vậy em nộp đúng hạn (cần `≥ 4`), số bài nộp trong `lastHours` (2) giờ cuối trước hạn `× 100 ≥ 60 ×` số bài → `LOW`. Câu: "N/M bài nộp trong 2 giờ cuối trước hạn".

**LMS-08 — Làm trắc nghiệm quá nhanh** (thử nghiệm). Chỉ xét trắc nghiệm có `≥ 5` em đã nộp. Thời gian làm `t` = lúc nộp − lúc bắt đầu của lượt nộp ĐẦU TIÊN mỗi em (giây, số nguyên — lượt sau em đã biết đề nên nhanh là thường); `m` = trung vị `t` của lớp. Lượt của em quá nhanh khi `100 × t < 25 × m` (số lượt chẵn, 2 giá trị giữa `a`, `b`: so `200 × t < 25 × (a + b)`). `≥ 2` bài như vậy → `LOW`. Câu: "N bài trắc nghiệm làm nhanh bất thường".

## Nhóm truy cập (nhật ký khóa)

**Thao tác học** (người dùng chốt 2026-12-19): mở tài liệu / đường dẫn, xem hoặc làm trắc nghiệm, xem hoặc nộp bài, diễn đàn. KHÔNG tính: xem trang khóa, điểm danh, xem điểm, hồ sơ — sinh viên mở trang khóa để bấm điểm danh, tính vào thì luật truy cập trùng luật vắng. **Ngày có hoạt động học** = ngày (giờ Việt Nam) có ≥ 1 thao tác học. Bảng ghép sự kiện nhật ký → thao tác học: `10` (`DailyActivity`, chốt Phase 15 — theo cột Description tiếng Anh, không phụ thuộc gói ngôn ngữ).

**ENG-01 — Không có hoạt động học** (chốt 2026-12-19: tính theo buổi học, không theo ngày — lớp 1 buổi/tuần thì em chăm cũng cách 7 ngày giữa 2 lần). `K` = số buổi của em có `lần hoạt động học gần nhất < startAt ≤ asOf` (chưa từng có thì đếm từ đầu học kỳ; em vào muộn đếm từ lúc ghi danh — #8). Cần lớp học phần có lịch buổi. `K ≥ 2` → `MEDIUM`; `K ≥ 3` → `HIGH`. Tuần nghỉ không có buổi nên tự không tính. **Buổi cả lớp không học** (Phase 17): buổi chỉ được đếm khi có ≥ 1 em của lớp học phần có thao tác học trong khoảng từ ngày của buổi tới trước buổi kế tiếp của em (buổi cuối: tới `asOf`) — giai đoạn hết nội dung mới / ôn thi cả lớp không có gì để học trên Moodle, em không học thì không phải dấu hiệu riêng; buổi nghi lỗi cũng không đếm. Ngày có thao tác học của lớp chỉ dùng khi lần đầu trong ngày `≤ asOf`. Câu: "chưa học gì trên Moodle từ ngày … (đã qua K buổi)".

**ENG-02 — Hoạt động học giảm mạnh** (chốt 2026-12-19: chỉ tính tuần có buổi). Tuần học như mục "Thời điểm tính"; **tuần có buổi** = tuần có ≥ 1 buổi của em; chỉ dùng tuần đã kết thúc tại `asOf`. Gần đây = 2 tuần có buổi gần nhất; nền = các tuần có buổi trước đó, cần `≥ 2` (tổng `≥ 4` tuần có buổi). `r` = tổng ngày có hoạt động học của 2 tuần gần đây, `b` = tổng của `n` tuần nền. Trung bình / tuần gần đây < 50% trung bình / tuần nền (`r / 2 < 0,5 × b / n`, so số nguyên `r × n < b`) và nền trung bình ≥ 1 ngày học / tuần (`b ≥ n` — rà soát 2026-12-19: em vốn gần như không học thì để `ENG-01` nói) → `MEDIUM`. Tuần nghỉ (Tết) bị loại khỏi cả hai phía; tuần cả lớp học phần không có ngày nào có thao tác học cũng bị loại (Phase 17, cùng lý do `ENG-01`). Câu: "số ngày học trên Moodle giảm từ x xuống y ngày/tuần".

**ENG-03 — Không xem tài liệu** (thử nghiệm). Tài liệu của em được tính khi đã có ≥ 1 buổi của em **kết thúc** (`startAt` + thời lượng) sau lúc đăng và `≤ asOf` — tức đăng trước hoặc trong buổi đó; tính theo buổi như `ENG-01` (rà soát 2026-12-19, thay "đăng ≥ 3 ngày"); cần lịch buổi và `≥ 3` tài liệu được tính. Số tài liệu em đã mở `× 100 < 30 ×` số tài liệu → `LOW`. Câu: "mới mở x/y tài liệu".

## Nhóm kết hợp

**COMB-01 — Nhiều nguồn cùng xấu.** Trên cùng `Enrollment`, cùng lần chạy: có dấu hiệu `≥ MEDIUM` ở `≥ 2` trong 3 nguồn — điểm danh (`ATT-01`, `ATT-04`, `ATT-05`) · bài (`LMS-05`, `LMS-06`, `LMS-02`) · truy cập (`ENG-01`, `ENG-02`) → `HIGH`. Luật mức `LOW` không tính. Rà soát 2026-12-19 (bản 2 là `CRITICAL`): theo quy ước bài làm trên lớp, 3 nguồn tương quan mạnh — vắng 2 buổi liền thường kéo theo mất 2 bài trên lớp và không có hoạt động học, kể cả khi nghỉ ốm có phép — nên 2 nguồn cùng xấu chưa đủ để ngang mức vượt quy chế. Câu: "có dấu hiệu ở N nguồn: điểm danh, bài, truy cập".

## Luật thử nghiệm

`ATT-03`, `LMS-07`, `LMS-08`, `ENG-03` (người dùng chốt 2026-12-19): chạy như luật thường, mức `LOW` — chỉ hiện trong ứng dụng, không email, không tính vào `COMB-01`. "Không email" gồm cả email Cố vấn học tập bấm gửi sinh viên (người dùng duyệt 2026-12-21): lời nhắn tự điền và danh sách "điểm cần chú ý" bỏ 4 luật này — luật chưa kiểm định, câu như "làm trắc nghiệm nhanh bất thường" dễ bị hiểu là nghi gian lận. Khi chấm hiệu quả vẫn tách từng luật; luật không giúp được thì ngừng dùng ở phiên bản sau.

## Ca kiểm thử tối thiểu (điều 7) — mỗi luật thêm 1 ca "báo" và 1 ca "không báo" rõ ràng

| Luật | Ca biên đúng ngưỡng | Thiếu dữ liệu / không xét |
|---|---|---|
| `ATT-01` | `T` = 15: vắng 3 (đúng 20%) → `HIGH`, vắng 4 → `CRITICAL`; có 1 buổi nghi lỗi thì vẫn `T` = 15 | Điểm danh `STALE` → không chạy |
| `ATT-03` | 3 buổi `L` → `LOW`; 2 → không | Điểm danh `MISSING` |
| `ATT-04` | `A`, (buổi chờ), `E` → chuỗi 2 → `MEDIUM`; buổi `P` ở giữa ngắt | Chưa có `H` |
| `ATT-05` | `H` = 5, `V` = 2 → `HIGH`; `H` = 10, `V` = 2 (đúng 20%) → không; hết buổi (`R` = 0) → không | `H` = 4 → không xét; `V × 100 > 20 × T` → không xét |
| `LMS-02` | `Σp` = 15000 (đúng 50%) → không; 14999 → `MEDIUM` | Mới 2 bài có điểm; điểm không rõ lúc chấm bị bỏ |
| `LMS-04` | `S` = 2, `N` = 6 (33%) → `LOW`; `S` = 2, `N` = 7 → không | Trắc nghiệm không tính |
| `LMS-05` | `B` = 2, `D` = 10 (đúng 20%) → `MEDIUM`; `D` = 11 → không | 1 bài đến hạn → bài `MISSING`; bài nghi lỗi không vào `D`, `B` |
| `LMS-06` | 2 bài cuối bỏ → `MEDIUM`; bỏ, nộp trễ, bỏ → chuỗi 1 | Bài `MISSING`; bài nghi lỗi giữa chuỗi không cộng, không ngắt |
| `LMS-07` | 4 bài, 3 nộp sát giờ (75%) → `LOW`; bài mở 23 giờ bị loại | 3 bài đủ điều kiện → không xét |
| `LMS-08` | `100 × t = 25 × m` → không (cần `<`); trung vị số lượt chẵn | Trắc nghiệm 4 em nộp → không xét |
| `ENG-01` | `K` = 2 → `MEDIUM`; `K` = 1 → không; buổi cả lớp không học không đếm | Không có lịch buổi → không chạy |
| `ENG-02` | `r × n = b` → không (cần `<`); `b = n − 1` → không | 3 tuần có buổi → không xét; tuần nghỉ, tuần cả lớp không học không vào |
| `ENG-03` | 10 tài liệu, mở 3 (đúng 30%) → không; mở 2 → `LOW` | Tài liệu đăng sau buổi cuối chưa tính; < 3 tài liệu |
| `COMB-01` | `ATT-01` `MEDIUM` + `LMS-02` `MEDIUM` → `HIGH`; `ATT-01` + `ATT-04` (cùng nguồn) → không | `LMS-04` `LOW` + `ATT-01` → không |

**Đối chiếu độc lập** (người dùng chọn 2026-12-21): `tests/helpers/v3-oracle.ts` tính lại `ATT-01`, `ATT-04`, `ATT-05`, `LMS-05`, `LMS-06` thẳng từ bộ dữ liệu chuẩn (không dùng code rule-engine / tầng nạp); `tests/integration/replay-weeks.test.ts` so với `RuleTrigger` của lệnh chạy lại bản diễn tập ở tuần 6, 10, 15, 21 — phải khớp từng (sinh viên, luật, mức) và số "Vắng V/T buổi" trong lý do.

## Ngoại lệ — bước 3, chặn TRƯỚC khi luật chạy

- `Enrollment` `WITHDRAWN` (Admin đánh dấu) → bỏ qua mọi luật của `Enrollment` đó.
- Học kỳ đã chốt → không tạo `EvaluationRun`.
- Điểm danh không `AVAILABLE` → không chạy `ATT-*`. Lớp học phần không có lịch buổi → không chạy `ENG-01`, `ENG-02`, `ENG-03`.
- Bài không `AVAILABLE` → không chạy `LMS-*`.
- Truy cập không `AVAILABLE` → không chạy `ENG-*`.

## Kiểm tra chất lượng dữ liệu theo khóa — báo Admin / giảng viên, KHÔNG cảnh báo sinh viên

Chỉ 6 mục đổi `DataStatus` / phép đếm (đã ghi ở trên): buổi bỏ sót không vào `H`; buổi nghi lỗi bỏ khỏi `H`, `V` và phép đếm truy cập (vẫn trong `T`); bỏ sót + nghi lỗi `> 30%` → điểm danh `STALE`; lớp học phần có `< 2` bài cả học kỳ → bài `NOT_APPLICABLE`; buổi / tuần cả lớp không có thao tác học không tính cho nhóm truy cập; bài nghi lỗi bỏ khỏi `D`, `B`. Các mục chỉ báo: tổng số buổi `T` tăng sau tuần 2 (lịch không tạo đủ từ đầu); thời lượng buổi của em không đều; khóa có bài không có hạn nộp; điểm không xác định được lúc chấm hoặc thiếu điểm tối đa (bị bỏ); gia hạn / hạn riêng nhóm không có lúc cấp (coi như đặt trước hạn chung). Lần đánh giá ghi các mục này vào `EvaluationRun.dataWarnings` theo lớp học phần (mã, số lượng — `11`). Báo ở lệnh ghép 4 file (`12`), không lặp ở lần đánh giá: ký hiệu điểm danh lạ; em có nhật ký mà không có trong điểm danh (bị hủy ghi danh); nhiều hạn nhóm cho 1 bài. Chờ ngưỡng ở Phase 19 (người dùng chốt 2026-12-20): nhiều buổi liền "cả lớp có mặt", nhiều buổi điểm danh cùng lúc (điểm danh cho có). Kết quả cuối kỳ là một phần kết quả nghiên cứu ("nguồn dữ liệu đạt x% đầy đủ").

## Chấm hiệu quả (NCKH, Phase 19)

- **Đáp án** "không hoàn thành học phần" (sinh viên × học phần, tính từ dữ liệu CẢ học kỳ): Đ1 vắng > 20% số buổi (đếm như `ATT-01`: buổi nghi lỗi không tính là vắng, vẫn nằm trong tổng số buổi); Đ2 tổng điểm các bài có điểm < 50% điểm tối đa — bài có điểm (≥ 1 em của lớp được chấm) mà em không nộp tính 0 điểm (người dùng chốt 2026-12-19; ngưỡng và cách này chờ GVHD xác nhận); môn không có bài chấm điểm → Đ2 không áp dụng; Đ3 bỏ ngang — không có sự kiện nào trong nhật ký khóa ở 3 tuần học cuối.
- Mốc chấm = từng tuần học k; kết quả lấy từ `RuleTrigger` (sinh viên × học phần) của lần chạy tuần k, KHÔNG từ mức của `Alert` (gộp theo sinh viên).
- Báo **cả 2 con số** (người dùng chốt 2026-12-19, nên hỏi GVHD xác nhận): (a) trên toàn bộ; (b) bỏ các ca **đã thỏa Đ1 tại mốc** (vắng tới hết tuần k đã > 20% của `T`). Chỉ Đ1 chắc chắn tại mốc (số buổi vắng không giảm); Đ2, Đ3 còn đổi được tới cuối kỳ nên KHÔNG loại (rà soát 2026-12-19, chờ GVHD). (b) là con số chính khi nói "báo sớm": luật vắng "đoán trúng" Đ1 khi em đã vượt ngưỡng là nhờ đáp án đã lộ. Lưu ý khi đọc: `LMS-02` đo gần cùng thứ với Đ2 (điểm bài) — kết quả `LMS-02` với Đ2 đọc thận trọng.
- Chỉ số: độ nhạy, độ chính xác, báo trước mấy tuần, số cảnh báo mỗi lớp, khoảng tin cậy. Tách riêng từng luật (`ATT-01/04/05` có thể cùng báo 1 em — không gộp khi chấm) và từng điều kiện Đ1–Đ3.

## Giới hạn đã biết — ghi vào báo cáo, MUST NOT tự "vá" bằng logic đoán

- Học phần thực hành đòi tham gia 100% (quy chế), `ATT-01` dùng chung 20%.
- Vắng đếm theo buổi; buổi của em dài không đều (lý thuyết + thực hành nhóm) thì lệch "số giờ" của quy chế (có kiểm tra chất lượng).
- Buổi nghi lỗi: buổi thật mà cả lớp / nhóm vắng thật (rất hiếm) cũng không tính là vắng. Buổi nghỉ mà giảng viên không xóa khỏi lịch vẫn nằm trong `T` → tỷ lệ vắng thấp hơn thực tế một chút (báo muộn, không báo oan); xóa buổi khỏi lịch là hết.
- Bài nghi lỗi: bài thật mà cả lớp / nhóm cùng bỏ, hoặc bài giao riêng 1 em mà em không nộp, cũng bị loại. Điểm của bài chấm giấy (không có lần nộp) không vào `LMS-02`.
- `ENG-01` chỉ đếm buổi gần nhất khi lớp đã có thao tác học sau buổi đó — báo trễ tối đa 1 buổi so với đếm thô.
- Trạng thái điểm danh gắn với ngày buổi học, không với lúc giảng viên ghi / sửa (nguồn không có lúc ghi) — chạy lại ở tuần k có thể "biết" ô giảng viên sửa vào tuần sau (lệch ≤ 1 ngày theo quy ước sửa trong 24 giờ).
- Lúc nộp lấy theo lần nộp đầu trong nhật ký nếu có; không có thì lần sửa cuối — em nộp đúng hạn rồi sửa sau hạn có thể thành "nộp trễ".
- Tổng số buổi `T`, danh sách bài, hạn chung, nhóm, "áp dụng cho ai" lấy theo sao lưu cuối kỳ — giảng viên đổi hạn chung / thêm buổi bù giữa kỳ thì chạy lại theo tuần dùng giá trị cuối kỳ.
- Gia hạn / hạn riêng nhóm không có lúc cấp trong nhật ký → coi như đặt trước hạn chung.
- Điểm trắc nghiệm lấy từ sổ điểm (điểm sau lượt cuối) — chấm lại / sửa điểm tay sau đó không thấy lúc sửa.
- Sinh viên học ngoài Moodle (tài liệu qua Zalo, Drive) → nhóm truy cập báo nhầm; bài nộp giấy không tính.
- Buổi / tuần cả lớp không có thao tác học bị loại khỏi nhóm truy cập: lớp học hoàn toàn ngoài Moodle một thời gian thì em bỏ học đúng lúc đó cũng không bị `ENG-*` báo (nhóm điểm danh và bài vẫn chạy).
- Sinh viên bị hủy ghi danh biến mất khỏi file điểm danh / sổ điểm — chỉ còn trong nhật ký (đã dặn giảng viên không hủy).
- Không biết sinh viên rút học phần từ dữ liệu nguồn → Admin đánh dấu tay (giảng viên nhắn danh sách).
- Trắc nghiệm không có hạn → chỉ bắt được bài đa số lớp đã làm.
- Nhóm của em lấy theo danh sách nhóm hiện tại của khóa — em đổi nhóm giữa kỳ thì các buổi / bài trước đó tính theo nhóm mới.
- Em vào khóa muộn: lúc ghi danh lấy từ nhật ký khóa; nhật ký không có dòng ghi danh của em → coi như từ đầu học kỳ, buổi / bài trước đó vẫn tính cho em (ảnh hưởng `T`, `ATT-01`, `D`, `ENG-01`, `ENG-03`).

Cảnh báo nghi báo sai do các giới hạn này: Cố vấn học tập dùng `DISMISSED` kèm lý do.

## Câu hỏi mở

- ~~#8~~ chốt 2026-12-20: không tính buổi / bài / tài liệu trước lúc ghi danh (mục "Của em" ở trên).
- **Hỏi GVHD:** ngưỡng Đ2 (50%) và cách tính bài không nộp = 0; báo 2 con số (a)/(b) và (b) chỉ loại ca đã thỏa Đ1.

**Khối lượng cảnh báo trên dữ liệu mô phỏng** (Phase 18, ghi nhận — KHÔNG chỉnh ngưỡng theo): tuần 15 của `docs/du-lieu/HK2_2025` có 208/326 em (64%) mang dấu hiệu, trong khi nhãn "có nguy cơ" cuối kỳ khoảng 30–35% (tùy cách hiểu Đ3 — bảng ở `HK2_2025/README.md`, chờ GVHD chốt). Dữ liệu là mô phỏng nên con số không kết luận được gì về lớp thật, nhưng cho thấy bộ ngưỡng mặc định báo rộng. Việc chỉnh ngưỡng làm ở Phase 19 bằng dữ liệu thật và ý kiến GVHD.

## Gộp nguyên nhân & chống trùng cảnh báo (bước 7–9)

- **1 `Alert` / sinh viên / học kỳ** — gộp mọi dấu hiệu `(ruleCode, scopeId)`; tối đa 1 `Alert` chưa đóng / `(studentId, termId)`. `severity` = max các dấu hiệu hiện tại.
- Chưa có → tạo `OPEN` (thông báo). Đang mở → cập nhật; tăng mức → thông báo; lần chạy theo 1 học phần chỉ được TĂNG mức.
- **Dữ liệu quá hạn ≠ hết dấu hiệu**: lần chạy cả học kỳ giữ dấu hiệu `ATT-*` / `COMB-*` của học phần có điểm danh `STALE` ở lần chạy đó; tương tự giữ `ENG-*` / `COMB-*` của học phần có truy cập `STALE`.
- Đang mở mà không còn dấu hiệu → không tự đóng, ghi "lần đánh giá gần nhất không còn dấu hiệu". Đã đóng → mở lại khi có dấu hiệu MỚI hoặc NẶNG HƠN (`REOPENED`); `INVALIDATED` không mở lại.
- `asOf` cũ hơn `Alert.lastAsOf` → chỉ gắn bằng chứng. Hoàn tác lô làm mất hết dấu hiệu → `INVALIDATED`. Chạy lại (retry) không tạo `Alert` / thông báo trùng.
- Chạy lại theo tuần cho NCKH (Phase 16) dùng 1 học kỳ chạy lại riêng; email chỉ ra MailHog; người thực hiện là tài khoản hệ thống.
