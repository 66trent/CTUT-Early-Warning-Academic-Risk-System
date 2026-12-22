# 00 — Project Context & Domain Glossary

Nguồn sự thật duy nhất về nghiệp vụ và mô hình dữ liệu của dự án. Mọi rule khác trong `docs/rules/` giả định agent đã đọc file này. Không định nghĩa lại các khái niệm dưới đây ở nơi khác — chỉ tham chiếu tên.

## Hệ thống là gì

CTUT-EWARS (Early Warning Academic Risk System): hệ thống phát hiện dấu hiệu rủi ro học tập của sinh viên dựa trên luật nghiệp vụ có thể cấu hình.

> **Hai bản — đọc đúng bản. Chạy song song tới Phase 18** (người dùng chốt 2026-12-20). **Bản 2** (Phase 8a, chốt 2026-10-18 theo ảnh hệ thống trường + Quy chế 336/QĐ-ĐHKTCN) — dùng cho **học kỳ thường**: 12 luật, nguồn = điểm danh tổng hợp (theo tiết), LMS (bài trắc nghiệm + trạng thái nộp bài thực hành), kết quả học phần đã khóa điểm; đặc tả lưu ở `docs/rules/_luu-tru/08-business-rules-catalog-v2.md`. **Bản 3** (cho NCKH, người dùng duyệt 2026-12-19; cài xong Phase 14–17, 2026-12-20) — dùng cho **học kỳ chạy lại** (`Term.isReplay`): 14 luật ở `08`, chỉ dùng tương tác trên Moodle — điểm danh từng buổi, bài (trắc nghiệm + nộp bài), truy cập theo ngày; mô hình dữ liệu ở các mục "bản 3" của `09`–`12`. Phase 18 chuyển đồng bộ Moodle sang bản 3 rồi xóa bản 2. Ở file này, mục nào không ghi bản là chung cho cả hai.

Nguồn điểm danh + LMS từ Phase 10 (chốt hướng 2026-11-07; 10a–10c xong — Chạy tay + Tự động): ngoài nạp file, đồng bộ CHỈ ĐỌC từ Moodle (Web service REST + plugin `local_ewars` đẩy sự kiện; chế độ Tự động / Chạy tay) — thiết kế ở `docs/tich-hop-moodle.md`. Kết quả học phần vẫn chỉ nạp file.

Định hướng NCKH (chốt 2026-12-18, CHƯA cài): bỏ nguồn kết quả học phần / điểm học lực, điểm danh theo buổi, thêm dữ liệu truy cập Moodle, kết hợp học máy với hệ luật ("rule engine tự viết" vẫn giữ; học máy là phiên bản luật đặc biệt, chỉ tham khảo). Dữ liệu thật HK2 2026–2027 từ 4–5 lớp học phần; HK2 CHỈ THU dữ liệu, không gửi cảnh báo trong kỳ (sửa 18/12 tối). Chốt 19/12: không có quyền quản trị EL → cuối kỳ mỗi GV gửi 4 file (sao lưu khóa không kèm sinh viên, điểm danh, sổ điểm, nhật ký) → lệnh terminal ghép thành bộ dữ liệu chuẩn + báo cáo kiểm tra chéo; danh sách lớp học phần + lớp sinh hoạt thật do người dùng xin → nhập sinh viên như hiện nay; chạy lại bằng lệnh terminal **theo từng tuần học** (không bỏ tuần nghỉ), tạo cảnh báo thật trong 1 học kỳ chạy lại riêng; mọi tệp xuất cho nghiên cứu chỉ có mã giả. Bộ luật bản 3 cho hướng này đã duyệt 2026-12-19 (`08`). Chi tiết: `docs/nckh-sv/DINH_HUONG_NCKH_CHOT.md`, đánh giá + lộ trình Phase 13–19: `docs/nckh-sv/DANH_GIA_HE_THONG_TRUOC_NCKH.md` (2 file này giữ ở máy, không lên repo).

Tên hiển thị của hệ thống (giao diện, email, tiêu đề trang) đọc từ biến môi trường `NEXT_PUBLIC_APP_NAME` — MUST NOT ghi cứng ở nhiều nơi.

## Ranh giới phạm vi — bất biến, không được vi phạm dưới bất kỳ lý do nào

