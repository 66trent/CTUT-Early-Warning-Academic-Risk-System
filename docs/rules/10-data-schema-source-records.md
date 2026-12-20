# 10 — Data Schema Reference: Source Records (Data-Import Module)

Xem `00-project-context.md` và `09-data-schema-identity.md` trước (đặc biệt `Enrollment`). File này đặc tả các bảng dữ liệu nguồn — đầu vào duy nhất của `rule-engine`. Bảng theo sinh viên trỏ qua `enrollmentId`, KHÔNG trỏ thẳng `studentId` + `courseId`.

Phiên bản 2 (Phase 8a, chốt 2026-10-18): cột theo ảnh hệ thống của trường (điểm danh theo TIẾT; Moodle bài trắc nghiệm và bài nộp; bảng điểm học phần đã khóa). Cột file: xem `12-data-schema-ops.md`.

> **Bản 2 — đang chạy:** các mục từ "AttendanceSummary" tới "Quan hệ tóm tắt" mô tả code hiện tại. **Bản 3 — bảng + nạp ĐÃ cài (Phase 14, 2026-12-20), luật CHƯA dùng (Phase 17):** mục cuối "Thiết kế bản 3" — dữ liệu theo buổi / theo bài / theo ngày cho `08` bản 3. Bản 3 giữ `AttendanceSummary`, `CourseResult` làm nguồn cũ ngừng dùng (không xóa bảng, không nạp mới).

**Thời gian trong file nguồn** không ghi múi giờ → MUST hiểu là giờ Việt Nam (UTC+7). Cột chỉ có ngày (`ngay_chot`, `ngay_cong_bo`) → 00:00 giờ Việt Nam; `han_nop` chỉ có ngày → 23:59 giờ Việt Nam của ngày đó. Lưu `timestamptz` (UTC).

**Nạp lại là cập nhật, không nhân đôi**: mọi bảng upsert theo khóa nghiệp vụ (UNIQUE bên dưới). Audit Log ghi ở cấp lô nhập.

**Họ tên trong file** (`ho_dem`, `ten`) chỉ để đối chiếu, KHÔNG lưu vào các bảng này (tên lấy từ `Student`).

## AttendanceSummary — số liệu điểm danh tổng hợp tại 1 ngày chốt (đơn vị TIẾT)

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| enrollmentId | String (uuid) | NOT NULL | FK → Enrollment | |
| snapshotDate | DateTime | NOT NULL | | Ngày chốt (`ngay_chot`) |
| totalPeriods | Int | NOT NULL | | Tổng số tiết của học phần (`tong_so_tiet`, VD 45) — mẫu số `ATT-01` |
| excusedAbsence | Int | NOT NULL | | Số tiết vắng có phép, cộng dồn đến ngày chốt |
| unexcusedAbsence | Int | NOT NULL | | Số tiết vắng không phép, cộng dồn đến ngày chốt |
| sectionCode | String(30) | NOT NULL | | Mã lớp học phần của dòng (`ma_lop_hoc_phan`) |
| importBatchId | String (uuid) | NOT NULL | FK → ImportBatch | |
| createdAt | DateTime | NOT NULL | | |

RÀNG BUỘC: UNIQUE `(enrollmentId, snapshotDate)`. Nhập lại cùng ngày chốt → cập nhật; ngày khác → bản ghi mới; MUST NOT xóa snapshot ngày khác (`ATT-02` cần lịch sử). Validate: số nguyên ≥ 0, `totalPeriods` 1–500, `excusedAbsence + unexcusedAbsence ≤ totalPeriods`, sai → `OUT_OF_RANGE`. `snapshotDate` ngoài `[Term.startDate, Term.endDate]` → `TERM_MISMATCH`. Cột `ty_le_vang` (nếu có) chỉ đối chiếu: lệch quá 0,5 điểm % so với số tính lại → cảnh báo `ABSENCE_RATE_MISMATCH`.