Hệ thống CHỈ được: (1) phát hiện dấu hiệu, (2) tạo cảnh báo sớm, (3) gửi cảnh báo tới CVHT, (4) cho phép CVHT xác nhận/xử lý — kể cả gửi email cho sinh viên do CVHT CHỦ ĐỘNG bấm gửi (Phase 12, người dùng chốt 2026-12-15; hệ thống KHÔNG BAO GIỜ tự gửi email cảnh báo cho sinh viên). ADMIN chỉ giám sát (chỉ đọc), không xử lý cảnh báo.

Hệ thống KHÔNG BAO GIỜ được tự động ghi hoặc sửa trạng thái học vụ chính thức của sinh viên (`Student.officialAcademicStatus`). Trường này chỉ được cập nhật một chiều từ hệ thống quản lý đào tạo (SIS) bên ngoài. Mọi cảnh báo do hệ thống tạo ra là tham khảo (`Alert.isReferenceOnly = true`), không phải quyết định hành chính.

## Tech stack

Next.js 16 (App Router, fullstack) · PostgreSQL · TypeORM · Better Auth · BullMQ + Redis (job nền) · Rule Engine tự viết (không dùng thư viện luật ngoài) · Tailwind CSS 4 + shadcn/ui · Recharts qua shadcn Chart (biểu đồ) · Nodemailer + SMTP nội bộ · Docker.

Phiên bản chốt ở Phase 0: Node 22 · TypeScript 5.9 (chưa dùng TS 7) · TypeORM 0.3.x (chưa dùng 1.x — cần kiểm chứng decorator) · Zod 4 · BullMQ 6 · Tailwind 4 · ESLint 9. Biểu đồ: Recharts + component `Chart` của shadcn/ui (người dùng chốt 2026-10-13 — Tremor 3 chỉ nhận React 18, dự án dùng React 19).

## Vai trò người dùng (roles) và phạm vi truy cập dữ liệu

| Role             | Phạm vi được xem/sửa                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `STUDENT`        | Chỉ dữ liệu của chính mình (`Student.id === session.user.studentId`)                                                                                                                                   |
| `ADVISOR` (CVHT) | Chỉ sinh viên thuộc lớp sinh hoạt có `AdministrativeClass.advisorId === session.user.id` tại thời điểm hiện tại; xử lý `Alert`, ghi `Intervention`                                                     |
| `ADMIN`          | Quản trị tài khoản, nhập CSV, cấu hình + chạy thử + kích hoạt luật, xem toàn bộ cảnh báo ở chế độ CHỈ ĐỌC (không xử lý `Alert`, không ghi `Intervention`). KHÔNG có quyền ghi `officialAcademicStatus` |

Cách có tài khoản: `STUDENT` chỉ đăng nhập Google OAuth bằng email `@student.ctuet.edu.vn`, và chỉ khi Admin đã nhập hồ sơ. `ADVISOR` tự đăng ký ở trang đăng nhập → `PENDING_APPROVAL` → Admin duyệt. `ADMIN` đầu tiên tạo bằng seed (thông tin đọc từ biến môi trường); Admin khác do Admin tạo. Không ai tự chọn vai trò khi đăng ký.

## Quy trình vận hành — thứ tự dữ liệu bắt buộc

**Bản 2 — đang chạy:**

1. Dữ liệu nền (đầu khóa): Khoa (seed) → duyệt CVHT → Lớp sinh hoạt + gán CVHT → nhập Sinh viên.
2. Mỗi học kỳ (1 năm học = 3 học kỳ chính HK1–HK3, không có hè): tạo `Term` + đặt `isCurrent`. KHÔNG nhập lớp học phần hay đăng ký học phần riêng — `Course` và `Enrollment` tự sinh từ dữ liệu nguồn.
3. Trong học kỳ (hằng tuần): nhập điểm danh tổng hợp + bài trắc nghiệm + trạng thái nộp bài thực hành → chạy đánh giá → `Alert` → CVHT xử lý → sinh viên xem. Học phần nào khóa điểm thì nhập kết quả học phần đó ngay (`ACA-01` báo không đạt).
4. Cuối kỳ: đủ kết quả các học phần → đánh giá (`ACA-02/03/04`) → chốt học kỳ (lần chạy cuối `TERM_CLOSING` rồi `closedAt`). Kết quả không đạt là căn cứ nhận diện học lại ở học kỳ sau (`COMB-02`).