## LmsActivity — 1 bài trên LMS của 1 lớp học phần

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| courseId | String(20) | NOT NULL | FK → Course | |
| termId | String(10) | NOT NULL | FK → Term | |
| sectionCode | String(30) | NOT NULL | | Lớp học phần (`ma_lop_hoc_phan`) |
| activityType | LmsActivityType (enum) | NOT NULL | | `QUIZ` (trắc nghiệm) / `ASSIGNMENT` (bài thực hành nộp file) |
| activityKey | String(100) | NOT NULL | | `ma_bai`; trống → tên bài chuẩn hóa (bỏ dấu, chữ thường, gộp khoảng trắng) |
| activityName | String(200) | NOT NULL | | `ten_bai` |
| dueAt | DateTime | NULL | | Hạn nộp (`han_nop`). BẮT BUỘC với `ASSIGNMENT`; tùy chọn với `QUIZ` |
| importBatchId | String (uuid) | NOT NULL | FK → ImportBatch | Lô cập nhật gần nhất |

RÀNG BUỘC: UNIQUE `(courseId, termId, sectionCode, activityType, activityKey)`. Mọi dòng của cùng 1 bài trong 1 file MUST có cùng `han_nop` (lệch → lỗi dòng `INVALID_FORMAT` "hạn nộp khác các dòng trước của cùng bài"). Nạp lại với hạn nộp khác (giảng viên gia hạn) → cập nhật + cảnh báo `DUE_DATE_CHANGED`.

## LmsQuizAttempt — 1 lượt làm bài trắc nghiệm

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| enrollmentId | String (uuid) | NOT NULL | FK → Enrollment | |
| activityId | String (uuid) | NOT NULL | FK → LmsActivity | Bài `QUIZ` |
| attemptNumber | Int | NOT NULL | | `lan_lam`; trống → thứ tự theo `startedAt` của sinh viên với bài đó TRONG file |
| startedAt | DateTime | NOT NULL | | |
| submittedAt | DateTime | NULL | | |
| durationMinutes | Float | NULL | | |
| score | Float | NULL | | |
| maxScore | Float | NULL | | `8/10` tách được |
| correctCount | Int | NULL | | Số câu làm đúng — chỉ hiển thị |
| totalQuestions | Int | NULL | | Tổng số câu — chỉ hiển thị |
| status | QuizAttemptStatus (enum) | NOT NULL | | `SUBMITTED`/`IN_PROGRESS`/`ABANDONED` |
| importBatchId | String (uuid) | NOT NULL | FK → ImportBatch | |

RÀNG BUỘC: UNIQUE `(enrollmentId, activityId, attemptNumber)`. Dòng `trang_thai = Chưa làm` KHÔNG tạo lượt làm (chỉ tạo `Enrollment` + `LmsActivity`) — bài bị bỏ được suy ra ở `rule-engine`. Validate: `0 ≤ score ≤ maxScore`, `submittedAt ≥ startedAt`, `0 ≤ correctCount ≤ totalQuestions`; `SUBMITTED` MUST có `submittedAt` và `score`. `startedAt` ngoài học kỳ → `TERM_MISMATCH`.

## LmsAssignmentSubmission — trạng thái nộp 1 bài thực hành của 1 sinh viên

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| enrollmentId | String (uuid) | NOT NULL | FK → Enrollment | |
| activityId | String (uuid) | NOT NULL | FK → LmsActivity | Bài `ASSIGNMENT` |
| status | SubmissionStatus (enum) | NOT NULL | | `ON_TIME` (Đã nộp) / `LATE` (Nộp trễ) / `NOT_SUBMITTED` (Chưa nộp) — theo file |
| submittedAt | DateTime | NULL | | BẮT BUỘC khi `ON_TIME`/`LATE` (chống rò rỉ thời gian: biết đã nộp TẠI `asOf`) |
| extendedDueAt | DateTime | NULL | | Hạn nộp riêng (gia hạn) — cột tùy chọn `han_rieng` (Phase 10b). NULL = theo `LmsActivity.dueAt`. Trễ/đúng hạn và cảnh báo `SUBMISSION_STATUS_MISMATCH` so với hạn riêng nếu có |
| importBatchId | String (uuid) | NOT NULL | FK → ImportBatch | |

RÀNG BUỘC: UNIQUE `(enrollmentId, activityId)` — nạp lại cập nhật trạng thái (Chưa nộp → Nộp trễ). `ON_TIME` mà `submittedAt > dueAt`, hoặc `LATE` mà `submittedAt ≤ dueAt` → cảnh báo `SUBMISSION_STATUS_MISMATCH` (nạp theo thời điểm nộp). KHÔNG lưu điểm (giảng viên có thể chưa chấm).