**Bản 3 — đã cài cho học kỳ chạy lại** (Phase 14–17; NCKH HK2 2026–2027: chỉ thu dữ liệu trong kỳ, chạy lại sau kỳ; bước 5 làm ở Phase 18):

1. Dữ liệu nền như bản 2: danh sách lớp học phần + lớp sinh hoạt thật (người dùng xin) → lớp sinh hoạt → nhập Sinh viên.
2. Cuối kỳ mỗi giảng viên gửi 4 file (sao lưu khóa không kèm sinh viên, điểm danh, sổ điểm, nhật ký khóa) → **lệnh ghép** (terminal, Phase 15) → **bộ dữ liệu chuẩn** của từng lớp học phần + báo cáo kiểm tra chéo. Bộ dữ liệu chuẩn KHÔNG chứa họ tên, chỉ MSSV (`12`).
3. Tạo **học kỳ chạy lại** riêng (`Term.isReplay`, `09`) → **lệnh chạy lại tuần k** (terminal, Phase 16): nạp phần bộ dữ liệu chuẩn phát sinh tới hết tuần k (đường nạp 2 bước như mọi lô, tự xác nhận) → đánh giá với `asOf` = hết tuần k → `Alert` thật, email chỉ ra MailHog, người thực hiện = tài khoản hệ thống. Lặp tuần 1 → hết kỳ; "làm lại từ đầu" chỉ xóa học kỳ chạy lại.
4. Xuất cho nghiên cứu (Phase 19): chỉ mã giả; bảng ghép mã thật ↔ mã giả để riêng ngoài hệ thống.
5. Demo / triển khai về sau: đồng bộ Moodle (web service) ghi thẳng vào các bảng theo buổi / theo bài / theo ngày (thay 3 file theo tiết). KHÔNG còn nạp kết quả học phần, chốt học kỳ không còn bước học lực.

Mỗi bước MUST từ chối dữ liệu tham chiếu tới thứ chưa tồn tại ở bước trước (VD: `mssv` chưa có trong danh sách sinh viên), ghi vào `ImportErrorRow`. Ngoại lệ duy nhất được tự tạo: `Course` và `Enrollment` (xem `09`). Ngoại lệ ghi lỗi (Phase 10b, người dùng chốt 2026-11-08): đồng bộ Moodle BỎ QUA + đếm riêng sinh viên Moodle chưa có trong EWARS, không ghi `ImportErrorRow` (xem `12`).

## Mô hình dữ liệu cốt lõi (entity glossary)