## CourseResult — kết quả 1 học phần đã khóa điểm

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| enrollmentId | String (uuid) | NOT NULL | FK → Enrollment, UNIQUE | 1 kết quả / `Enrollment` |
| processScore | Float | NULL | | Điểm thường xuyên, thang 10 — chỉ hiển thị |
| examScore | Float | NULL | | Điểm cuối kỳ, thang 10 — chỉ hiển thị |
| letterGrade | String(2) | NOT NULL | | Thang 9 mức (Quy chế 336): 9,5–10 `A+` · 8,5–9,4 `A` · 8,0–8,4 `B+` · 7,0–7,9 `B` · 6,5–6,9 `C+` · 5,5–6,4 `C` · 5,0–5,4 `D+` · 4,0–4,9 `D` · < 4 `F` |
| passed | Boolean | NOT NULL | | `letterGrade != 'F'` |
| eligibleForExam | Boolean | NULL | | `duoc_du_thi` (Không = bị cấm thi) |
| absentFromExam | Boolean | NULL | | `vang_thi` |
| importBatchId | String (uuid) | NOT NULL | FK → ImportBatch | Lô cập nhật gần nhất |
| publishedAt | DateTime | NOT NULL | | `ngay_cong_bo`; trống thì = lúc nạp. Dùng cho mốc `asOf` |
| importedAt | DateTime | NOT NULL | | |

KHÔNG lưu điểm hệ 4 — `rule-engine` quy đổi từ `letterGrade` theo `gradeScale` (`08`). Cột `thang_diem_4` của file chỉ đối chiếu: lệch quy đổi → cảnh báo `GRADE_POINT_MISMATCH`. `diem_chu` ∉ thang 9 mức → `INVALID_FORMAT`.

RÀNG BUỘC: chỉ nạp khi học phần đã khóa điểm (người dùng chốt 2026-10-18 — không còn điểm giữa kỳ). Có kết quả → cập nhật `Enrollment.attemptOutcome` (`PASSED`/`FAILED`) và `enrollmentStatus = COMPLETED`. Nạp lại với điểm khác (đính chính) → cập nhật. Điểm thang 10 trong `[0, 10]`, sai → `OUT_OF_RANGE`. `ngay_cong_bo` có thể sau ngày kết thúc học kỳ. MUST NOT ghi `Student.officialAcademicStatus`.

**Tính lại lần học**: khi `attemptOutcome` của 1 `Enrollment` thay đổi, MUST tính lại `attemptNumber` của các `Enrollment` cùng `(studentId, courseId)` ở học kỳ SAU (theo `Term.startDate`) trong cùng transaction.

## Quan hệ tóm tắt

`Enrollment 1—n AttendanceSummary, LmsQuizAttempt, LmsAssignmentSubmission` · `Enrollment 1—0..1 CourseResult` · `LmsActivity 1—n LmsQuizAttempt, LmsAssignmentSubmission` · `Course, Term 1—n LmsActivity` · tất cả `n—1 ImportBatch`.

## Thiết kế bản 3 — ĐÃ cài bảng + nạp (Phase 14, 2026-12-20; migration `Phase14SessionData`)

Đầu vào của `08` bản 3 (duyệt 2026-12-19). Nguồn: **bộ dữ liệu chuẩn** do lệnh ghép 4 file của giảng viên sinh ra (Phase 15) hoặc do đồng bộ Moodle sinh ra (demo) — cùng 1 định dạng, cùng 1 đường nạp (`12`). Mọi bảng giữ quy tắc chung của file này: trỏ qua `enrollmentId` (bảng theo sinh viên), upsert theo khóa nghiệp vụ, có `importBatchId`, không lưu họ tên.

**Nguyên tắc chung bản 3:**
- **Mã ổn định** cho buổi / bài / tài liệu / nhóm: KHÔNG dùng id nội bộ của Moodle (đổi mỗi lần khôi phục sao lưu → bài bị nhân đôi, sinh "bỏ bài" ảo). Id nội bộ chỉ lưu ở `sourceRef` để tra cứu.
- **Mốc thời gian chống rò rỉ** (`08` mục "Thời điểm tính"): mỗi bản ghi có thời điểm phát sinh khi nguồn có (`sourceCreatedAt`, `recordedAt`, `setAt`, `gradedAt`, `firstSubmittedAt`, `addedAt`, `postedAt`, `firstViewedAt`); NULL = nguồn không có → luật xử lý theo `08` (giới hạn đã ghi). Lệnh chạy lại theo tuần cắt dữ liệu theo đúng các cột này (`12`).
- **"Áp dụng cho ai"**: không có dòng giới hạn = cả lớp học phần; có = chỉ nhóm / sinh viên được liệt kê. Em không thuộc đối tượng → buổi / bài / tài liệu không tồn tại với em.
- Bộ dữ liệu chuẩn KHÔNG chứa họ tên, tên đăng nhập, IP. Lệnh ghép KHÔNG đọc cột IP của nhật ký (người dùng chốt 2026-12-20: bỏ hẳn cờ "bấm điểm danh ngoài mạng trường" — không biết dải IP trường, luật không dùng; cột `offCampus` xóa ở migration `Phase15DropOffCampus`).

### SectionGroup + SectionGroupMember — nhóm trong 1 lớp học phần

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| id | String (uuid) | NOT NULL | PK |
| termId / courseId / sectionCode | String(10) / String(20) / String(30) | NOT NULL | Lớp học phần của nhóm |
| groupKey | String(100) | NOT NULL | Mã ổn định: ID number của nhóm nếu có, không thì tên nhóm chuẩn hóa (bỏ dấu, chữ thường, gộp khoảng trắng) |
| groupName | String(100) | NOT NULL | Hiển thị |
| importBatchId | String (uuid) | NOT NULL | |

UNIQUE `(termId, sectionCode, groupKey)`. `SectionGroupMember` = `(groupId, enrollmentId, importBatchId)`, UNIQUE `(groupId, enrollmentId)`; 1 em có thể ở nhiều nhóm. Thành viên theo danh sách nhóm hiện tại của khóa (giới hạn "đổi nhóm giữa kỳ" — `08`). Nhóm của nhóm (grouping Moodle) được lệnh ghép trải ra thành từng nhóm.

### ClassSession — 1 buổi học (thay mẫu số theo tiết của `AttendanceSummary`)

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| id | String (uuid) | NOT NULL | PK |
| termId / courseId / sectionCode | | NOT NULL | Như `SectionGroup` |
| sessionKey | String(100) | NOT NULL | Mã ổn định: giờ bắt đầu `YYYY-MM-DDTHH:mm` (giờ Việt Nam) + `\|<groupKey>` nếu buổi theo nhóm. Giảng viên đổi giờ buổi = buổi mới (giới hạn) |
| startAt | DateTime | NOT NULL | Trong học kỳ, sai → `TERM_MISMATCH` |
| durationMinutes | Int | NOT NULL | 1–600, sai → `OUT_OF_RANGE`. Luật đếm theo buổi (`08`); thời lượng dùng cho lúc kết thúc buổi (`ENG-03`) và kiểm tra chất lượng "thời lượng buổi không đều" |
| groupId | String (uuid) | NULL | FK → `SectionGroup`; NULL = buổi của cả lớp |
| sourceCreatedAt | DateTime | NULL | Lúc giảng viên tạo buổi (nếu nguồn có) — `T` tại `asOf` |
| description | String(255) | NULL | Chỉ hiển thị |
| sourceRef | String(50) | NULL | Id nội bộ nguồn, chỉ tra cứu |
| importBatchId | String (uuid) | NOT NULL | |

UNIQUE `(termId, sectionCode, sessionKey)`. Buổi chờ / bỏ sót / nghi lỗi KHÔNG lưu cờ — `rule-engine` suy ra tại `asOf` (`08`).