| Entity                               | Định nghĩa                                                                                                                                                                                                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Department` / `AdministrativeClass` | Khoa / lớp sinh hoạt (VD: `KTPM2311`). CVHT được gán ở cấp lớp sinh hoạt.                                                                                                                                                                                                           |
| `Student`                            | Hồ sơ sinh viên, thuộc 1 lớp sinh hoạt. `officialAcademicStatus` là bản sao chỉ-đọc từ SIS.                                                                                                                                                                                         |
| `Enrollment`                         | Sinh viên × học phần × học kỳ, tự sinh khi dữ liệu nguồn đầu tiên của cặp `(mssv, ma_hoc_phan)` được nạp. Có `attemptNumber` (lần học thứ mấy, tính từ các lần rớt trước) và `enrollmentStatus` (`REGISTERED`/`WITHDRAWN`/`COMPLETED`). **Mọi dữ liệu nguồn trỏ qua `Enrollment`.** |
| `Course`                             | Học phần (mã, tên, số tín chỉ). Không quản lý lớp học phần hay lịch học.                                                                                                                                                                                                            |
| `AttendanceSummary`                  | **Bản 2.** Số liệu điểm danh tổng hợp của 1 `Enrollment` tại 1 ngày chốt, đơn vị TIẾT: tổng số tiết học phần, tiết vắng có phép, tiết vắng không phép. Giữ mọi ngày chốt để so sánh. Bản 3: nguồn cũ ngừng dùng (giữ bảng + dữ liệu). |
| `LmsActivity` / `LmsQuizAttempt` / `LmsAssignmentSubmission` | 1 bài LMS (trắc nghiệm hoặc nộp bài, có hạn nộp) / 1 lượt làm bài trắc nghiệm / trạng thái nộp 1 bài. Bài bị bỏ được suy ra, không lưu. Bản 3 thêm: mã bài ổn định, bài áp dụng cho ai, giờ mở nộp, lúc thêm bài, lần nộp đầu (`10`). |
| `CourseResult`                       | **Bản 2.** Kết quả 1 học phần đã khóa điểm: điểm thường xuyên, điểm cuối kỳ, điểm chữ, đạt/không đạt, được dự thi, vắng thi. Bản 3: không còn thu (giữ bảng + dữ liệu). |
| `ClassSession` / `SessionAttendance` | **Bản 3, Phase 14 (luật chưa dùng).** 1 buổi học của 1 lớp học phần (bắt đầu, thời lượng, nhóm, mã ổn định) / trạng thái điểm danh của 1 `Enrollment` ở 1 buổi (`P`/`L`/`E`/`A`). Thay `AttendanceSummary`. |
| `SectionGroup` / `ContentAudience`   | **Bản 3, Phase 14 (luật chưa dùng).** Nhóm trong 1 lớp học phần (VD nhóm thực hành) + thành viên / buổi, bài, tài liệu áp dụng cho nhóm hay sinh viên nào (không có dòng = cả lớp). |
| `LmsDueOverride` / `LmsGrade`        | **Bản 3, Phase 14 (luật chưa dùng).** Hạn riêng theo nhóm hoặc gia hạn cá nhân (kèm lúc đặt) / điểm 1 bài của 1 `Enrollment` (kèm lúc có điểm). |
| `LearningResource` / `ResourceView` / `DailyActivity` | **Bản 3, Phase 14 (luật chưa dùng).** Tài liệu đăng trên khóa / lượt mở đầu tiên của 1 sinh viên / tổng hợp nhật ký khóa theo `Enrollment` × ngày (thao tác học, xem trang khóa, thao tác điểm danh). |
| `Rule`                               | Định danh 1 luật nghiệp vụ (VD: `ATT-01`), không chứa ngưỡng cụ thể.                                                                                                                                                                                                                |
| `RuleVersion`                        | Phiên bản cụ thể của 1 `Rule`: ngưỡng, trọng số, `severity`, `status` (`DRAFT`/`ACTIVE`/`INACTIVE`/`ARCHIVED`). Sửa ngưỡng luôn tạo phiên bản mới, không ghi đè.                                                                                                                    |
| `RuleTrigger`                        | 1 bằng chứng: 1 lần 1 `RuleVersion` đúng với dữ liệu của 1 sinh viên. Không hiển thị trực tiếp cho người dùng — là input để tạo `Alert`.                                                                                                                                            |
| `EvaluationRun`                      | 1 lần chạy đánh giá (tự động sau nhập hoặc Admin bấm), có tiến độ và tóm tắt.                                                                                                                                                                                                       |
| `RiskScoreLog`                       | Điểm rủi ro tổng hợp có trọng số của 1 sinh viên tại 1 thời điểm, kèm `dataCompletenessLevel`.                                                                                                                                                                                      |
| `Alert`                              | Hồ sơ cảnh báo — cái CVHT thực sự thấy và xử lý. Gộp nhiều `RuleTrigger`. `status`: `OPEN`/`ACKNOWLEDGED`/`IN_PROGRESS`/`RESOLVED`/`DISMISSED`/`INVALIDATED`/`REOPENED`.                                                                                                            |
| `Intervention`                       | 1 hành động can thiệp của CVHT gắn với 1 `Alert`.                                                                                                                                                                                                                                   |
| `Notification`                       | 1 lượt gửi thông báo (`IN_APP`/`EMAIL`) gắn với 1 `Alert`.                                                                                                                                                                                                                           |
| `ImportBatch` / `ImportErrorRow`     | 1 lô nhập dữ liệu và các dòng lỗi của lô đó.                                                                                                                                                                                                                                        |

## Enum dùng chung — không được định nghĩa lệch ở bất kỳ đâu

Có 2 TẦNG enum trạng thái dữ liệu, KHÔNG được gộp làm một:

- **Tầng 1 — `DataStatus`** (trạng thái của TỪNG chỉ số đầu vào riêng lẻ — bản 2: điểm danh / LMS / học lực; bản 3: điểm danh / bài / truy cập — trước khi tính toán): `AVAILABLE` (có dữ liệu, dùng được) / `MISSING` (chưa có dữ liệu) / `NOT_APPLICABLE` (không áp dụng, VD: môn không dùng LMS) / `STALE` (dữ liệu cũ, quá hạn đồng bộ) / `INVALID` (dữ liệu sai định dạng/xung đột). Dùng enum này khi viết logic đọc dữ liệu đầu vào cho 1 chỉ số cụ thể trong `rule-engine`.
- **Tầng 2 — `DataCompletenessLevel`** (mức tổng hợp của TOÀN BỘ RiskScore 1 sinh viên, suy ra TỪ tầng 1): `FULL` (mọi nhóm ÁP DỤNG ĐƯỢC đều `AVAILABLE` — nhóm `NOT_APPLICABLE`, VD môn không dùng LMS, không bị tính là thiếu) / `PARTIAL` (≥1 nhóm `AVAILABLE` nhưng có nhóm áp dụng được không `AVAILABLE`, đã renormalize trọng số trên các nhóm còn `AVAILABLE`) / `INSUFFICIENT` (KHÔNG có nhóm nào `AVAILABLE` — `RiskScoreLog.riskScoreValue = NULL`, KHÔNG được hiển thị như "rủi ro thấp"). Người dùng chốt: thiếu 1 hoặc 2 nhóm → `PARTIAL`; thiếu cả 3 → `INSUFFICIENT`. Dùng enum này khi ghi kết quả vào `RiskScoreLog`.
- **Severity**: `LOW` < `MEDIUM` < `HIGH` < `CRITICAL`. Khi nhiều luật cùng kích hoạt cho 1 sinh viên, severity cuối cùng của `Alert` = giá trị lớn nhất trong số đó (không cộng dồn, không trung bình).
- **AttemptOutcome**: `PENDING` / `PASSED` / `FAILED` — cập nhật từ `CourseResult`, là nguồn tính `attemptNumber` cho `Enrollment` của cùng học phần ở học kỳ sau. Chỉ bản 2 dùng (bản 3 không còn kết quả học phần → luôn `PENDING`).
- **Trạng thái điểm danh 1 buổi** (bản 3, Phase 14 — enum `AttendanceMark`): `P` có mặt / `L` đi trễ / `E` vắng có phép / `A` vắng không phép. Ký hiệu gốc của từng khóa Moodle được ghép về 4 giá trị này (`10`, `AttendanceStatusMap`). Ô trống = không biết, không lưu dòng.
- **ImportBatch.status**: `UPLOADING` → `VALIDATING` → `STAGED` → `LOADED` → `RECONCILED` (thành công) hoặc `REJECTED` (lỗi nghiêm trọng) hoặc `DISCARDED` (bị hủy khi còn `STAGED`, chưa dùng để tính RiskScore) hoặc `ROLLED_BACK` (lô đã nạp được hoàn tác có điều kiện — xem `12`).

## Nguyên tắc tính điểm rủi ro (RiskScore) — cần biết trước khi đụng vào `modules/rule-engine`

`RiskScore = Σ(weight_i × normalizedRisk_i) / Σ(weight_i)`, chỉ tính trên các chỉ số i có `DataStatus = AVAILABLE` (bỏ qua `MISSING`/`INVALID`/`NOT_APPLICABLE`/`STALE` khỏi cả tử số và mẫu số — đây chính là cơ chế renormalize). Chỉ tính bằng dữ liệu đã phát sinh đến thời điểm tính (không dùng dữ liệu tương lai — chống temporal leakage). Nội dung đầy đủ các luật cụ thể và trình tự xử lý: xem `08-business-rules-catalog.md`. 3 nhóm: bản 2 = điểm danh · LMS · học lực; bản 3 = điểm danh · bài · truy cập (`08`).

## Căn cứ pháp lý bảo vệ dữ liệu cá nhân

Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (hiệu lực 01/01/2026) và Nghị định 356/2025/NĐ-CP (thay thế Nghị định 13/2023/NĐ-CP). Chi tiết nghĩa vụ tuân thủ: xem `04-legal-compliance.md`.