### SessionAttendance — trạng thái điểm danh của 1 em ở 1 buổi

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| id | String (uuid) | NOT NULL | PK |
| enrollmentId | String (uuid) | NOT NULL | FK → Enrollment |
| sessionId | String (uuid) | NOT NULL | FK → ClassSession. Em phải thuộc nhóm của buổi (buổi theo nhóm), sai → `NOT_IN_AUDIENCE` |
| mark | AttendanceMark (enum) | NOT NULL | `P`/`L`/`E`/`A` (`00`) — ghép từ ký hiệu gốc qua `AttendanceStatusMap` |
| rawAcronym | String(10) | NOT NULL | Ký hiệu gốc trong file / Moodle |
| recordedAt | DateTime | NULL | Lúc ghi / sửa gần nhất nếu nguồn có |
| selfMarked | Boolean | NULL | Sinh viên tự bấm (nhật ký) |
| importBatchId | String (uuid) | NOT NULL | |

UNIQUE `(enrollmentId, sessionId)` — 2 trạng thái cho 1 em 1 buổi trong cùng lô → `DUPLICATE` (`08`: `INVALID`). Ô trống trong file điểm danh → KHÔNG tạo dòng (không biết). Ký hiệu chưa có trong bảng ghép đã xác nhận → lỗi dòng `UNMAPPED_STATUS` + kiểm tra chất lượng "ký hiệu lạ".

### AttendanceStatusMap — ghép ký hiệu điểm danh theo từng khóa

`(termId, sectionCode, acronym String(10), description String(100) NULL, mark AttendanceMark, guessed Boolean, confirmedBy String(20) NULL → User, confirmedAt DateTime NOT NULL)`, UNIQUE `(termId, sectionCode, acronym)`. **Chỉ có dòng khi Admin ĐÃ xác nhận** (chốt khi cài 2026-12-20) — là cấu hình, KHÔNG có `importBatchId`, hoàn tác lô không xóa; `guessed = true` khi Admin giữ đúng gợi ý. Gói tiếng Việt / giảng viên có thể đổi ký hiệu → hệ thống gợi ý theo cột `trang_thai` của file, rồi mô tả, rồi ký hiệu (tiếng Việt + tiếng Anh; bảng gợi ý ở `12` — kiểm lại khi có Moodle demo tiếng Việt), Admin xác nhận ở màn xem trước; còn ký hiệu chưa xác nhận thì không xác nhận nạp được. Ghép đã xác nhận không sửa trên giao diện. Thay biến `MOODLE_EXCUSED_ACRONYMS` / `MOODLE_UNEXCUSED_ACRONYMS` của bản 2 ở đường mới. Ghi Audit Log `ATTENDANCE_STATUS_MAP_CONFIRMED`.

### LmsActivity — thêm cột (bản 3)

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| activityKey | (giữ) | | **Quy tắc mới:** ID number giảng viên đặt cho hoạt động nếu có; không có → `<QUIZ\|ASSIGNMENT>\|<tên chuẩn hóa>\|<hạn chung YYYY-MM-DDTHH:mm hoặc khong-han>`. Mã `Q123`/`A456` của đồng bộ bản 2 giữ cho dữ liệu cũ |
| dueAt | (giữ) | NULL | Bản 3 cho phép NULL cả với `ASSIGNMENT` (bài không có hạn → không bao giờ "đến hạn" — kiểm tra chất lượng) |
| opensAt | DateTime | NULL | Giờ "cho nộp từ" / giờ mở trắc nghiệm (`LMS-07`) |
| addedAt | DateTime | NULL | Lúc bài được thêm vào khóa (sao lưu) — `LMS-07` khi không có `opensAt`, "khóa ít bài" tại `asOf` |
| maxScore | Float | NULL | Điểm tối đa của bài (sổ điểm) |
| restricted | Boolean | NOT NULL, default `false` | `true` = chỉ áp dụng cho đối tượng trong `ContentAudience` |
| sourceRef | String(50) | NULL | Id nội bộ (chỉ tra cứu) |

### ContentAudience — bài / tài liệu áp dụng cho ai

`(id, activityId NULL → LmsActivity, resourceId NULL → LearningResource, groupId NULL → SectionGroup, enrollmentId NULL → Enrollment, importBatchId)`. CHECK: đúng 1 trong (`activityId`, `resourceId`) và đúng 1 trong (`groupId`, `enrollmentId`). Nguồn: giới hạn truy cập theo nhóm / nhóm của nhóm / sinh viên trong sao lưu khóa. Giới hạn theo điều kiện khác (ngày, điểm, hoàn thành) KHÔNG đổi "áp dụng cho ai" — giới hạn theo ngày chỉ đổi lúc đăng của tài liệu; điều kiện lạ → kiểm tra chất lượng. Buổi học không dùng bảng này (`ClassSession.groupId`).

### LmsDueOverride — hạn riêng theo nhóm / gia hạn cá nhân

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| id | String (uuid) | NOT NULL | PK |
| activityId | String (uuid) | NOT NULL | FK → LmsActivity (trắc nghiệm hoặc nộp bài) |
| groupId / enrollmentId | String (uuid) | NULL | Đúng 1 trong 2 (CHECK) |
| dueAt | DateTime | NOT NULL | Hạn riêng |
| setAt | DateTime | NULL | Lúc cấp / đặt (nhật ký). NULL → coi như đặt trước hạn chung (giới hạn `08`) |
| importBatchId | String (uuid) | NOT NULL | |

UNIQUE `(activityId, groupId)` và `(activityId, enrollmentId)` (partial). Thứ tự: cá nhân > nhóm của em > hạn chung (`08`). Em thuộc nhiều nhóm có hạn riêng khác nhau → lệnh ghép / đồng bộ tính hạn của em theo đúng quy tắc của Moodle và ghi thành dòng cá nhân + kiểm tra chất lượng. Bản 3 thay `LmsAssignmentSubmission.extendedDueAt` (giữ cho dữ liệu bản 2).

### LmsQuizAttempt, LmsAssignmentSubmission — bản 3

- `LmsQuizAttempt`: giữ bảng. Đường 4 file lấy lượt từ nhật ký (bắt đầu, nộp — có giây, `LMS-08`), KHÔNG có điểm từng lượt → `score`, `maxScore` NULL (điểm ở `LmsGrade`); bản 3 nới ràng buộc "`SUBMITTED` MUST có `score`". `attemptNumber` = thứ tự `startedAt` của em với bài đó — lệnh ghép đánh số, ghi cột `lan_thu` (bắt buộc, khóa upsert `(enrollmentId, activityId, attemptNumber)`); `nop_luc` trống → `IN_PROGRESS`.
- `LmsAssignmentSubmission`: thêm `firstSubmittedAt` (DateTime NULL) — lần nộp đầu trong nhật ký; `submittedAt` = lần sửa cuối. Luật dùng `firstSubmittedAt` nếu có (`08` giới hạn). Bản 3 không tạo dòng `NOT_SUBMITTED` (bỏ bài suy ra từ thiếu nộp); `status` chỉ hiển thị — luật tính lại đúng / trễ theo hạn của em tại `asOf`.

### LmsGrade — điểm 1 bài của 1 em

`(id, enrollmentId, activityId, score Float, maxScore Float NULL — NULL thì lấy LmsActivity.maxScore, gradedAt DateTime NULL, source String(20) GRADEBOOK / MOODLE_WS, importBatchId)`, UNIQUE `(enrollmentId, activityId)`. `0 ≤ score ≤ maxScore`, sai → `OUT_OF_RANGE`. `gradedAt`: nộp bài = lúc chấm trong nhật ký; trắc nghiệm = lúc nộp lượt cuối của em (`08`). Ô trống / "-" trong sổ điểm = chưa có điểm → KHÔNG tạo dòng (Đ2 tính 0 cho bài có điểm mà em không nộp — tính ở công cụ chấm, không ghi 0 vào bảng). Bản 2 không lưu điểm bài thực hành; bản 3 có.

### LearningResource + ResourceView — tài liệu và lượt mở

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| id | String (uuid) | NOT NULL | PK |
| termId / courseId / sectionCode | | NOT NULL | |
| resourceKey | String(150) | NOT NULL | ID number nếu có, không thì `<loại>\|<tên chuẩn hóa>` |
| resourceType | String(20) | NOT NULL | `FILE`/`URL`/`PAGE`/`FOLDER`/`BOOK`/`OTHER` (union + Zod) |
| name | String(255) | NOT NULL | |
| postedAt | DateTime | NOT NULL | Lúc hiện cho sinh viên = lúc thêm vào khóa, hoặc ngày mở của giới hạn theo ngày nếu muộn hơn |
| restricted | Boolean | NOT NULL, default `false` | Xem `ContentAudience` |
| sourceRef | String(50) | NULL | |
| importBatchId | String (uuid) | NOT NULL | |

UNIQUE `(termId, sectionCode, resourceKey)`. Tài liệu ẩn với sinh viên không nạp. `ResourceView` = `(enrollmentId, resourceId, firstViewedAt DateTime NOT NULL, importBatchId)`, UNIQUE `(enrollmentId, resourceId)` — chỉ lượt mở ĐẦU TIÊN (số lần mở cả kỳ là dữ liệu tương lai, không lưu).

### DailyActivity — tổng hợp nhật ký khóa theo ngày

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| id | String (uuid) | NOT NULL | PK |
| enrollmentId | String (uuid) | NOT NULL | FK → Enrollment |
| activityDate | DateTime (date) | NOT NULL | Ngày giờ Việt Nam |
| learningActions | Int | NOT NULL | Số thao tác học (`08`: tài liệu / đường dẫn, trắc nghiệm, nộp bài, diễn đàn) |
| courseViews | Int | NOT NULL | Số lần xem trang khóa (không phải thao tác học) |
| attendanceActions | Int | NOT NULL | Số thao tác điểm danh |
| totalEvents | Int | NOT NULL | Mọi sự kiện của em trong khóa (đáp án Đ3) |
| firstLearningAt / lastLearningAt | DateTime | NULL | Thao tác học đầu / cuối trong ngày — `ENG-01` so với `startAt` của buổi cùng ngày |
| importBatchId | String (uuid) | NOT NULL | |

UNIQUE `(enrollmentId, activityDate)`; chỉ ngày có ≥ 1 sự kiện. KHÔNG lưu từng dòng nhật ký. **Bảng ghép sự kiện → loại thao tác (chốt Phase 15, 2026-12-20):** phân loại theo cột **Description** của nhật ký (Moodle luôn ghi tiếng Anh, tên sự kiện thì được dịch → không phụ thuộc gói ngôn ngữ) + loại hoạt động tra trong sao lưu theo id hoạt động:

| Sự kiện | Loại |
|---|---|
| Xem trang khóa (`viewed the course with id`) | `courseViews` |
| Tự điểm danh (`Student with id … took attendance`) hoặc mọi sự kiện của hoạt động `attendance` | `attendanceActions` |
| Mọi sự kiện của hoạt động `resource`, `url`, `page`, `folder`, `book`, `imscp`, `quiz`, `assign`, `forum` (xem, làm, nộp, đăng bài) | `learningActions` |
| Còn lại (xem điểm, hồ sơ, danh sách thành viên, hoạt động loại khác — báo cáo liệt kê loại khác để bổ sung) | chỉ vào `totalEvents` |

`ResourceView` = lần xem đầu của hoạt động tài liệu (`viewed the '<loại>' activity …`).

### SectionSourceCoverage — nguồn phủ tới đâu (độ mới nhóm truy cập)

`(termId, sectionCode, source String(20) TEACHER_FILES / MOODLE_WS, logFrom, logUntil, backupAt, attendanceExportedAt, gradebookExportedAt — DateTime NULL, plannedActivityCount Int NULL, importBatchId)`, UNIQUE `(termId, sectionCode)`. `plannedActivityCount` = số bài cả học kỳ theo sao lưu cuối kỳ — CHỈ để xét "khóa ít bài" (`08`). `logUntil` = nhật ký phủ tới — truy cập `STALE` khi `logUntil < asOf − logLagDays` (`08`); chạy lại tuần k ghi `min(logUntil thật, asOf)`.

### Quan hệ bản 3

`Enrollment 1—n SessionAttendance, SectionGroupMember, LmsGrade, ResourceView, DailyActivity, LmsDueOverride (cá nhân), ContentAudience (cá nhân)` · `ClassSession 1—n SessionAttendance` · `SectionGroup 1—n SectionGroupMember, ClassSession, LmsDueOverride, ContentAudience` · `LmsActivity 1—n LmsGrade, LmsDueOverride, ContentAudience` · `LearningResource 1—n ResourceView, ContentAudience` · tất cả `n—1 ImportBatch`.
