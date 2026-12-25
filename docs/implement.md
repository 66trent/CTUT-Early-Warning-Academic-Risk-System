# Kế hoạch triển khai (dự án mới, Claude Code)

> Cách dùng: yêu cầu từng phase, VD: "Thực hiện Phase 1 trong docs/implement.md". Mỗi phase có Definition of Done (DoD); chỉ sang phase sau khi đạt đủ DoD, kể cả mục **kiểm tra tay**. Xong mỗi phase: tick checklist ở đây và ghi tóm tắt ≤ 15 dòng vào `PROGRESS.md`.
>
> Nguồn sự thật: `docs/rules/00`–`12`. Bộ dữ liệu nghiệm thu: `docs/du-lieu/HK2_2025/` (từ Phase 18). Bài học từ dự án cũ: `docs/bai-hoc-du-an-cu.md` — đọc trước Phase 0.
>
> Phạm vi: 3 role; nhập CSV từ 3 nguồn (điểm danh tổng hợp, bài kiểm tra LMS, kết quả học phần) + danh sách sinh viên; 10 luật trong `08` (từ Phase 8a: 12 luật, LMS tách bài trắc nghiệm / bài thực hành). Ngoài phạm vi: API đồng bộ SIS, SMS, lịch học từng buổi, đăng ký học phần riêng. Đồng bộ LMS **Moodle** đưa vào phạm vi từ Phase 10 (giảng viên yêu cầu, chốt 2026-11-07 — `docs/tich-hop-moodle.md`).

## Nguyên tắc mỗi vòng lặp

1. Đọc đúng file rule trước khi code; tên bảng/field khớp `09`–`12`; enum chỉ ở `src/db/enums.ts`.
2. Server Action: Zod validate → `assertScope()` → service → `writeAuditLog()` khi thuộc nhóm bắt buộc → trả DTO thuần.
3. Quyết định mới ngoài rules → cập nhật rule ngay và báo người dùng.
4. Kết thúc mỗi việc: `typecheck`, `lint`, test liên quan. Kết thúc phase: toàn bộ test + `build`.
5. Gặp đặc tả có vẻ sai nghiệp vụ → dừng, hỏi người dùng; không tự "sửa cho chạy".

## Thứ tự

| Phase | Nội dung | Phụ thuộc |
|---|---|---|
| 0 | Hạ tầng | — |
| 1 | Xác thực và danh tính | 0 |
| 2 | Danh mục quản trị | 1 |
| 3a | Khung nhập dữ liệu, danh sách sinh viên | 2 |
| 3b | Nhập 3 nguồn dữ liệu học tập | 3a |
| 4 | Rule engine | 3b |
| 5 | Cảnh báo, giao diện CVHT và sinh viên | 4 |
| 6 | Quản trị và vận hành | 5 |
| 7 | Hoàn thiện và demo | 6 |
| 8a | Điều chỉnh theo dữ liệu thật: quy chế 336, mẫu file, 12 luật | 7 |
| 8b | Giao diện trực quan + nạp nhiều file | 8a |
| 9 | Mở rộng dữ liệu demo: thêm môn, lớp, khoa, học kỳ trước; kịch bản nhỏ | 8b |
| 10 | Đồng bộ Moodle (điểm danh, trắc nghiệm, thực hành) — Tự động + Chạy tay | 9c |

---

## Phase 0 — Hạ tầng

- [x] Next.js 16 (App Router, TypeScript strict), Tailwind 4, shadcn/ui, `next-themes`, font Be Vietnam Pro, token màu trắng + xanh dương theo `03`; trang `/design-check` hiển thị nút, badge Severity, badge trạng thái, bảng, form.
- [x] Khung giao diện chung: sidebar trắng, header có tên người dùng, vai trò, học kỳ hiện tại (để trống đến Phase 2).
- [x] Docker Compose: `app`, `worker`, `postgres`, `redis`, `minio`, `mailhog` (profile `dev`); container chạy user không phải root.
- [x] `src/lib/env.ts` theo danh sách biến ở `01`; `.env.example` đầy đủ.
- [x] TypeORM: `data-source.ts` (singleton `globalThis`, `SnakeNamingStrategy`, `synchronize: false`, migration import trực tiếp), pool web 20 / worker 10.
- [x] `scripts/db-init.ts` (schema `auth`, `uuid-ossp`, bảng Better Auth), `scripts/run-migrations.ts`, `scripts/seed.ts`; npm scripts: `db:init`, `migration:run`, `seed`, `seed:demo`.
- [x] Vitest, ESLint, Prettier; CI đúng thứ tự ở `01`; `GET /api/health` kiểm tra DB và Redis.
- [x] `backups/` trong `.gitignore`; `PROGRESS.md` rỗng.

**DoD:** `docker compose up` chạy đủ service; `npm run db:init && npm run migration:run` chạy sạch trên DB rỗng; `/api/health` trả 200; CI xanh. **Kiểm tra tay:** mở `/design-check` thấy đúng màu ở cả sáng và tối.

## Phase 1 — Xác thực và danh tính

- [x] Entity: `User` (có `accountStatus`, `authUserId`), `Department`, `AdministrativeClass`, `Student`, `Term` theo `09`; seed 7 khoa và tài khoản Admin từ biến môi trường.
- [x] Better Auth: Google cho sinh viên; email/mật khẩu cho CVHT/Admin; hook `create.before` với 4 mã lỗi và `create.after` gán `authUserId` (theo `01`, `06`). Không tự tạo hồ sơ.
- [x] `getCurrentUser()` bọc `React.cache()`; `assertScope()`: sinh viên chỉ mình; CVHT qua `AdministrativeClass.advisorId`; Admin đọc tất cả, không xử lý `Alert`.
- [x] Trang `/login` 2 tab (Sinh viên / Cán bộ), ánh xạ mã lỗi; ẩn nút Google khi chưa cấu hình. Trang `/no-profile`, `/pending-approval`.
- [x] Đăng ký CVHT (mã cán bộ, họ tên, email đúng `STAFF_EMAIL_DOMAIN`) → `PENDING_APPROVAL`; rate-limit.
- [x] `DEMO_MODE`: nút đăng nhập nhanh tài khoản mẫu, kiểm tra ở server.
- [x] Layout theo role, chặn ở server.

**DoD (test tự động):** email sinh viên chưa có hồ sơ → `NO_STUDENT_PROFILE`, không phát sinh bản ghi; email ngoài trường → `INVALID_DOMAIN`; email cán bộ chưa có tài khoản → `STAFF_ACCOUNT_NOT_FOUND`; CVHT chờ duyệt bị chặn mọi dữ liệu; `DEMO_MODE=false` → đăng nhập nhanh trả 403; CVHT A không đọc được sinh viên lớp của CVHT B. **Kiểm tra tay:** đăng nhập Admin; đăng ký 1 CVHT và thấy trang chờ duyệt.

## Phase 2 — Danh mục quản trị

- [x] Học kỳ: tạo, đặt hiện tại (transaction, partial unique index), chốt học kỳ (AlertDialog); badge học kỳ hiện tại trên header.
- [x] Khoa (chỉ xem). Lớp sinh hoạt: tạo, sửa, gán/đổi CVHT; sĩ số bằng `COUNT ... GROUP BY`.
- [x] Tài khoản: danh sách, lọc trạng thái, duyệt/từ chối/khóa CVHT (Audit Log), đổi vai trò (cấm tự đổi của mình).
- [x] `npm run seed:demo` tạo dữ liệu nền demo theo `docs/demo-data/KET_QUA_MONG_DOI.md`.

**DoD:** không thể có 2 học kỳ hiện tại (test lỗi `23505`); duyệt CVHT → đăng nhập được; mọi Server Action trả DTO thuần. **Kiểm tra tay:** tạo lớp, gán CVHT, thấy sĩ số đúng.

## Phase 3a — Khung nhập dữ liệu và danh sách sinh viên

- [x] Entity `ImportBatch`, `ImportErrorRow` (`12`: có `fileName`, `warnings`, `summary`, `errorMessage`; partial unique index chống nạp trùng); migration.
- [x] Upload (Server Action, chỉ Admin, rate-limit): kiểm tra đuôi `.csv`/`.xlsx` + nội dung thật + ≤ 20MB; SHA-256; lưu file gốc MinIO (tự tạo bucket); tạo batch `UPLOADING` → job `import-batch-process` (`jobId` = id batch).
- [x] Bộ đọc file dùng chung: CSV (BOM, `,`/`;`, số `7,5`, RFC 4180, stream) và XLSX (sheet đầu); chuẩn hóa header có dấu/không dấu + bí danh; chuẩn hóa ngày (`YYYY-MM-DD`, `DD/MM/YYYY`, `HH:mm DD/MM/YYYY`, từ chối ngày mơ hồ), giờ Việt Nam; bỏ qua cột thừa.
- [x] Quy trình 2 bước: `VALIDATING` → `STAGED` (xem trước: số dòng hợp lệ/lỗi, vài dòng mẫu, cảnh báo khi lỗi > 10%) → Admin **Xác nhận nạp** (kiểm tra lại toàn bộ với dữ liệu nền lúc nạp → `LOADED` → `RECONCILED`) hoặc **Hủy** (`DISCARDED`, AlertDialog); `STAGED` quá 7 ngày tự hủy; lỗi cả file → `REJECTED` kèm lý do; khóa nạp theo (loại, học kỳ); giới hạn 50.000 dòng, XLSX chống zip bomb. Audit Log mọi thao tác batch.
- [x] **Hoàn tác lô** có điều kiện (`ROLLED_BACK`): chỉ lô chỉ-thêm-mới, chưa có lần chạy đánh giá sau đó, chưa bị lô khác ghi đè; AlertDialog; nút vô hiệu kèm lý do khi không đủ điều kiện.
- [x] Loại nhập `STUDENT`: tạo/cập nhật `Student` + `User` sinh viên; `CLASS_NOT_FOUND`, email sai đuôi, trùng trong file, email thuộc người khác.
- [x] Màn hình nhập: chọn loại, chọn học kỳ (mặc định hiện tại, chặn học kỳ đã chốt), tải 4 file mẫu `public/templates/`, lịch sử batch (lọc, phân trang), chi tiết batch + bảng dòng lỗi, nút **Tải file lỗi** (Route Handler, CSV UTF-8 BOM, có cột diễn giải tiếng Việt, chống chèn công thức), nạp lại file đã sửa (`parentBatchId`). Lời văn theo `07`.

**DoD:** nạp `docs/demo-data/01_sinh_vien.csv` (cả bản CSV và bản lưu lại bằng Excel `.xlsx`) → 13 sinh viên, 0 lỗi; nạp lại cùng file bị chặn; hủy batch `STAGED` không ghi dữ liệu; file thiếu cột → `REJECTED`; dòng lớp lạ → `CLASS_NOT_FOUND`; test bộ đọc (BOM, `;`, `7,5`, ngày mơ hồ bị từ chối); lớp bị xóa giữa lúc xem trước và xác nhận → dòng thành lỗi; hoàn tác lô sinh viên vừa nạp → về đúng trạng thái trước; ô `=1+1` trong file lỗi xuất ra có tiền tố `'`. **Kiểm tra tay:** sửa 1 dòng sai, nạp, tải file lỗi thấy lý do dễ hiểu; trang Lớp sinh hoạt thấy sĩ số KTPM2311 = 12, KHMT2311 = 1 (mục còn lại của Phase 2).

## Phase 3b — Nhập 3 nguồn dữ liệu học tập

- [x] Entity `Course`, `Enrollment`, `AttendanceSummary`, `LmsQuizAttempt`, `CourseResult` (`09`, `10`: `letterGrade` 2 ký tự, không lưu điểm hệ 4); migration.
- [x] 3 loại nhập `ATTENDANCE_SUMMARY`, `LMS_QUIZ`, `COURSE_RESULT` trên khung 3a; upsert theo khóa nghiệp vụ (nạp lại = cập nhật); kiểm tra ngày trong thời gian học kỳ (`TERM_MISMATCH`); chuẩn hóa `8/10`, `12 phút`, `Đã nộp`, `Đạt`/`Không đạt`.
- [x] Tự upsert `Course` và tạo `Enrollment` (tính `attemptNumber`) trong cùng transaction; `CourseResult` `PROCESS_ONLY` → `FINAL` cập nhật `attemptOutcome`, `COMPLETED`, `Course.credits`; `RESULT_ALREADY_FINAL`; cảnh báo điểm chữ lệch thang 9 mức; tính lại `attemptNumber` học kỳ sau khi kết quả thay đổi.

**DoD:** nạp được 5 file `docs/demo-data/` theo đúng thứ tự, 0 dòng lỗi, 0 cảnh báo; số bản ghi khớp file; nạp lại cùng file bị chặn; nạp lại cùng ngày chốt / cùng lượt làm bài cập nhật chứ không nhân đôi; dòng `mssv` lạ → `STUDENT_NOT_FOUND`; KTPM2311009 · KTPM103 · HK1_2026 có `attemptNumber = 2` kể cả khi nạp file HK1 trước file HK2. **Kiểm tra tay:** sửa 1 dòng sai trong file điểm danh, nạp, tải file lỗi thấy lý do dễ hiểu.

## Phase 4 — Rule engine

- [x] Entity `Rule`, `RuleVersion`, `RuleTrigger`, `RiskScoreLog`, `EvaluationRun` (có `asOf`) theo `11`; seed 10 luật với ngưỡng mặc định của `08`.
- [x] Evaluator thuần, mỗi luật 1 file + registry; 10 bước; `DataStatus` từng nhóm; RiskScore chuẩn hóa; `COMB-*` chạy sau cùng.
- [x] `EvaluationRun`: tự động sau nạp `RECONCILED` và chạy tay; chặn 2 lần chạy cùng phạm vi; cập nhật tiến độ; `asOf` chọn được khi `DEMO_MODE=true`; queue `evaluation-run` (1 job / lần chạy, thay 2 queue cũ — `01`).
- [x] Sửa luật tạo `RuleVersion` mới; dry-run read-only; chặn kích hoạt khi chưa dry-run.
- [x] Test mỗi luật: kích hoạt, sát ngưỡng, ngoại lệ, thiếu dữ liệu; test `FULL`/`PARTIAL`/`INSUFFICIENT`; test chống rò rỉ thời gian.
- [x] **Test nghiệm thu:** nạp `docs/demo-data/`, chạy 2 lần với `asOf` trong `KET_QUA_MONG_DOI.md`, so khớp đúng và đủ danh sách trigger.

**DoD:** toàn bộ test xanh, test nghiệm thu khớp 100%; engine không ghi `officialAcademicStatus`.

## Phase 5 — Cảnh báo, giao diện CVHT và sinh viên

- [x] Entity `Alert` (1 / sinh viên / học kỳ, `lastAsOf`, `assignedAdvisorId` NULL được, CHECK `isReferenceOnly`), `AlertStateHistory`, `Intervention` (`status` DONE/FOLLOW_UP), `Notification` (`readAt`); FK `rule_triggers.alert_id` (`11`). `AuditLog` đã có từ Phase 1. Đổi `Rule.cooldown` đã seed (168) về 0.
- [x] Gộp trigger mỗi lần chạy vào `Alert` theo `08` (bước 7–9): severity = max lần chạy gần nhất; mở lại theo dấu hiệu mới/nặng hơn; lần chạy mốc cũ chỉ thêm bằng chứng; `INVALIDATED` sau hoàn tác lô; đếm `alertsCreated/Updated`.
- [x] Máy trạng thái theo bảng chuyển ở `11`, mỗi chuyển ghi `AlertStateHistory` + Audit Log; `DISMISSED`/`INVALIDATED` bắt buộc lý do; `RESOLVED` bắt buộc có can thiệp; chỉ Cố vấn học tập phụ trách (suy ra qua lớp) xử lý.
- [x] Đổi Cố vấn học tập của lớp (kể cả lớp chưa có người) → chuyển `Alert` đang mở trong cùng transaction; sinh viên đổi lớp qua nhập danh sách → như vậy.
- [x] Thông báo `send-notifications` chỉ tới Cố vấn học tập theo `06` (LOW chỉ IN_APP); email Nodemailer (MailHog ở dev); chuông thông báo + số chưa đọc; jobId chống trùng khi retry.
- [x] Cố vấn học tập: danh sách cần xử lý (sắp theo Severity, lọc học kỳ), chi tiết nhóm lý do theo 3 nguồn kèm số liệu và ngày dữ liệu (Accordion, tải bằng chứng khi mở), xác nhận + ghi can thiệp trong Sheet (≤ 2 click), "Đánh dấu đã xem" cho LOW, hồ sơ sinh viên theo học phần.
- [x] Sinh viên: "Tình hình học tập của bạn" — chỉ cảnh báo đã xác nhận, mức "Cần chú ý"/"Ổn định", số liệu từng học phần, lời văn tích cực, nút liên hệ Cố vấn học tập (email).
- [x] Admin: xem cảnh báo chỉ đọc, ẩn nội dung `SENSITIVE`, mục "Chưa có Cố vấn học tập phụ trách"; mở hồ sơ sinh viên ghi Audit Log.
- [x] Đăng nhập nhanh demo thêm 2 sinh viên (`KTPM2311003`, `KTPM2311001`) khi `DEMO_MODE=true`.
- [x] Test nghiệm thu cảnh báo theo bảng "Cảnh báo mong đợi (Phase 5)" + kịch bản mở lại/tăng mức trong `KET_QUA_MONG_DOI.md`.

**DoD:** test: Admin không đổi được trạng thái `Alert`; CVHT khác không xử lý được; sinh viên không thấy của người khác; chạy lại đánh giá không tạo `Alert` trùng. **Kiểm tra tay:** làm hết mục "Kiểm tra phân quyền bằng tay" trong `KET_QUA_MONG_DOI.md`; CVHT xử lý 1 cảnh báo đến `RESOLVED`.

## Phase 6 — Quản trị và vận hành

- [x] Cấu hình luật: xem bản `ACTIVE`, tạo phiên bản mới, dry-run (ước tính số sinh viên bị ảnh hưởng), kích hoạt có xác nhận, rồi gợi ý chạy ngay.
- [x] "Chạy đánh giá ngay": chọn học kỳ (tùy chọn học phần), tiến độ thật, tóm tắt kết quả và cảnh báo chất lượng dữ liệu.
- [x] Đánh dấu "đã rút học phần" cho 1 `Enrollment` (Audit Log).
- [x] Nhật ký kiểm toán (lọc, chỉ đọc); trang chính sách dữ liệu cá nhân theo `04`. (Ẩn danh hóa sinh viên: hoãn theo yêu cầu người dùng 2026-10-13.)
- [x] Tổng quan Admin: số sinh viên theo lớp, số cảnh báo theo mức, chất lượng nhập liệu, sinh viên `INSUFFICIENT`.
- [x] Trang "Bắt đầu": checklist theo "Quy trình vận hành" ở `00`, tự đánh dấu bước đã có dữ liệu.
- [x] (Thêm) Trang tìm sinh viên `/admin/students` — lối vào hồ sơ để đánh dấu rút học phần khi sinh viên chưa có cảnh báo.

**DoD:** **kiểm tra tay** từ DB rỗng (chỉ `seed`), làm theo trang "Bắt đầu" và `KET_QUA_MONG_DOI.md` đến khi CVHT thấy đúng các cảnh báo mong đợi, không sửa DB tay.

## Phase 7 — Hoàn thiện và demo

Làm trước (chốt 2026-10-15, chạy lại nghiệm thu sau khi xong):
- [x] Sửa: lần chạy theo 1 học phần không được hạ mức cảnh báo (`08`).
- [x] Nhãn "lần đánh giá gần nhất không còn dấu hiệu" trên cảnh báo đang mở (`08`).
- [x] Lịch chạy đánh giá mỗi đêm, `EvaluationTrigger.SCHEDULED` (migration thêm giá trị enum) (`05`, `08`) — tắt khi `DEMO_MODE=true`; chế độ demo cũng không tự chạy sau nạp.
- [x] (Thêm, chốt 2026-10-15) Dữ liệu quá hạn ≠ hết dấu hiệu: `Alert.currentTriggerIds`, giữ dấu hiệu điểm danh của học phần quá hạn (`08`, `11`).
- [x] Bộ lọc Khoa: Tổng quan, cảnh báo Admin, chọn học phần khi chạy đánh giá (`07`).

- [x] Rà bảo mật theo `06` (STRIDE, rate-limit, TLS, không `dangerouslySetInnerHTML`, `npm audit` không có high/critical).
- [x] Hiệu năng theo `05`: seed lớn (≥ 5.000 sinh viên), `EXPLAIN ANALYZE` truy vấn danh sách cảnh báo và đánh giá; thời gian chạy đánh giá 1 học kỳ.
- [x] Backup/restore: lệnh `npm run backup` / `npm run restore` chạy tay + hướng dẫn đặt lịch trong README; diễn tập khôi phục 1 lần vào DB tạm, ghi thời gian (RPO ≤ 24h, RTO ≤ 4h).
- [x] Đo hiệu năng trên DB riêng `ewars_perf` (seed ≥ 5.000 SV giả); danh sách > 300ms mới đổi keyset; bảng số liệu cho báo cáo.
- [x] Playwright 2 luồng (nhập file lỗi → sửa → nhập lại; CVHT xác nhận + ghi can thiệp), chạy local, không vào CI.
- [x] README chạy từ máy sạch (kèm hướng dẫn TLS khi triển khai, cấu hình Google OAuth, sinh `AUTH_SECRET`); sinh `AUTH_SECRET` mới; đặt lại `STAFF_EMAIL_DOMAIN=@ctuet.edu.vn`.
- [x] Responsive 3 kích thước màn hình; dark mode.
- [x] Kịch bản demo theo `KET_QUA_MONG_DOI.md`, phủ MỌI tình huống hệ thống đáp ứng được: 1 kịch bản chính (bộ demo hiện tại, trình bày 10 phút) + nhiều kịch bản nhỏ ở `docs/demo-data/kich-ban/NN-ten/` (file dữ liệu + các bước + kết quả mong đợi riêng; dùng chung lớp KTPM2311/KHMT2311 + GV001/GV002, mỗi kịch bản 1 dải MSSV riêng để nạp chồng không đụng nhau; mỗi kịch bản 1 test nghiệm thu); `docs/demo-script.md` có mục "hội đồng hỏi X → mở kịch bản Y"; `docs/demo-script.md`; lệnh `npm run demo:reset`; ảnh chụp màn hình; bảng số liệu hiệu năng. (Sinh viên đăng nhập bằng đăng nhập nhanh demo; ẩn danh hóa vẫn hoãn — ghi là hướng phát triển.)

**DoD:** build production chạy từ máy sạch theo README; demo trọn kịch bản không lỗi.

## Phase 8a — Điều chỉnh theo dữ liệu thật của trường (chốt 2026-10-18)

Căn cứ: `docs/doi-soat-du-lieu-truong.md` (mục "Đã chốt", 6, 6b, 9) + Quy chế 336/QĐ-ĐHKTCN. Thứ tự bắt buộc: rules → kết quả mong đợi + dữ liệu demo → code → test.

Chuẩn bị:
- [x] Sao lưu `pg_dump` vào `backups/before-phase8-*.dump`; hỏi xác nhận lần cuối → làm sạch dữ liệu học tập (`Course`, `Enrollment`, 3 nguồn, `ImportBatch`), cảnh báo, can thiệp, thông báo, lần chạy, trigger, `RiskScoreLog`, `Rule`/`RuleVersion`. Giữ tài khoản, khoa, lớp, sinh viên, học kỳ, Audit Log.

Rules và tài liệu (làm trước code, báo người dùng đã đổi gì):
- [x] `00`: 12 luật, 1 năm 3 học kỳ chính (không có hè), sửa thứ tự dữ liệu (kết quả chỉ nạp khi học phần khóa điểm). `CLAUDE.md`, `HANDOFF` "10 luật" → 12.
- [x] `08`: viết lại theo mục 6 file đối soát — A = 3,8 (so sánh phần mười); ATT-01/02 theo tiết, bỏ `minSessions`, bỏ ATT-03; LMS-01 theo `dueAt` (thiếu thì cách cũ), LMS-03, LMS-04; ACA-01 không đạt học phần; ACA-02 % tín chỉ; ACA-03 2 mức + học kỳ đầu khóa; ACA-04 so học kỳ liền trước (tính từ dữ liệu, thiếu → không xét); COMB-01 3 nhóm (điểm danh / trắc nghiệm / thực hành); điều kiện "đủ kết quả học kỳ" + lần chạy cuối khi chốt; RiskScore học lực = ĐTB học kỳ trước khi kỳ này chưa có kết quả. Phân biệt ngưỡng quy chế với ngưỡng báo sớm do nhóm đề xuất. Cập nhật "Giới hạn đã biết".
- [x] `09`: học kỳ đầu khóa = `HK1_{AdministrativeClass.cohortYear}` (lớp đã có khóa — không thêm cột `khoa` ở file sinh viên); `Enrollment.sectionCode`; 3 học kỳ chính.
- [x] `10`: `AttendanceSummary` theo tiết (`totalPeriods` bắt buộc, `excusedAbsence`, `unexcusedAbsence`; bỏ `present`, `late`, `totalSessions`); bảng mới `LmsActivity` (học phần × học kỳ × `activityKey`, `activityType` QUIZ/ASSIGNMENT, tên, `dueAt`); `LmsQuizAttempt` trỏ `LmsActivity`, thêm `correctCount`, `totalQuestions`; bảng mới `LmsAssignmentSubmission` (`status` ON_TIME/LATE/NOT_SUBMITTED, `submittedAt`); `CourseResult` chỉ `FINAL`, thêm `eligibleForExam`, `absentFromExam`; bỏ `processPublishedAt`.
- [x] `11`: seed 12 luật + `condition` mặc định; `EvaluationRun` thêm cờ lần chạy cuối khi chốt học kỳ.
- [x] `12`: cột 5 mẫu theo mục 6b; loại nhập mới `LMS_ASSIGNMENT`; `ma_hoc_phan` suy từ `ma_lop_hoc_phan` bỏ 2 số cuối; cảnh báo `NAME_MISMATCH` (`ho_dem` + `ten` lệch tên hệ thống sau bỏ dấu), `DUE_DATE_CHANGED`, `GRADE_POINT_MISMATCH` (`thang_diem_4` lệch điểm chữ), `ABSENCE_RATE_MISMATCH`; lỗi hạn nộp lệch trong 1 file; lỗi `COURSE_MISMATCH` (khi Admin chọn học phần); form nạp + thẻ nhận diện; trạng thái Moodle tiếng Việt/Anh; tự tìm dòng tiêu đề trong 10 dòng đầu.
- [x] Lưu trữ 5 file demo cũ + 8 kịch bản vào `docs/demo-data/_luu-tru-v1/` (định dạng cũ, không nạp được), tắt test của chúng; viết lại ở phase mở rộng dữ liệu.
- [x] **Bộ dữ liệu v2 — giai đoạn 1 (chốt 2026-10-18): 1 khoa (K.CNTT), 1 lớp (KTPM2411, CVHT GV001), 3 môn, 1 học kỳ, ~20 sinh viên.** Môn chính Logic học (mã lớp học phần `010100240802` như ảnh 1, 45 tiết, tỷ lệ 40/60) + 2 môn khác (Ngôn ngữ lập trình 1 theo ảnh 2 + 1 môn nữa) — tên/mã/tín chỉ/số tiết 2 môn còn lại: người dùng cung cấp, không có thì dùng giá trị giả định ghi rõ "demo". Mỗi môn đủ 4 nguồn (điểm danh, trắc nghiệm, thực hành, kết quả). Họ tên giả; MSSV dải `KTPM2411901`–`KTPM2411920` (tránh trùng MSSV thật trong ảnh). Đăng nhập nhanh demo đổi sang 2 sinh viên mới. `KET_QUA_MONG_DOI.md` viết lại trước code: phủ mọi luật chạy được trong 1 học kỳ (ATT-01/02, LMS-01–04, ACA-01–03, COMB-01) + chốt học kỳ thiếu kết quả. ACA-04 và COMB-02 cần học kỳ trước → chỉ test đơn vị ở 8a, nghiệm thu khi mở rộng.

Code:
- [x] Migration (sau khi làm sạch): cấu trúc mới ở `09`–`11`; xóa câu `CREATE TYPE` trùng (bẫy #13); `migration:check` sạch.
- [x] Nhập dữ liệu: 5 loại theo `12`; mẫu CSV + `.xlsx` (`npm run templates:build`); màn xem trước hiện họ tên tra từ danh sách sinh viên và mã học phần tự suy.
- [x] Form nạp rõ ngữ cảnh (chốt 2026-10-18): Học kỳ + Loại dữ liệu (bắt buộc) + **Học phần (tùy chọn, mặc định "tự nhận diện từ file")** — chọn 1 học phần thì dòng thuộc học phần khác báo lỗi `COURSE_MISMATCH`. KHÔNG chọn khoa/lớp sinh hoạt khi nạp (1 lớp học phần có sinh viên nhiều lớp, nhiều khoa — chọn trước sẽ bỏ sót). Màn xem trước có **thẻ nhận diện** cho từng học phần trong file: tên + mã lớp học phần + mã học phần (tự suy), số tiết / bài + hạn nộp / ngày chốt (so với lần nạp trước), số sinh viên chia theo lớp sinh hoạt và khoa, nhãn "khớp học kỳ" / "học phần mới, sẽ tạo", số dòng lỗi / cảnh báo; nút xác nhận ghi rõ số dòng. Lịch sử nạp thêm cột Học phần (lọc theo học phần/khoa: chuyển sang 8b cùng màn nạp nhiều file).
- [x] Rule engine: sửa/thêm/xóa file luật + registry, `facts.ts` (tiết, `LmsActivity`, bài thực hành tại `asOf`, ĐTB học kỳ trước), `risk-score.ts`; form cấu hình luật tự sinh cho luật mới; nhãn `labels.ts`.
- [x] Chốt học kỳ: hộp thoại liệt kê sinh viên thiếu kết quả → xác nhận → lần chạy cuối (ACA-02/03/04 trên môn đã có, lý do "thiếu N môn") → `closedAt` (Audit Log).
- [x] Giao diện tối thiểu cho dữ liệu mới: hồ sơ / trang sinh viên hiện tiết vắng, bài trắc nghiệm + thực hành, kết quả có điểm chữ / hệ 4; bỏ chỗ hiện "điểm quá trình".
- [x] Test: mỗi luật 4 ca (kích hoạt, sát ngưỡng, ngoại lệ, thiếu dữ liệu) — kèm ca A = 3,8 sát ngưỡng 2,0 / 1,0 / 0,8; ACA-04 thiếu học kỳ trước; bài thực hành tại `asOf` trước/sau hạn; nghiệm thu `KET_QUA_MONG_DOI.md` bộ v2 giai đoạn 1.

**DoD:** `typecheck`, `lint`, `format:check`, `migration:check`, `test`, `build` xanh; nghiệm thu khớp 100%; `npm run demo:reset -- --yes --evaluate` ra đúng danh sách cảnh báo mới. **Kiểm tra tay:** nạp file mẫu có 1 dòng sai tên → thấy cảnh báo "có thể sai MSSV"; nạp bài thực hành có 1 sinh viên chưa nộp quá hạn → CVHT thấy LMS-03; chốt học kỳ còn sinh viên thiếu kết quả → thấy danh sách, xác nhận → lần chạy cuối có ACA-03.

**Kết quả (2026-10-19):** đạt DoD — typecheck, lint, format, migration:check, 365 test, build xanh; `demo:reset --evaluate` ra đúng 10 → 13 → 16 cảnh báo; kiểm tay: cảnh báo sai tên ở lô điểm danh, CVHT thấy LMS-03 của KTPM2411908, hộp thoại chốt học kỳ liệt kê KTPM2411919 → lần chạy cuối 19 dấu hiệu, học kỳ đã chốt. Đổi so với kế hoạch: không thêm cột `khoa` (dùng khóa của lớp sinh hoạt); bộ demo chuyển sang HK1 2025–2026 (chế độ demo không cho chọn mốc tương lai).

## Phase 8b–8f — Giao diện và trải nghiệm (chốt 2026-10-19)

Căn cứ: 8 góp ý của người dùng (2026-10-19) + 7 mục bổ sung đã đồng ý. Giữ shadcn/ui, chỉ thêm thành phần (không đổi thư viện, không thêm MUI/Ant). Chia 5 phase nhỏ, mỗi phase 1 PR, làm đúng thứ tự (phase sau dùng khung của 8b). Đã có sẵn, chỉ nâng cấp: chuông thông báo CVHT (`notification-bell.tsx`), toast (sonner), trạng thái mục menu đang chọn, `PageHeader`.

### Phase 8b — Nền tảng giao diện dùng chung

- [x] Thêm thành phần shadcn: `pagination`, `breadcrumb`, `command`, `popover`, `progress`, `collapsible`, `scroll-area` (kiểm lại import theo bẫy #18).
- [x] Phân trang + sắp xếp phía server: helper `parseListParams()` (`?page=&size=&sort=&dir=`, mặc định 20 dòng, tối đa 100), service trả `{ items, total }`, component `DataPagination` ("Hiển thị 21–40 / 135", giữ bộ lọc trên URL), tiêu đề cột bấm để sắp xếp. Offset (keyset chỉ khi > 300ms — chốt Phase 7). Áp cho: sinh viên, tài khoản, lô nhập, dòng lỗi, lần chạy đánh giá, cảnh báo Admin, nhật ký hệ thống. Test `expectPlain()` + test trang cuối / trang vượt quá.
- [x] Bảng trên điện thoại: component `ResponsiveTable` — màn hình < 768px mỗi dòng thành 1 thẻ (cột chính làm tiêu đề, cột còn lại dạng "nhãn: giá trị"), không cuộn ngang; áp cho mọi bảng ở trên.
- [x] Trạng thái tải / lỗi / trống: `loading.tsx` kèm skeleton đúng bố cục cho mỗi nhóm trang (`admin`, `advisor`, `student`), `error.tsx` (thông báo dễ hiểu + nút thử lại, không lộ lỗi kỹ thuật), `not-found.tsx`; component `EmptyState` (biểu tượng + tiêu đề + 1 câu giải thích + nút việc cần làm tiếp, VD "Chưa có sinh viên → Nhập danh sách sinh viên").
- [x] `PageHeader` thêm breadcrumb + nút "?" mở đúng mục hướng dẫn (dùng ở 8c).
- [x] Menu bên trái gom nhóm có tiêu đề — Admin: **Bắt đầu** (Bắt đầu, Tổng quan) · **Dữ liệu nền** (Tài khoản, Học kỳ, Khoa và lớp, Sinh viên) · **Hằng tuần** (Nhập dữ liệu, Chạy đánh giá, Cảnh báo sớm) · **Cấu hình và giám sát** (Cấu hình luật, Nhật ký); CVHT, sinh viên ít mục — không gom. Thu gọn menu thành biểu tượng trên màn hình vừa.
- [x] Tìm nhanh Ctrl+K (`command`) cho Admin + CVHT: gõ MSSV / họ tên (bỏ dấu) → tối đa 8 sinh viên, Enter mở hồ sơ; CVHT chỉ thấy sinh viên lớp mình (`assertScope`, lọc ở server). Thêm mục điều hướng nhanh tới các trang. Nút kính lúp trên thanh trên cùng cho điện thoại. Rate-limit nhẹ; truy vấn có index.
- [x] Toast thống nhất: mọi Server Action thành công/thất bại hiện toast cùng kiểu (rà các form còn thiếu), lỗi giữ lâu hơn.
- [x] Cập nhật `03`/`07`: quy ước phân trang, thẻ trên điện thoại, ô trống, menu nhóm, Ctrl+K.

**DoD:** `typecheck`, `lint`, `format:check`, `test`, `build` xanh. **Kiểm tra tay:** script tạo > 50 tài khoản/lô thử → phân trang, sắp xếp, giữ bộ lọc; điện thoại 375px không cuộn ngang; Ctrl+K tìm sinh viên bằng tên không dấu; CVHT không tìm thấy sinh viên lớp khác; tắt DB thấy trang lỗi thân thiện.

**Kết quả (2026-10-19):** đạt DoD phần tự động — typecheck, lint, format, migration:check, 376 test, build xanh. Kiểm tay trên trình duyệt: phân trang + sắp xếp + giữ bộ lọc ở Nhật ký (134 bản ghi, 7 trang) và Tài khoản; trang vượt quá có nút "Về trang cuối"; 375px không cuộn ngang, bảng thành thẻ; 820px menu thu thành biểu tượng; Ctrl+K gõ "le van cuong" ra Lê Văn Cường → Enter mở hồ sơ (breadcrumb); nút "?" mở đúng bước. Đổi so với kế hoạch: không tạo script > 50 tài khoản (dùng Nhật ký có sẵn 134 dòng); chưa thử tắt DB để xem trang lỗi (DB dùng chung với phiên khác) — trang lỗi chỉ kiểm bằng code; không thêm index cho tìm nhanh (đo 20ms / 5.000 SV).

### Phase 8c — Trang quản trị

Rà trước khi code (2026-10-19, người dùng chốt): họ tên sắp theo **tên rồi họ** (sinh viên, tài khoản); RiskScore giữ thang **0–1** (2 số lẻ, dấu phẩy) + thanh nhỏ; danh mục khoa = **chip lọc + mục thu gọn** cuối trang. Bỏ "nhớ bước đang làm" (trạng thái tự tính từ dữ liệu). Kết quả đánh giá bỏ giới hạn 500 dấu hiệu.

- [x] **Bắt đầu** (`/admin/getting-started`) viết lại như tài liệu hướng dẫn: 4 phần **Thiết lập ban đầu** · **Mỗi học kỳ** · **Hằng tuần** · **Cuối kỳ**. Mỗi bước: "Làm gì" + "Vì sao cần" + "Cần chuẩn bị" (file mẫu tải ngay ở bước nạp) + số liệu thật + trạng thái (xong / cần làm / chưa mở vì thiếu bước trước) + nút tới trang. Thanh tiến độ tổng; bước kế tiếp nhấn mạnh; hỏi đáp ngắn (accordion) — không ghi ngưỡng cứng, trỏ sang Cấu hình luật. Nội dung tách file riêng (`getting-started-content.ts`), giữ neo `#buoc-<key>` của 8b. Bỏ câu kỹ thuật ("npm run seed").
- [x] **Tài khoản** (`/admin/users`): cột "Phụ trách lớp" cho CVHT (mã lớp + sĩ số, bấm sang lớp; chưa có lớp → "Chưa gán lớp"; chờ duyệt → "—"); cột "Lớp" cho sinh viên; lọc "CVHT chưa gán lớp"; thẻ đếm trên đầu (chờ duyệt / đang hoạt động / bị khóa, bấm để lọc); ô lọc co giãn trên điện thoại.
- [x] **Khoa và lớp** (`/admin/classes`): hàng chip chọn Khoa (số lớp, số SV) + bảng phẳng phân trang: mã lớp, khóa, khoa, CVHT, sĩ số, cảnh báo đang mở (học kỳ hiện tại); tìm theo mã lớp / tên CVHT; lọc khóa, "chưa có CVHT"; mặc định khóa mới trước. Ô chọn CVHT có tìm kiếm (`command` trong `popover`) dùng chung cho tạo/sửa lớp và đổi CVHT. Danh mục khoa chuyển vào mục thu gọn cuối trang.
- [x] **Kết quả đánh giá** (`/admin/evaluations/[runId]`): 1 bảng theo sinh viên, phân trang ở server — mức cao nhất, RiskScore (0–1 + thanh), mức dữ liệu, lớp, số dấu hiệu; bấm mở danh sách luật + học phần + lý do ngay trong dòng. Bỏ 2 bảng cũ (dấu hiệu theo luật, điểm rủi ro). Lọc "chỉ sinh viên có dấu hiệu" (mặc định bật), mức, lớp, luật; thẻ tóm tắt giữ nguyên.
- [x] Họ tên sắp theo tên rồi họ ở danh sách sinh viên và tài khoản.
- [x] Các trang Admin còn lại dùng `PageHeader` + `EmptyState` (Học kỳ, Cấu hình luật — danh sách ngắn, không phân trang).

**DoD:** test + `build` xanh. **Kiểm tra tay:** người chưa dùng hệ thống đọc trang Bắt đầu làm được tới bước nạp dữ liệu; thấy đúng lớp phụ trách của GV001; tìm 1 lớp trong ≤ 2 thao tác khi có > 20 lớp (dữ liệu thử); trang kết quả đánh giá chỉ còn 1 bảng.

**Kết quả (2026-10-19):** đạt DoD — typecheck, lint, format, migration:check, 378 test, build xanh. Kiểm tay: trang Bắt đầu (11/12 bước, bước tiếp theo, hướng dẫn từng bước, mục lục, hỏi đáp); Tài khoản lọc CVHT thấy GV001 "KTPM2411 · 20 SV", GV002 "Chưa gán lớp", thẻ đếm bấm lọc được; Khoa và lớp có chip khoa + cột cảnh báo đang mở (16), ô chọn CVHT gõ "gv002" ra đúng; Kết quả đánh giá chỉ còn 1 bảng theo sinh viên (8 SV có dấu hiệu, mở "4 dấu hiệu" thấy từng luật); 375px không cuộn ngang ở 5 trang. Thêm ngoài kế hoạch: bước "Xem lại luật cảnh báo" ở trang Bắt đầu; bảng Cấu hình luật dạng thẻ trên điện thoại; `resolveSort` (danh sách gọi không kèm cột sắp xếp vẫn theo mặc định của danh sách). Chưa kiểm tay với > 20 lớp (đã có test tích hợp phân trang lớp).

### Phase 8d — Hai trang tổng quan (Admin + CVHT)

Rà trước khi code (2026-10-19, người dùng chốt): **xu hướng theo các lần đánh giá** (trục = mốc dữ liệu của các lần chạy cả học kỳ đã xong, cột chồng số sinh viên có dấu hiệu theo mức cao nhất; thẻ số so với lần đánh giá trước) — KHÔNG theo tuần lịch thật (giờ phát hiện / đóng là giờ thật, dữ liệu demo dồn vào 1 tuần). **Học phần thiếu dữ liệu** = ngày dữ liệu mới nhất của học phần cũ hơn 7 ngày so với ngày dữ liệu mới nhất của cả học kỳ (không so với hôm nay). "Quá 7 ngày chưa xử lý" vẫn tính giờ thật (đo độ trễ xử lý). Nguồn dấu hiệu giữ 4 nhóm như màn cảnh báo (điểm danh / LMS / kết quả / kết hợp). Đường dẫn cảnh báo của CVHT chuyển `/advisor/alerts` — email, chuông đổi link mới; `/advisor?alert=…` cũ tự chuyển hướng. DB `ewars_perf` đang ở cấu trúc Phase 7 → chạy migration + nạp lại 5.000 SV giả trước khi đo.

Dùng chung: service số liệu tổng quan theo phạm vi (học kỳ + khoa / CVHT), thành phần `StatCard`, `MeterBar`, `SeverityBars`, `RunTrendChart` (Recharts qua shadcn `Chart`), `AttentionStrip`. Truy vấn `COUNT … GROUP BY` (`01`), ≤ 300ms/khối trên `ewars_perf` (`05`). Khối bấm được → danh sách cảnh báo đã lọc sẵn (thêm lọc mức / trạng thái / lớp cho danh sách cảnh báo).

- [x] **Tổng quan Admin** (`/admin`): (1) tiêu đề + chọn học kỳ + bộ lọc Khoa + lần đánh giá gần nhất; dải nhắc "chưa thiết lập xong" (theo trang Bắt đầu) khi còn bước nền chưa xong; (2) dải **Cần chú ý** — chỉ hiện mục có: cảnh báo rất cao chưa xác nhận, quá 7 ngày chưa xử lý, học phần thiếu dữ liệu, lô nhập lỗi > 10%, lớp chưa có CVHT; (3) 4 thẻ: cảnh báo đang mở, tỷ lệ đã xử lý (thanh), sinh viên có cảnh báo / tổng (± lần đánh giá trước), chưa đủ dữ liệu; (4) tiến độ xử lý (thanh chia đoạn Mới → Đã xác nhận → Đang xử lý → Đã xong) + theo mức; (5) diễn biến qua các lần đánh giá; (6) dấu hiệu theo nguồn; (7) top 5 học phần nhiều sinh viên có cảnh báo; (8) bảng lớp × mức (top 10 lớp); (9) độ mới dữ liệu 4 nguồn (ngày dữ liệu mới nhất, số học phần có dữ liệu / tổng). Bỏ "Sĩ số theo lớp" và bảng "Chất lượng nhập liệu".
- [x] **Tổng quan CVHT** (`/advisor`, trang mới; danh sách cảnh báo chuyển `/advisor/alerts`): dải cần chú ý (cảnh báo mới chưa xác nhận, quá 7 ngày, can thiệp hẹn theo dõi đến hạn); 4 thẻ: cần xử lý / đang theo dõi / đã xong / sinh viên có cảnh báo; theo mức + theo nguồn; lớp phụ trách (sĩ số, số SV có cảnh báo, thanh tỷ lệ); 5 sinh viên cần chú ý nhất (mức cao nhất rồi RiskScore, bấm mở hồ sơ); diễn biến qua các lần đánh giá của lớp mình; hoạt động gần đây của chính mình (đổi trạng thái, can thiệp). Mọi truy vấn lọc theo lớp CVHT phụ trách; test CVHT A không thấy số liệu lớp CVHT B. Menu CVHT: Tổng quan · Cảnh báo cần xử lý · Sinh viên phụ trách.
- [x] Test: số liệu tổng quan khớp danh sách (cùng bộ lọc) trên bộ demo; ô trống khi chưa có học kỳ / chưa chạy đánh giá; `expectPlain()`; đo hiệu năng ghi `docs/bao-cao/02`.

**DoD:** test + `build` xanh; số đo hiệu năng ghi `docs/bao-cao/`. **Kiểm tra tay:** demo `--evaluate` → mọi khối có số, bấm từng khối ra đúng danh sách lọc; dark mode; điện thoại.

**Kết quả (2026-10-19):** đạt DoD — typecheck, lint, format, migration:check, 385 test (thêm `tests/integration/dashboard.test.ts`), build xanh. Hiệu năng (`ewars_perf` tạo lại theo cấu trúc 8a, 5.000 SV): tổng quan Admin 76 ms, CVHT 43 ms + 2 ms — dưới 300 ms (`docs/bao-cao/02`). Kiểm tay: Admin thấy đủ 9 khối, bấm "2 cảnh báo mức rất cao" ra đúng 2 cảnh báo đã lọc; GV001 thấy tổng quan lớp KTPM2411 (15/20 SV có cảnh báo), menu 3 mục; `/advisor?alert=…` chuyển sang `/advisor/alerts`; 375px không cuộn ngang; chế độ tối. Thêm ngoài kế hoạch: chip "Đang lọc" + bỏ lọc ở 2 danh sách cảnh báo; dải nhắc thiết lập chưa xong ở tổng quan Admin. Đổi so với kế hoạch: nguồn dấu hiệu giữ 4 nhóm; tiến độ xử lý 3 nhóm (chờ xác nhận / đang theo dõi / đã xong).

### Phase 8e — Màn hình CVHT và sinh viên

Rà trước khi code (2026-10-19, người dùng chốt): ma trận = **sinh viên × học phần** của 1 lớp (+ cột "Cả học kỳ"), ô màu theo mức dấu hiệu nặng nhất, bấm ô mở cảnh báo — 1 click; dòng thời gian hồ sơ = **cảnh báo + can thiệp (chỉ loại) + ngày chốt dữ liệu** (không liệt kê từng lô nạp). Vạch vắng KHÔNG ghi cứng 20%: đọc dải cao nhất của `ATT-01` đang áp dụng (`02`). Cột lý do = câu lý do của dấu hiệu nặng nhất + "và N dấu hiệu khác" (dùng chung bảng Admin). Xuất file thêm hành động nhật ký `ALERT_EXPORT` (`06`).

- [x] **Danh sách cảnh báo CVHT** (`/advisor/alerts`): phân trang + sắp xếp ở server (bỏ giới hạn 500); cột lý do mới; tìm MSSV / họ tên; lọc lớp / mức / nguồn / nhóm trạng thái; nhãn "quá 7 ngày chưa xác nhận"; giữ nút xác nhận hàng loạt mức thấp.
- [x] **Xuất danh sách cảnh báo** (`.xlsx` + CSV) theo bộ lọc đang chọn: Route Handler GET, phạm vi ở server (CVHT chỉ lớp mình; Admin toàn bộ, chỉ đọc), chống chèn công thức (`06`), cột tiếng Việt, không có `inputSnapshot` / nội dung can thiệp; Audit Log `ALERT_EXPORT`; tên file `canh-bao_<hoc-ky>_<ngay>.xlsx`. Test chèn công thức + phạm vi.
- [x] **Thông báo**: trang `/advisor/notifications` (tất cả / chưa đọc, phân trang), đánh dấu từng cái / tất cả đã đọc, bấm mở thẳng cảnh báo; chuông có đường dẫn "Xem tất cả".
- [x] **Ma trận sinh viên × học phần** (`/advisor/matrix`): chọn lớp phụ trách + học kỳ; ô = mức dấu hiệu nặng nhất của sinh viên ở học phần (cảnh báo chưa đóng), cột "Cả học kỳ" cho luật học lực / kết hợp; bấm ô mở cảnh báo; chú thích màu kèm chữ; điện thoại cuộn ngang trong khung bảng (ngoại lệ có chủ đích của quy tắc thẻ).
- [x] **Hồ sơ sinh viên** (CVHT, Admin): 3 biểu tượng nguồn theo mức hiện tại; biểu đồ tỷ lệ vắng theo ngày chốt từng học phần + vạch ngưỡng `ATT-01`; ĐTB hệ 4 các học kỳ; dòng thời gian (cảnh báo, can thiệp chỉ loại, ngày chốt điểm danh / công bố điểm).
- [x] **Trang sinh viên**: bỏ nhãn "Ổn định"; mỗi học phần thẻ riêng — thanh vắng so với vạch ngưỡng, bài trắc nghiệm / thực hành đã nộp / quá hạn, kết quả; cảnh báo vẫn chỉ hiện sau khi CVHT xác nhận (`07`).
- [x] **Hướng dẫn ngắn** cho CVHT và sinh viên: thẻ "Lần đầu dùng?" thu gọn được (nhớ trên trình duyệt) — nội dung tách file như 8c.

**DoD:** test + `build` xanh. **Kiểm tra tay:** CVHT tìm 1 sinh viên bằng ma trận ≤ 2 click; xuất `.xlsx` mở Excel đúng tiếng Việt, ô `=1+1` hiện nguyên văn; sinh viên không thấy cảnh báo chưa xác nhận.

**Kết quả (2026-10-19):** đạt DoD — typecheck, lint, format, migration:check, 395 test (thêm `advisor-screens.test.ts`, `spreadsheet.test.ts`), build xanh. Kiểm tay (GV001, KTPM2411903): lọc nguồn LMS ra đúng danh sách + chip; xuất Excel / CSV tải được (tên `canh-bao_HK1_2025_<ngày>.xlsx`); ma trận 15/20 SV có dấu hiệu, bấm ô mở đúng cảnh báo (1 click); hồ sơ có biểu đồ vắng + vạch > 20%, ĐTB, dòng thời gian; trang thông báo; sinh viên KHÔNG thấy cảnh báo chưa xác nhận, thanh vắng 22,2% vượt vạch hiện đỏ; 375px không cuộn ngang (ma trận cuộn trong khung bảng). Chưa mở file `.xlsx` bằng Excel thật trên máy (đã kiểm nội dung bằng thư viện đọc file trong test).

### Phase 8f — Nạp nhiều file và chốt giao diện

Rà trước khi code (2026-10-20, người dùng chốt): **1 lô thật nhiều file** (bảng mới `ImportBatchFile` + `ImportErrorRow.sourceFileName`, 1 migration) — không làm "nhóm lô"; tối đa **50 file / lô**; trình duyệt gửi lần lượt từng file (Server Action giới hạn 21MB/lần) qua trạng thái `UPLOADING` có sẵn; giới hạn tần suất đổi sang **30 lô / giờ** (đếm theo file sẽ chặn ngay khi 1 khoa nạp vài chục file); trùng khóa kiểm tra xuyên các file. Bảng độ mới ở trang nhập **theo cách của 8d** (so với ngày dữ liệu mới nhất của học kỳ, không theo tuần lịch thật — demo 2025 sẽ toàn đỏ); LMS "chưa có" màu trung tính. Ghi `12`.

- [x] Nạp nhiều file 1 lần (cùng loại, cùng học kỳ) → 1 lô: xem trước tóm tắt từng file (thẻ nhận diện học phần như 8a), dòng lỗi ghi tên file + số dòng; giới hạn 50.000 dòng tổng / 20MB mỗi file / 50 file; lịch sử nạp lọc theo học phần / khoa.
- [x] Trang nhập: bảng độ mới dữ liệu theo học phần (điểm danh / trắc nghiệm / thực hành / kết quả — ngày mới nhất, "Chậm" / "Chưa có"), dùng chung truy vấn độ mới dữ liệu của 8d.
- [x] Chụp lại ảnh (`npm run screenshots`, đường dẫn mới); sửa Playwright 2 luồng (`/advisor` → `/advisor/alerts`); cập nhật `docs/demo-script.md`, README mục ảnh.
- [x] Rà toàn bộ: 3 kích thước màn hình + dark mode + bàn phím (Tab, Ctrl+K, Esc) cho mọi trang.

**DoD:** `typecheck`, `lint`, `format:check`, `migration:check`, `test`, `build` xanh; Playwright 2 luồng chạy được. **Kiểm tra tay:** nạp 3 file điểm danh 1 lần; demo trọn kịch bản 10 phút theo `demo-script.md` không lỗi.

**Kết quả (2026-10-20):** đạt DoD phần tự động — typecheck, lint, format, migration:check, 402 test (thêm `import-multi-file.test.ts`), build xanh; Playwright 2 luồng xanh cả trên dev server lẫn image Docker production (luồng 1 viết lại: nạp 2 file 1 lần có dòng lỗi). Kiểm tay: hoàn tác lô `02` rồi nạp 3 file `docs/demo-data/nhieu-file/` 1 lần → xem trước bảng từng file (mỗi file 1 học phần, 40 dòng), cảnh báo sai tên ghi tên file → nạp 120 dòng mới; lọc lịch sử theo học phần; bảng độ mới hiện 3 học phần × 4 nguồn. Rà 375 / 820 / 1280px mọi trang Admin, CVHT, sinh viên + chế độ tối + Ctrl+K / Esc: sửa 1 lỗi tràn ngang cũ ở form luật (bảng mức cảnh báo, thiếu `min-w-0`), bỏ ô file ẩn khỏi thứ tự Tab; `npm run screenshots` 62 ảnh, 0 tràn ngang. Thêm ngoài kế hoạch: kéo thả file, lô tải lên dở tự hủy sau 1 ngày (+ nút hủy), chặn file trùng tên / trùng nội dung trong lô, viết lại `demo-script.md` theo bộ demo v2 (bản cũ còn số liệu v1). Chưa làm: chưa trình diễn tay trọn 10 phút theo `demo-script.md` (các bước đã kiểm riêng lẻ: 2 mốc đánh giá ra 10 → 13 cảnh báo, xác nhận + can thiệp, nạp nhiều file).

## Phase 9 — Dữ liệu nền toàn Khoa CNTT và bộ demo v3 (chốt 2026-10-22)

Rà trước khi lập kế hoạch (2026-10-22, đối chiếu chương trình khung KTPM2311 người dùng gửi — trích ở `docs/demo-data/chuong-trinh-khung-ktpm.md`). Người dùng chốt:

- **Toàn bộ Khoa CNTT, khóa 2024**, 5 ngành, mỗi ngành 1 lớp theo mẫu `KTPM2411`: `CNTT2411`, `KTPM2411`, `HTTT2411`, `KHMT2411`, `KHDL2411`; 20 sinh viên / lớp (MSSV giả `<lớp>901`–`920`), tổng 100.
- **Danh mục Ngành** (bảng mới, thuộc Khoa; lớp chọn ngành) — để lớp khóa sau (VD `HTTT2511`) gom chung ngành, lọc / thống kê theo ngành qua mọi khóa. Ghi `09`.
- **Mỗi lớp 1 chủ đề tình huống**, **mỗi lớp 1 CVHT** (GV001–GV005), đăng nhập nhanh: Admin + 5 CVHT + 5 sinh viên (1 sinh viên tiêu biểu / lớp).
- **Làm lại KTPM theo học phần HK4 thật** (bộ v2 cho khóa 2024 học Ngôn ngữ lập trình 1 — môn HK1, sai tín chỉ — và Cơ sở dữ liệu mã giả): giữ 20 sinh viên và các tình huống, đổi sang học phần thật, tính lại kết quả mong đợi.
- 4 ngành còn lại chưa có chương trình khung → **suy từ chương trình KTPM**: học phần thật (mã, tên, TC, số tiết thật), việc xếp vào HK4 của ngành khác ghi rõ là giả định.
- **Học kỳ trước `HK3_2024` cho cả 5 lớp** (chỉ kết quả học phần HK3 thật) → `ACA-04` xét được cho mọi sinh viên; rớt / học lại tập trung ở HTTT. `HK3_2024` chỉ nạp kết quả: không chạy đánh giá, không chốt (chốt sẽ chạy lần cuối và tạo cảnh báo học kỳ cũ làm rối demo).
- **GDTC / GDQP** (không tính TBC): bỏ qua — không nạp, ghi giới hạn ở `08`.
- Phát hiện khi rà: bộ demo v2 + seed + nút đăng nhập nhanh + 2 test nghiệm thu + helper test + Playwright đều gắn cứng `KTPM2411` → đổi đồng loạt ở 9a/9b; giả định "mã học phần = mã lớp học phần bỏ 2 số cuối" có thêm bằng chứng (ghi `08`, file đối soát).

Phân bổ (lớp học phần = mã học phần + số thứ tự lớp: `01` CNTT, `02` KTPM — `010100240802` là mã thật, `03` HTTT, `04` KHMT, `05` KHDL):

| Lớp | CVHT | Chủ đề — trả lời câu hỏi hội đồng | Học phần HK1_2025 theo dõi (3–4) |
|---|---|---|---|
| `CNTT2411` Công nghệ thông tin K2024 | GV002 | **LMS**: không làm trắc nghiệm, điểm thấp, không nộp / nộp trễ bài thực hành, bài chưa tới hạn | Logic học (TN) · Kiến trúc máy tính (TN + TH) · Mạng máy tính (TH)* |
| `KTPM2411` Kỹ thuật phần mềm K2024 | GV001 | **Điểm danh** (ngưỡng 10/15/20%, đúng 20%, vượt 20%, tăng nhanh) + các tình huống v2 — kịch bản chính 10 phút | Logic học (TN) · Hệ quản trị CSDL (TN + TH) · PTTK hệ thống thông tin (TH) |
| `HTTT2411` Hệ thống thông tin K2024 | GV003 | **Học lực + học lại**: rớt CSDL ở HK3_2024 → học lại + vắng → `COMB-02`; ĐTB giảm → `ACA-04`; chốt học kỳ → `ACA-01/02/03` cả mức quy chế (ĐTB < 1,0; rớt > 50%) | Logic học · Cơ sở dữ liệu (học lại) · Hệ quản trị CSDL · PTTK HTTT |
| `KHMT2411` Khoa học máy tính K2024 | GV004 | **Nhiều nguồn + vòng đời cảnh báo**: `COMB-01`; tăng mức gửi thông báo, giảm mức không gửi; đã giải quyết rồi xấu hơn → mở lại; hoàn tác lô → không còn hiệu lực | Logic học · Giải thuật (TN) · Trí tuệ nhân tạo (TN + TH)* |
| `KHDL2411` Khoa học dữ liệu K2024 | GV005 | **Thiếu dữ liệu + đối chứng + nhập lỗi**: học phần không dùng LMS (không tính là thiếu), sinh viên thiếu nguồn (Một phần / Chưa đủ), rút học phần, file có dòng lỗi (sai MSSV, sai tên, ngày kiểu Mỹ); đa số sinh viên ổn | Xác suất thống kê · Tư tưởng HCM · Phân tích CSDL lớn* |

`*` học phần mượn từ học kỳ sau của KTPM (giả định). Mốc đánh giá giữ như v2: 2025-10-10, 2025-11-20, chốt 2025-12-31. Sinh viên tiêu biểu đăng nhập nhanh = `<lớp>903` của mỗi lớp.

### Phase 9a — Danh mục Ngành, 5 lớp, tài khoản demo

- [x] Entity `Major` + `AdministrativeClass.majorId` (NULL được, cùng khoa) + migration; seed 5 ngành K.CNTT (base seed, idempotent).
- [x] Khoa và lớp: cột + lọc Ngành; form tạo / sửa lớp chọn ngành (lọc theo khoa). Bộ lọc Ngành cạnh bộ lọc Khoa ở Tổng quan Admin, Cảnh báo sớm (Admin), Sinh viên, xuất Excel (`DashboardScope.majorId`, truy vấn `COUNT … GROUP BY` như cũ).
- [x] Seed demo: 5 lớp (tên "<Ngành> K2024", khóa 2024, ngành), GV001–GV005 (mỗi người 1 lớp), học kỳ `HK3_2024` + `HK1_2025` (hiện tại). Đăng nhập nhanh: Admin, GV001–GV005, `<lớp>903` × 5 (nút gom theo lớp; sinh viên chỉ khi đã có hồ sơ).
- [x] Test: lọc ngành khớp danh sách; lớp và ngành khác khoa bị từ chối; CVHT lớp A không thấy lớp B; `expectPlain()`.

**DoD:** `typecheck`, `lint`, `format:check`, `migration:check`, `test`, `build` xanh. **Kiểm tra tay:** tạo lớp `HTTT2511` chọn ngành HTTT → lọc ngành HTTT ra cả 2 lớp; đăng nhập nhanh đủ 11 tài khoản.

**Kết quả (2026-10-22):** đạt DoD phần tự động — typecheck, lint, format, migration:check (migration `Phase9aMajors`), 406 test (thêm `tests/integration/majors.test.ts`), build, e2e 2 luồng xanh. Kiểm tay: tạo lớp `HTTT2511` chọn ngành HTTT qua form → lọc ngành HTTT ra `HTTT2411` + `HTTT2511` (đã xóa lớp thử sau đó); Tổng quan / Cảnh báo sớm lọc ngành KTPM ra 13 cảnh báo, HTTT 0; Sinh viên lọc KTPM 20; 375px không cuộn ngang. Đăng nhập nhanh: Admin, GV001–GV005, `KTPM2411903` vào được; sinh viên 4 lớp mới báo "chưa có tài khoản demo" đúng thiết kế vì chưa có hồ sơ — đủ 11 tài khoản sau 9b. `demo:reset --evaluate=2` vẫn ra 10 → 13 cảnh báo (có thêm `HK3_2024` rỗng → `ACA-04` không xét). Thêm ngoài kế hoạch: thông báo trống riêng khi lọc khoa / ngành ở Cảnh báo sớm; danh sách tài khoản demo dùng chung `src/lib/demo-accounts.ts`.

### Phase 9b — Bộ dữ liệu demo v3 + nghiệm thu

Rà rủi ro giả định (2026-10-23, người dùng chốt) — mỗi mục: giả định sai thì phần nào sụp → cách thiết kế để không phụ thuộc:

1. **HK3_2024 cho mọi SV làm mất "Chưa đủ dữ liệu"** (RiskScore học lực giữa kỳ = ĐTB học kỳ trước luôn có) → **2–3 SV KHDL chuyển đến**, không có kết quả HK3: giữ mức Chưa đủ / Một phần + thêm tình huống "ACA-04 không xét vì thiếu học kỳ trước".
2. **Mã học phần = mã lớp học phần bỏ 2 số cuối** (chưa xác nhận) — sai thì học lại / `COMB-02` của HTTT không nhận ra → **ghi rõ `ma_hoc_phan`** ở file kết quả HK3 và file của học phần học lại; các file khác để trống (vẫn trình diễn tự suy). Test: mã tự suy = mã ghi tay.
3. **Tính tay 100 SV dễ sai; để script tự sinh kết quả mong đợi thì vòng tròn** → mỗi lớp 6–8 SV có tình huống (tính tay chi tiết) + 12–14 SV **sạch tuyệt đối theo thiết kế** (vắng 0, nộp đủ đúng hạn, điểm ≥ B cả 2 học kỳ → hiển nhiên không dấu hiệu). Test vẫn so khớp TOÀN BỘ tập dấu hiệu 100 SV (thừa / thiếu đều lỗi).
4. **Vòng đời KHMT cần CVHT thao tác giữa 2 lần chạy** — `demo:reset` không được giả làm CVHT (Nhật ký ghi thao tác không có thật) → test tự động chạy chuỗi chạy 1 → giải quyết → chạy 2 → mở lại; trình diễn là kịch bản thao tác tay (9c).
5. **Chỉ 3–4 học phần / lớp (≈ 8–11 TC, HK4 thật 17 TC)** làm `ACA-02`/`ACA-03` khác thực tế → giữ 3–4 học phần, **ngưỡng tình huống học lực thiết kế theo số tín chỉ thực có**, ghi giới hạn "demo mô phỏng một phần học kỳ" ở `KET_QUA_MONG_DOI.md` và `demo-script.md`.
6. **"Giữ tình huống KTPM" khi đổi học phần** — số tiết đổi (45 → 60) phá các ca sát ngưỡng (đúng 20%, tăng < 10%) → giữ Ý ĐỒ từng tình huống, tính lại số tiết vắng theo học phần mới, viết `KET_QUA_MONG_DOI.md` trước.
7. **`LMS-01` "đa số lớp" tính theo lớp học phần** — lớp học lại ít SV làm lệch tỷ lệ → học phần học lại không có bài trắc nghiệm (chỉ điểm danh + thực hành).
8. Học phần 4 ngành mượn CT KTPM — sai chỉ ảnh hưởng tính "giống thật", không ảnh hưởng luật / nghiệm thu (đã ghi giả định).

- [x] Lưu trữ v2 vào `docs/demo-data/_luu-tru-v2/`. Viết `KET_QUA_MONG_DOI.md` v3 TRƯỚC (tính tay từng lớp: dấu hiệu PHẢI có / PHẢI không ở 3 lần chạy, cảnh báo sau mỗi lần chạy, thông báo), rồi script sinh dữ liệu `gen_demo_v3.py`.
- [x] File như trường xuất: **1 file / lớp học phần / nguồn** (điểm danh, trắc nghiệm, thực hành, kết quả) → nạp bằng lô nhiều file (8f); `01_sinh_vien.csv` 100 sinh viên; kết quả `HK3_2024` 5 lớp × 6 học phần HK3.
- [x] `demo:load` / `demo:reset` nạp theo lô nhiều file; `--evaluate` / `--evaluate=2` như cũ.
- [x] Test nghiệm thu theo v3 cho cả 5 lớp (file mới `demo-v3-acceptance.test.ts`; `rule-engine-acceptance`, `alerts` giữ fixture v2 làm test tính năng), gồm `ACA-04` và `COMB-02`; helper đổi mã sang `TST…` cho mọi lớp (tránh trùng lớp thử `TSTH2411` hiện có).
- [x] Mỗi tình huống trong cột "chủ đề" có ít nhất 1 sinh viên + 1 dòng trong kết quả mong đợi.

**DoD:** test + `build` xanh; nghiệm thu khớp 100%; `npm run demo:reset -- --yes --evaluate` ra đúng số cảnh báo của `KET_QUA_MONG_DOI.md` v3. **Kiểm tra tay:** đăng nhập lần lượt GV001–GV005 thấy đúng lớp mình và đúng chủ đề.

**Kết quả (2026-10-23):** đạt DoD — typecheck, lint, format, migration:check, 415 test (thêm `tests/integration/demo-v3-acceptance.test.ts` 9 ca), build xanh. `KET_QUA_MONG_DOI.md` v3 viết và được duyệt TRƯỚC khi sinh dữ liệu; engine khớp 100% bảng tính tay ngay lần chạy đầu: 41 → 27 → 29 dấu hiệu, 24 → 29 → 35 cảnh báo, thông báo 24/22 · 6/6 · 7/7; mức đủ dữ liệu KHDL (Đủ / Một phần / Chưa đủ); học lại tự đếm (HTTT 903–905 lần 2); vòng đời KHMT 905 (giải quyết → mở lại); rút học phần KHDL 903. `demo:reset --evaluate` ra đúng 24 → 29 → 35. Kiểm tay: GV001–GV005 mỗi người chỉ thấy lớp mình (sau chạy 2: KTPM 13, CNTT 6, HTTT 3, KHMT 5, KHDL 2); 5 sinh viên tiêu biểu đăng nhập nhanh được (hoàn tất DoD 9a). Đổi so với kế hoạch: nạp HẾT file rồi mới chạy 3 mốc (khớp `demo:reset`, chứng minh chống rò rỉ thời gian, cần cho SV `KHDL2411919`); test tính năng cũ giữ bộ v2 làm fixture (`_luu-tru-v2/`), chỉ 2 test nghiệm thu mới dùng v3; file minh họa lỗi tách `minh-hoa-loi/`.

### Phase 9c — Kịch bản trình diễn theo lớp

Rà rủi ro giả định (2026-10-24, **người dùng chốt: làm theo cả 8 phương án**). Mỗi mục: giả định → sai thì sụp gì → phương án chọn:

1. **"Vòng đời KHMT là kịch bản phụ, làm khi hội đồng hỏi"** — sai: trạng thái chỉ đi 1 chiều; sau Chạy 2 (20/11) không quay lại được (lần chạy `asOf` cũ hơn chỉ gắn bằng chứng, `08`), CVHT giải quyết `KHMT2411905` lúc đó không còn gì để mở lại → chỉ còn cách `demo:reset`. → **Lồng vào kịch bản chính TRƯỚC Chạy 2**: GV004 xác nhận + can thiệp + giải quyết 905 (thay bước GV002 — vẫn chứng minh phân quyền: GV004 chỉ thấy 5 cảnh báo KHMT); sau Chạy 2 mở GV004 thấy 905 "Mở lại" + chuông + email MailHog.
2. **"Chốt học kỳ làm lúc nào cũng được"** — sai: chốt khóa nạp và chạy học kỳ đó; mà `ACA-02/03/04` (4/12 luật, cả chủ đề HTTT, ví dụ A = 3,8 của KTPM 918) chỉ hiện sau chốt. → **Chốt là bước cuối kịch bản chính**; bảng "hội đồng hỏi" thêm cột *trước chốt / sau chốt*; mọi thao tác cần học kỳ mở (nạp lỗi, vòng đời, chạy thử luật, rút học phần) đặt trước.
3. **"Kịch bản phụ không làm lệch số"** — sai: rút học phần KHDL 903 → hộp thoại chốt còn 1 SV thiếu (không phải 2); kích hoạt luật 8% → thêm cảnh báo; đổi CVHT → GV002 thấy 22; chạy theo học phần với mốc mới → đổi mức. Mọi con số đã kiểm thử (24 → 29 → 35) chỉ đúng khi không làm các bước này. → Kịch bản chính chỉ **chạy thử** luật rồi bỏ nháp; mỗi kịch bản phụ ghi "làm thì số nào đổi"; rút học phần chỉ làm khi được hỏi, nói trước "hộp thoại chốt sẽ còn 1 sinh viên".
4. **"Máy trình diễn chạy ổn"** — sai (Docker treo, cổng 3000 bị chiếm — bẫy #0, mất mạng) → cả buổi demo sụp. → **Quay video trọn kịch bản chính** + giữ 62 ảnh `docs/screenshots/` làm phương án B; chạy `demo:reset` + mở sẵn tab ≥ 15 phút trước.
5. **"Đổi tài khoản thoải mái"** — đăng nhập nhanh giới hạn 10 lần/phút; kịch bản chính đổi 5–6 lần + trả lời câu hỏi có thể chạm giới hạn. → Mỗi vai 1 cửa sổ riêng, đăng nhập 1 lần: Admin (Chrome thường), CVHT (trình duyệt thứ 2 — đổi GV001 ↔ GV004), sinh viên (Chrome ẩn danh).
6. **"Hội đồng hỏi theo mã luật"** — sai: hỏi bằng lời nghiệp vụ ("rớt môn thì sao?"). → Bảng câu hỏi xếp theo câu hỏi đời thường, cột phụ ghi mã luật; phủ đủ 12 luật (ATT-01/02 KTPM 903–904 · LMS-01..04 CNTT 903/905/907 · ACA-01..03 KTPM 913/915/918 · ACA-04 HTTT 906–908 · COMB-01 KHMT 903 · COMB-02 HTTT 903–904).
7. **"`demo:scenario` còn dùng được với bộ v1"** — sai: thư mục `docs/demo-data/kich-ban/` đã không còn, test `demo-scenarios` đã bỏ, định dạng v1 không hợp 12 luật. → **Gỡ hẳn** lệnh `demo:scenario` + `scripts/load-scenario.ts` (không ghi "chỉ dùng v1").
8. **"Ảnh `screenshots` theo v3 đủ minh họa"** — ảnh chụp ở trạng thái 2 mốc (bẫy #31) nên không có màn hình `ACA-*`. → Giữ `--evaluate=2` cho ảnh chính, thêm vài ảnh sau chốt (HTTT 908, KTPM 918) cho báo cáo.

Kịch bản nói (thuyết trình + demo + trả lời câu hỏi) theo các phương án trên: `docs/bao-cao/kich-ban-thuyet-trinh.md`.

- [x] Viết lại `docs/demo-script.md`: kịch bản chính 10 phút (KTPM + tổng quan toàn khoa, lọc theo ngành) + bảng "hội đồng hỏi X → đăng nhập CVHT lớp Y, mở sinh viên Z" phủ đủ 12 luật; kịch bản thao tác vòng đời cảnh báo (KHMT: giải quyết → chạy mốc sau → mở lại).
- [x] Playwright 2 luồng + `npm run screenshots` theo v3; README, HANDOFF.
- [x] Bỏ `docs/demo-data/_luu-tru-v1/kich-ban` khỏi tài liệu đang dùng (đã gộp vào chủ đề các lớp); `npm run demo:scenario` gỡ hoặc ghi rõ chỉ dùng bộ v1.

**DoD:** `typecheck`, `lint`, `format:check`, `migration:check`, `test`, `build`, e2e xanh. **Kiểm tra tay:** trình diễn trọn kịch bản chính theo `demo-script.md`; mỗi câu hỏi trong bảng mở được đúng màn hình.

**Kết quả (2026-10-24):** đạt DoD — typecheck, lint, format, migration:check, 415 test, build xanh; độ phủ đo lại (rule-engine 92,3%, data-import 89,3%, alerts 82,6%, admin 79,0%, toàn bộ 85,7%); e2e 2/2 xanh trên image Docker production. Kiểm tay trên giao diện (từ `demo:reset -- --yes`): mốc 10/10 → 41 dấu hiệu, 24 cảnh báo, KHDL 901/918/919 = Đủ / Một phần / Chưa đủ; lọc ngành KTPM 10; GV004 chỉ thấy 5, giải quyết KHMT2411905 → mốc 20/11 → 27 dấu hiệu, 29 cảnh báo, 905 **Mở lại** + thông báo "cảnh báo đã đóng có dấu hiệu mới" + email MailHog; hộp thoại chốt liệt kê đúng 2 sinh viên → 29 dấu hiệu, 35 cảnh báo; lọc HTTT 6; GV002 mở hồ sơ KTPM2411903 → bị chặn. Ảnh chụp lại theo v3 (62 ảnh + 4 ảnh sau chốt `--closed`, 0 tràn ngang); diễn tập khôi phục bộ v3 (32 bảng khớp). Gỡ `demo:scenario` + `scripts/load-scenario.ts`. Thêm ngoài kế hoạch: kịch bản nói `docs/bao-cao/kich-ban-thuyet-trinh.md`; cập nhật báo cáo Word theo trạng thái sau 9b (12 luật, bộ v3, 6 sơ đồ vẽ lại, ảnh mới, số đo mới). Phát hiện khi chạy tay: hộp thoại chốt có ô mốc dữ liệu riêng — phải điền 2025-12-31 (đã ghi vào kịch bản).

---

## Phase 10 — Đồng bộ Moodle (chốt hướng 2026-11-07, chưa làm)

Nghiên cứu + thiết kế: `docs/tich-hop-moodle.md` (mục 9 = quyết định đã chốt). Rule engine, 12 luật, cảnh báo, giao diện CVHT/sinh viên KHÔNG đổi; bộ đồng bộ sinh CSV đúng mẫu → đi qua đường nạp nhiều file có sẵn (nguồn `MOODLE`). Kết quả học phần vẫn nạp file. Đã chốt thêm (2026-11-07): 1 tiết = 50 phút; học kỳ demo theo ngày thật `HK1_2026` 17/08–27/12/2026 (giá trị demo); Course ID number = mã lớp học phần, mã học phần = bỏ 2 số cuối, không xác minh với trường; dữ liệu Moodle demo dựng bằng script HOẶC người dùng tự làm tay. Khi code: cập nhật rules `00`, `01`, `04`, `05`, `06`, `07`, `10`, `12`.

### Phase 10a — Moodle 5.3 Docker + dữ liệu demo
- [x] `docker-compose.yml` profile `moodle`: Moodle 5.3 LTS + `mod_attendance` (nhánh `MOODLE_503_STABLE`), cổng `127.0.0.1`.
- [x] Script dựng dữ liệu Moodle demo (khóa học = lớp học phần, sinh viên ID number = MSSV, bài trắc nghiệm/thực hành có hạn nộp, buổi điểm danh) + học kỳ demo riêng theo ngày thật trong EWARS.
- [x] Hướng dẫn tự làm tay `docs/huong-dan-moodle.md` (tạo khóa học, sinh viên, ghi danh, điểm danh, trắc nghiệm, thực hành trên Moodle → liên kết + đồng bộ bên EWARS).
- [x] External service chỉ hàm đọc + tài khoản dịch vụ + token; ghi lại JSON mẫu làm fixture test.

**Kết quả 10a (2026-11-07):** `npm run moodle:up` dựng Moodle 5.3 (Build 20261005) + `mod_attendance` 2026090300 trên PostgreSQL 17 (Moodle 5.3 đòi ≥ 17); `npm run moodle:setup` cấu hình web service chỉ đọc (11 hàm, tài khoản `ewars_sync`, token ghi `.env`), tạo học kỳ `HK1_2026` (không phải học kỳ hiện tại — bộ v3 giữ `HK1_2025`), dựng 2 khóa học KTPM2411 (Mạng máy tính `010100089201`, Hệ điều hành `010100089101`: 30 buổi, 79 lượt trắc nghiệm, 6 bài thực hành) từ `docs/demo-data/moodle/moodle-demo.json`; `--manual` chỉ tạo tài khoản để tự làm tay. `npm run moodle:fixtures` gọi đủ 11 hàm, so khớp tình huống (vắng A/E, lượt làm dở, 2 lượt, nộp trễ, gia hạn) → `tests/fixtures/moodle/`. Client REST `data-import/moodle/client.ts` + 5 test. Phát hiện: `mod_assign_get_assignments` cần `includenotenrolledcourses`; bộ sinh câu hỏi/lượt làm của Moodle chỉ chạy trong unit test → script tự gọi API lưu câu hỏi + `quiz_attempt`. Typecheck, lint, format, test, build xanh. Kiểm tay giao diện Moodle: người dùng tự đăng nhập (`docs/huong-dan-moodle.md`).

### Phase 10b — Đồng bộ kéo + chế độ Chạy tay

Chốt 2026-11-08 (`docs/tich-hop-moodle.md` mục 9b): ATT-02 so với ngày chốt cũ nhất trong 14 ngày; Admin bật từng khóa; sinh viên Moodle chưa có trong EWARS bỏ qua + đếm riêng; 1 lần đồng bộ = 3 lô + Xác nhận nạp cả 3. Kết quả mong đợi viết TRƯỚC: `docs/demo-data/moodle/KET_QUA_MONG_DOI.md`. Tài khoản hệ thống chuyển sang 10c (Chạy tay: người bấm là người thực hiện).

- [x] ATT-02 theo cửa sổ 14 ngày + test; chạy lại nghiệm thu v3 (không đổi).
- [x] `ImportSource.MOODLE` (migration), `MoodleCourseLink` + `MoodleSyncRun` (tài khoản hệ thống chuyển sang 10c).
- [x] `data-import/moodle/`: client REST (POST, timeout, retry), 3 mapper thuần (điểm danh quy đổi phút → tiết, trắc nghiệm, thực hành), sinh CSV → lô `STAGED` → xem trước → xác nhận.
- [x] Queue `moodle-sync`; trang **Kết nối Moodle** (trạng thái, liên kết khóa học, chế độ, Đồng bộ ngay, lỗi gần nhất); nhãn nguồn Moodle ở lịch sử nạp + bảng độ mới; Audit Log.
- [x] Test mapper (fixture JSON) + tích hợp đồng bộ với máy chủ Moodle giả.

**Kết quả 10b (2026-11-08):** nghiệm thu `moodle-sync-acceptance` (máy chủ Moodle giả từ fixture) khớp `docs/demo-data/moodle/KET_QUA_MONG_DOI.md`: 3 lô nguồn MOODLE 480 · 121 · 120 dòng, 0 lỗi; 12 dấu hiệu, 9 cảnh báo; đồng bộ lại → "Không có thay đổi"; lô Moodle không hoàn tác. Kiểm tay với Moodle 5.3 Docker: bật 2 khóa → Đồng bộ ngay → 721 dòng → Xác nhận nạp cả 3 → chạy đánh giá mốc 07/11 → 9/20 sinh viên, 12 dấu hiệu; Hủy hoạt động; trang điện thoại không tràn ngang. Phát hiện + sửa trong phase: ATT-02 không báo khi ngày chốt dày (đổi sang cửa sổ 14 ngày — người dùng chốt); gia hạn riêng cần lưu (`han_rieng` → `LmsAssignmentSubmission.extendedDueAt`, LMS-03/04); Moodle chỉ trả Course ID number khi có `moodle/course:update`; gọi song song → Moodle "Unable to acquire a lock" (gọi tuần tự + thử lại).

### Phase 10c — Chế độ Tự động (thời gian thực)

Chốt 2026-11-08 (`docs/tich-hop-moodle.md` mục 9c): tự xác nhận khi lỗi ≤ 10%, > 10% chờ Admin; dữ liệu xóa trên Moodle → liệt kê cho Admin, không tự xóa; tài khoản hệ thống `SYSTEM_MOODLE`; lịch 10 phút dò dấu vân tay trước.

- [x] Chế độ theo khóa (`syncMode`), lần đồng bộ theo chế độ, chặn xác nhận dữ liệu cũ, bỏ qua file theo file mới nhất của khóa, tài khoản hệ thống, danh sách rời khóa / bài đã xóa.
- [x] Plugin `integrations/moodle/local_ewars` (observer + adhoc task + HMAC) theo bảng sự kiện mục 4b; `moodle:setup` cấu hình URL + khóa bí mật + cURL demo.
- [x] `POST /api/integrations/moodle/events` (HMAC, chống gửi lại, idempotent `MoodleEventInbox`) → gom job theo học kỳ → tự xác nhận → tự đánh giá (kể cả `DEMO_MODE`).
- [x] Job hẹn giờ lúc hết hạn nộp (mục 4c) + lịch 10 phút (dò dấu vân tay) + đồng bộ đầy đủ mỗi đêm.
- [x] Trang Kết nối Moodle: chọn chế độ, trạng thái tự động, "Cần Admin xem", rời khóa / bài đã xóa.

**Kết quả 10c (2026-11-08):** nghiệm thu `moodle-auto-acceptance` (máy chủ Moodle giả, 10 ca): chưa xác nhận lần nào / còn lô chờ → không bật được Tự động; sự kiện điểm danh 901 vắng → chỉ lô điểm danh khóa đó, tự xác nhận (tài khoản `SYSTEM_MOODLE`), ATT-01 CRITICAL; sửa lại như cũ vẫn nạp; lô > 10% lỗi chờ Admin + xác nhận lô cũ bị chặn `SYNC_STALE`; dò 10 phút không đổi → không tạo gì, rời khóa → liệt kê; job hạn nộp đã đổi hạn → bỏ qua; mất job gom / lần đồng bộ treo → lịch dò tự bắt. 468 test, typecheck, lint, format, migration:check, build xanh; bộ v3 không đổi. Kiểm tay với Moodle 5.3 Docker + plugin `local_ewars`: bật Tự động 2 khóa trên giao diện → `ewars_simulate.php --absent=KTPM2411906` → sự kiện `attendance_taken` → tự nạp → cảnh báo MEDIUM → HIGH sau **34 giây**; `--due-in=2` → hạn 11:14 → 11:19:05 job hạn nộp kéo lại + đánh giá xong 11:19:10; trang điện thoại không tràn ngang. Phát hiện: điểm danh qua web service / app di động của Attendance không phát sự kiện (chỉ lịch dò bắt); Docker dừng làm mất job gom và để lần đồng bộ treo → thêm tự phục hồi ở lịch dò.

**Bổ sung 10c (2026-11-08, người dùng yêu cầu):** chuông "dữ liệu vừa cập nhật / đánh giá đã cập nhật" (`update_notifications`, migration `Phase10cUpdateNotifications`): 1 thông báo / lần đánh giá xong / người nhận — Admin + CVHT lớp liên quan, chuông Admin mới, tự tải lại 15 giây + toast "Tải lại"; kịch bản thuyết trình viết lại với Moodle là trọng tâm (`docs/bao-cao/kich-ban-thuyet-trinh.md`, `docs/demo-script.md` mục A). Diễn tập trên Moodle Docker lộ thêm 4 lỗi, đã sửa + test: (1) lô vào hàng đợi kiểm tra trước khi lần đồng bộ ghi `batchIds` → không tự xác nhận (hoãn đưa vào hàng đợi); (2) so `createdAt` mất micro-giây → lần đồng bộ tự coi mình là "mới hơn" (loại chính nó); (3) job nạp bị mất khi worker dừng → lịch dò đưa lại lô đã xác nhận > 2 phút; (4) plugin coi 404 là lỗi vĩnh viễn → thử lại 404/408. Nguyên nhân gốc lần diễn tập: Docker tự bật lại `app`/`worker` image cũ (bẫy #0). 472 test, build xanh; đo: điểm danh → toast chuông CVHT 37–38 giây; giải quyết → vắng thêm → "1 mở lại" + email.

### Phase 10d — Trình diễn + báo cáo
- [ ] Kịch bản demo Moodle (giảng viên điểm danh / sinh viên nộp bài → CVHT thấy cảnh báo), sơ đồ tích hợp cho báo cáo, ảnh chụp.

**DoD:** `typecheck`, `lint`, `format:check`, `migration:check`, `test`, `build` xanh; bộ demo v3 + test nghiệm thu không đổi. **Kiểm tra tay:** điểm danh vắng / nộp bài trên Moodle local → ≤ 2 phút CVHT thấy thay đổi; bài quá hạn chưa nộp → cảnh báo ≤ 10 phút sau hạn; chế độ Chạy tay hiện xem trước trước khi nạp.

---

## Phase 11 — Làm mới giao diện (chốt 2026-11-08)

Rà soát 30 màn hình: https://claude.ai/artifact/BZPB8MSLscXmY1uVLQS1nG. Người dùng chốt: sidebar navy đậm, nền đặc cho mức Rất cao + Cao, đổi thuật ngữ (Nhập, đợt nhập, Thủ công, Tính đến ngày), ẩn mã luật với Cố vấn học tập, "Điểm ưu tiên". Làm từng đợt, xong mỗi đợt báo người dùng kiểm tra. Họ tên dữ liệu demo: đã hỏi ở đợt 4 (người dùng chốt làm lại toàn bộ bộ demo để phủ hết hệ thống, thêm lớp `KTPM2511`).

- [x] Đợt 0: sửa lỗi và từ ngữ.
- [x] Đợt 1: token màu, sidebar navy, header, độ rộng trang, bảng màu mức, cỡ chữ tối thiểu; cập nhật `03`.
- [x] Đợt 2: Tổng quan Admin + Cố vấn học tập, danh sách + chi tiết cảnh báo, Ma trận lớp, trang Sinh viên, đăng nhập.
- [x] Đợt 3: Nhập dữ liệu chia tab (+ bảng Lịch sử nhập, bảng Lớp còn cuộn nhẹ), Chạy đánh giá, Moodle, Nhật ký, Bắt đầu, Cấu hình luật.
- [x] Đợt 4: điện thoại, chế độ tối, trang trống, dữ liệu trình diễn (bộ demo v4), ảnh chụp, báo cáo Word bản hội đồng.

**DoD:** `typecheck`, `lint`, `format:check`, `test`, `build`, e2e xanh; engine khớp `KET_QUA_MONG_DOI.md` của bộ demo v4 (bộ v3 lưu ở `_luu-tru-v3/`). **Kiểm tra tay:** từng đợt trên giao diện, khổ desktop + điện thoại.

---

## Phase 12 — Cố vấn học tập gửi email cho sinh viên (chốt 2026-12-15, xong 2026-12-16)

Giảng viên yêu cầu. Người dùng chốt: CVHT CHỦ ĐỘNG bấm gửi (hệ thống không tự gửi khi phát hiện); lời nhắn TỰ ĐIỀN theo dấu hiệu, CVHT sửa được nhưng không bắt buộc; ô gửi mặc định bật khi xác nhận; có gửi hàng loạt; không nhận thư trả lời; KHÔNG làm email nhắc hạn nộp / điểm danh (Moodle đã nhắc). Quy tắc chi tiết: `06` mục Thông báo, ranh giới `00`.

- [x] Mẫu lời nhắn: 1 câu gợi ý trung tính (`07`) cho mỗi luật (12 luật) + câu mở / kết chung; hàm thuần ghép theo luật đang có dấu hiệu (trùng nhóm chỉ 1 câu), test riêng. Mẫu là chữ hiển thị, đặt ngoài file service (bẫy #28).
- [x] Xác nhận cảnh báo: ô "Gửi email cho sinh viên khi xác nhận" MẶC ĐỊNH BẬT cạnh nút + "Xem / sửa lời nhắn" (đã tự điền, ≤ 2.000 ký tự) + xem trước thư. Thay "ô ở form Ghi can thiệp": cảnh báo đã xác nhận có mục riêng **Email cho sinh viên** trong chi tiết (bấm mới gửi — tương đương mặc định tắt, không lẫn với ghi chú can thiệp). Đã gửi → "Đã gửi lúc …", gửi lại phải bấm "Vẫn gửi lại".
- [x] Gửi hàng loạt ở danh sách cảnh báo của CVHT: chọn nhiều → "Xác nhận và gửi email" → tóm tắt (X thư, Y bỏ qua vì đã gửi / không thuộc lớp) → gửi; ≤ 50 / lần; dùng nguyên lời tự điền.
- [x] Service: kiểm `assertScope` + CVHT phụ trách + trạng thái sinh viên thấy được; ghi `Notification` (kênh `EMAIL`, người nhận = tài khoản sinh viên, sự kiện mới `STUDENT_MESSAGE` — kiểm ràng buộc UNIQUE hiện có, có thể cần migration) + `Intervention` loại `EMAIL` + Audit Log `ALERT_STUDENT_EMAILED`, cùng 1 transaction; gửi qua queue `send-notifications` sẵn có (thử lại 3 lần, hết lượt → `FAILED`, hiện cho CVHT).
- [x] Nội dung email: tên sinh viên, học kỳ, lời nhắn, ≤ 5 dấu hiệu (`reason`), đường dẫn `/student`, câu tham khảo, tên CVHT, "Thư gửi tự động, vui lòng không trả lời" (không Reply-To); KHÔNG Điểm ưu tiên / mức / `inputSnapshot` / can thiệp khác.
- [x] Chi tiết cảnh báo: can thiệp "Gửi email" kèm "Thư hệ thống gửi sinh viên · Đang gửi / Đã gửi / Gửi lỗi"; dòng thời gian hồ sơ hiện can thiệp loại Gửi email (sẵn có).
- [x] Test: CVHT B không gửi được cho sinh viên lớp CVHT A; Admin bị từ chối; cảnh báo `OPEN`/`REOPENED` bị từ chối; email không chứa Điểm ưu tiên / mức; lời nhắn rỗng hoặc quá dài bị từ chối; gửi hàng loạt bỏ qua cảnh báo đã gửi + lớp khác, > 50 bị từ chối; mẫu ghép đúng câu theo luật; e2e xác nhận + gửi → MailHog nhận 1 thư.
- [x] Kịch bản trình diễn (`docs/demo-script.md` M4). Báo cáo Word: CHƯA (file đang có thay đổi dở của người dùng).

**DoD:** `typecheck`, `lint`, `format:check`, `migration:check`, `test`, `build` xanh; nghiệm thu bộ demo v4 không đổi. **Kiểm tra tay:** đăng nhập GV001 → xác nhận 1 cảnh báo (ô gửi đã bật sẵn, không gõ gì) → MailHog (`127.0.0.1:8025`) có thư tới email sinh viên đúng nội dung; hồ sơ sinh viên có can thiệp loại Email; đăng nhập sinh viên đó thấy cảnh báo.

**Kết quả (2026-12-16):** migration `Phase12StudentEmail` (`notifications.intervention_id`, `evaluation_run_id` cho phép NULL — chỉ thêm, không mất dữ liệu); service `alerts/services/student-email.service.ts`, mẫu `student-email-template.ts`; giao diện `components/alerts/{student-email-panel,bulk-email-bar}.tsx`. 501 test (+17), build xanh; kiểm tay GV001: xác nhận + gửi, gửi hàng loạt (2 thư, bỏ qua 1), MailHog nhận thư, sinh viên `KTPM2411903` thấy cảnh báo; khổ điện thoại không tràn. Admin bị chặn ở `runAction` (chỉ `ADVISOR`) — chưa có test riêng cho Server Action.

---

## Phase 13–19 — Tái cấu trúc trước NCKH (chốt 2026-12-19)

Bối cảnh: HK2 2026–2027 chỉ THU dữ liệu thật ở 4–5 lớp học phần (Moodle của trường), không cảnh báo trong kỳ. Cuối kỳ (khoảng 4/2027) mỗi giảng viên gửi 4 file. Hệ thống phải dựng lại, chạy lại từng tuần, xuất dữ liệu cho học máy. Bản đánh giá 41 vấn đề + lý do: `docs/nckh-sv/DANH_GIA_HE_THONG_TRUOC_NCKH.md` (giữ ở máy, không lên repo).

Người dùng chốt 2026-12-19:
- Không có quyền quản trị Moodle trường → chỉ đường **4 file / giảng viên**: sao lưu khóa không kèm sinh viên (bài, hạn nộp, giờ trắc nghiệm, lịch buổi, nhóm), điểm danh, sổ điểm, nhật ký khóa.
- Ghép 4 file bằng **lệnh terminal** → bộ dữ liệu chuẩn + báo cáo kiểm tra chéo (không diễn lại vào Moodle, không màn tải lên giao diện).
- Danh sách lớp học phần + lớp sinh hoạt thật do người dùng xin → nhập sinh viên như hiện nay.
- **Lệnh chạy lại theo tuần học** (tuần đều đặn từ ngày bắt đầu học kỳ, không bỏ tuần nghỉ): nạp dữ liệu tới hết tuần k → đánh giá → cảnh báo thật trong 1 học kỳ chạy lại riêng; có lệnh làm lại từ đầu. Học máy cũng lấy mốc theo tuần.
- Bộ demo v5 thay v4, dựng giống cấu trúc lớp thật, đa dạng để thử học máy trước.
- Gộp chuỗi PR vào `main` trước khi làm bản mới. Tài liệu nhạy cảm và dữ liệu thật không lên repo (`.gitignore`: `docs/nckh-sv/`, bản thảo bài báo, `du-lieu-that/`, `*.mbz`).

Thứ tự: 13 → (14 ∥ 15) → 16 → 17 → 18 → 19 → diễn tập trọn quy trình (4/2027). **Mốc cứng:** Phase 15 ghép được 4 file của khóa giảng viên hướng dẫn tải thử sau 2–3 tuần học.

### Phase 13 — Dọn nền + đặc tả luật v3

- [x] Commit việc dở trên `bai-bao` (sửa lịch buổi Moodle demo, `.gitignore`, gỡ 3 mục nhạy cảm, `ewars_nckh_drill.php`) — xem `git status` trước. (2026-12-19)
- [x] Gộp chuỗi PR #9–#24 (kể cả #18 nâng Next.js) vào `main` theo thứ tự: đổi base từng PR sang `main` rồi merge commit. Gắn tag `v1-do-an-3`. Nhánh `phase-13` tạo từ `main`. `npm audit` lại. (2026-12-19: #18 đóng — nội dung đã vào qua #19; thêm #25 gộp `bai-bao`; `npm audit fix` vá `vite` critical)
- [x] Sửa lỗi 18/12: 1 khóa Moodle chỉ nối 1 học kỳ; kiểm hạn nộp bài thực hành nằm trong học kỳ (`TERM_MISMATCH`); cảnh báo khi ngày bắt đầu khóa nằm ngoài học kỳ. Có test. (2026-12-19, thêm: dòng trắc nghiệm "Chưa làm" cũng kiểm hạn nộp)
- [x] Viết lại `08` theo luật v3, hỏi người dùng từng điểm: ENG-01 tính theo lịch học + không đếm thao tác điểm danh là "vào khóa"; ENG-02 với tuần không có buổi học; luật đổi nghĩa thì cấp mã mới (không dùng lại LMS-02/03 cũ); cách chấm tách ca đã vượt ngưỡng tại mốc. (2026-12-19, **người dùng duyệt** sau rà soát như hội đồng — 11 quyết định ghi ở đầu `08`; bản 2 lưu ở `docs/rules/_luu-tru/`)
- [x] Sửa `00`, `09`–`12` cho mô hình mới: buổi học, trạng thái điểm danh từng buổi, bài áp dụng cho ai, mã bài ổn định, truy cập theo ngày, bộ dữ liệu chuẩn, học kỳ chạy lại. (2026-12-19, chỉ tài liệu — mục "Thiết kế bản 3 — CHƯA cài", tên tạm; entity / migration ở Phase 14)

**DoD:** `main` CI xanh (`typecheck`, `lint`, `format:check`, `migration:check`, `test`, `build`); `08` v3 được người dùng duyệt. **Kiểm tra tay:** GitHub không còn PR nào của chuỗi đang mở; trang Kết nối Moodle từ chối nối 1 khóa vào học kỳ thứ hai.

### Phase 14 — Dữ liệu theo buổi, theo bài, theo ngày

- [x] Entity + migration theo mục "Thiết kế bản 3 — CHƯA cài" của `09`–`12` (sao lưu DB trước): buổi học (học phần × học kỳ × lớp học phần × bắt đầu × thời lượng × nhóm, mã ổn định); trạng thái điểm danh (`Enrollment` × buổi: P/L/E/A/chưa ghi danh, lúc ghi nếu có); bài áp dụng cho ai (theo nhóm / danh sách sinh viên, hạn riêng theo nhóm); mã bài ổn định (ID number giảng viên đặt, không có thì loại + tên + hạn nộp); truy cập theo ngày (`Enrollment` × ngày: số lần vào khóa, số lượt bấm, có thao tác điểm danh); tài liệu + lượt mở đầu tiên. Giữ `AttendanceSummary` làm nguồn cũ (ngừng dùng). (2026-12-20: 12 bảng + `Enrollment.enrolledAt`, migration `Phase14SessionData`; sao lưu `backups/ewars-20261220-000824.dump`)
- [x] Bộ dữ liệu chuẩn: mẫu CSV mới ở `public/templates/` + loại nhập mới ở `data-import/types` (vẫn nạp 2 bước, kiểm dòng, lô nhiều file). (2026-12-20: 1 loại `COURSE_DATASET`, 14 file `public/templates/bo-du-lieu-chuan/` + `.zip`, `data-import/types/dataset/` — `12`)
- [x] ~~Mapper Moodle web service ghi theo buổi + nhóm + giới hạn truy cập (dùng cho demo).~~ Chuyển sang Phase 18 (người dùng chốt 2026-12-20).
- [x] Ghép ký hiệu điểm danh theo từng khóa (tự đoán P/L/E/A, Admin xác nhận) — gói tiếng Việt có thể đổi ký hiệu. (2026-12-20: mục "Ký hiệu điểm danh" ở màn xem trước đợt nhập)
- [x] Hỏi đầu phase: sinh viên vào khóa muộn — buổi trước ngày ghi danh có tính vào tổng của em đó không (câu hỏi #8, đề xuất: không, như Moodle). (2026-12-20: không tính; `ghi-danh.csv` → `Enrollment.enrolledAt` — `08`)

**DoD:** migration chạy được trên DB trống và DB dev; test nạp mẫu chuẩn; test lớp chia 2 nhóm: mẫu số mỗi em chỉ gồm buổi của nhóm mình, bài của nhóm khác không bị tính "không nộp".

### Phase 15 — Lệnh ghép 4 file của giảng viên ⚑

- [x] (2026-12-25, Moodle 4.1.22+ và gói tiếng Việt; bản plugin Attendance của trường chưa biết) Moodle demo đúng phiên bản Moodle + Attendance của trường, gói tiếng Việt — để sinh file mẫu và chụp ảnh hướng dẫn giảng viên. **HOÃN** (người dùng chốt 2026-12-20: làm lệnh trước với file diễn tập Moodle 5.3; lệnh đọc nhãn tiếng Việt dự kiến, kiểm lại khi có file thật).
- [x] (2026-12-20, TypeScript — `npm run ghep`, chi tiết `12`) Lệnh terminal (phát triển từ `dung_lai.py`, chuyển vào `scripts/`; hỏi đầu phase: giữ Python hay viết lại TypeScript): vào = thư mục 4 file của 1 khóa; ra = bộ dữ liệu chuẩn (Phase 14) + **báo cáo kiểm tra chéo**: số sinh viên / buổi / bài khớp giữa các file; em có nhật ký mà không có trong điểm danh (bị hủy ghi danh); file điểm danh thiếu ô mã; có gia hạn; ký hiệu lạ. Đọc nhãn tiếng Việt và tiếng Anh; nhật ký CSV/xlsx; điểm danh xlsx; sổ điểm xlsx/ods/csv; sao lưu `.mbz` (đọc XML bên trong, không cần khôi phục vào Moodle).
- [x] (2026-12-20) Dữ liệu cá nhân: dữ liệu thật chỉ đặt ở `du-lieu-that/`; ~~IP chỉ dùng tính cờ "trong / ngoài mạng trường" rồi bỏ~~ bỏ hẳn cờ IP (người dùng chốt, migration `Phase15DropOffCampus`); không ghi họ tên vào bộ dữ liệu chuẩn.
- [x] (2026-12-20) Test so khớp với dữ liệu gốc của diễn tập (bộ fixture nhỏ, chạy được trong CI) — `tests/fixtures/ghep-4-file/`, khớp mốc `dung_lai.py` (điểm danh 997, tự bấm 780/780, nộp bài, trắc nghiệm 98/98 cả điểm, truy cập theo ngày, mở tài liệu); nạp được qua `COURSE_DATASET`. Còn: ghép 4 file thật của khóa GVHD (chưa có file).

**DoD:** ghép 4 file diễn tập khớp kết quả `dung_lai.py` (điểm danh, bài nộp, lượt làm, truy cập theo ngày); ghép được 4 file khóa giảng viên hướng dẫn tải thử giữa kỳ. **Kiểm tra tay:** đọc báo cáo kiểm tra chéo, nạp bộ dữ liệu chuẩn qua trang Nhập dữ liệu.

### Phase 16 — Lệnh chạy lại theo tuần

Hỏi đầu phase (người dùng chốt 2026-12-20, ghi `06`, `09`, `11`, `12`): lệnh không phụ thuộc bộ luật (chạy luật đang áp dụng — bản 2 chỉ luật bài ra cảnh báo trên bộ dữ liệu chuẩn; đủ loại sau Phase 17); ký hiệu điểm danh đoán được → lệnh tự xác nhận, không đoán được → dừng + `--ky-hieu`; email chặn 2 lớp (lệnh + worker, chỉ MailHog cục bộ); lệnh tự tạo học kỳ mã `CL…`, không đặt hiện tại. Agent chốt: nạp cộng dồn 1 lô / tuần, nhảy tuần chạy bù, lùi tuần phải làm lại từ đầu, chạy trong tiến trình (không cần worker), chặn nhập tay / Moodle / chạy đánh giá / lịch đêm / hoàn tác / chốt trên học kỳ chạy lại.


- [x] Lệnh terminal: tạo / dùng học kỳ chạy lại riêng; `tuần k` → nạp phần dữ liệu chuẩn phát sinh tới hết tuần k → chạy đánh giá với `asOf` = hết tuần k → cảnh báo thật; in tóm tắt (số em mới bị báo, theo mức, theo luật). Có "tuần kế tiếp" và "làm lại từ đầu" (chỉ xóa học kỳ chạy lại, hỏi xác nhận).
- [x] Tuần tính đều đặn từ ngày bắt đầu học kỳ, không bỏ tuần nghỉ. Email chỉ ra MailHog; người thực hiện ghi là tài khoản hệ thống.
- [x] Test: sau lệnh tuần k, DB không có dữ liệu phát sinh sau tuần k; chạy lại cùng tuần không tạo cảnh báo / thông báo trùng.

**DoD:** chạy tuần 1 → hết học kỳ trên dữ liệu diễn tập. **Kiểm tra tay:** đăng nhập Cố vấn học tập sau mỗi tuần, thấy cảnh báo hiện dần; giao diện không "biết trước" dữ liệu tuần sau.

### Phase 17 — Bộ luật v3

Hỏi đầu phase (người dùng chốt 2026-12-20, ghi `00`, `08`, `11`): **2 bộ luật song song** — cột `RuleVersion.ruleSet` (`V2`/`V3`), học kỳ chạy lại dùng bộ 3, học kỳ thường giữ bộ 2 tới Phase 18 (đồng bộ Moodle bản 2, `demo:load`, demo v4 còn dữ liệu theo tiết), trang Cấu hình luật chia 2 nhóm; buổi nghi lỗi loại khỏi phép đếm nhóm truy cập; "nhiều buổi liền cả lớp có mặt" / "nhiều buổi điểm danh cùng lúc" để Phase 19; sao lưu rồi chạy lại bản diễn tập `CL1_2025` tuần 1→21. Agent chốt (ghi đầu `08`): buổi / tuần cả lớp không có thao tác học không tính cho nhóm truy cập (bản diễn tập: 3 tuần cuối hết nội dung, `ENG-01` báo cả 59 em); cùng các chi tiết cài đặt nhỏ liệt kê ở `08`.

- [x] Cài theo `08` mới: 1 file / luật (`evaluator/v3/rules/`), registry `RULES_V3`, seed bộ `V3`, ≥ 4 ca test / luật (`tests/unit/rule-engine/v3/`); điểm ưu tiên 3 nhóm (điểm danh · bài · truy cập); độ mới tính theo buổi; kiểm chất lượng dữ liệu theo lớp học phần (`EvaluationRun.dataWarnings`); câu hành động trong lý do ("còn được vắng N buổi").
- [x] Ngừng dùng ACA-01..04, COMB-02, nạp kết quả học phần, chốt học kỳ theo học lực — **làm ở Phase 18** (người dùng chốt "song song": học kỳ thường vẫn chạy bộ 2 tới khi đồng bộ Moodle chuyển sang bản 3; học kỳ chạy lại đã không dùng các luật này).
- [x] Mẫu lời nhắn email sinh viên (đủ luật 2 bộ, lời chung "buổi" / "bài") + nhãn giao diện theo luật mới (nguồn "Truy cập khóa học", nhãn trường cấu hình theo bộ, cảnh báo chất lượng dữ liệu).
- [x] Vá sau rà soát như hội đồng (người dùng duyệt 2026-12-21, ghi `06`, `08`, `11`): bổ sung ca test để mọi luật đủ ≥ 4 ca (LMS-06, LMS-07, ATT-03, LMS-04, ENG-03 trước đó thiếu); bài nghi lỗi (đã đến hạn mà không em nào nộp → bỏ khỏi `D`, `B`, cảnh báo `ACTIVITY_SUSPECT`); email sinh viên bỏ 4 luật thử nghiệm; `ATT-05` + hồ sơ lấy ngưỡng / cách đếm vắng theo `ATT-01`; `OVERRIDE_TIME_UNKNOWN` đếm cả hạn nhóm; `LMS-08` bỏ em đã rút; hồ sơ nạp dữ liệu lớp học phần 1 lần; đối chiếu độc lập `tests/helpers/v3-oracle.ts` trên bản diễn tập (tuần 6/10/15/21).

**DoD:** coverage `rule-engine` ≥ 90%; test chống rò rỉ thời gian và thiếu dữ liệu (`FULL` / `PARTIAL` / `INSUFFICIENT`) theo 3 nhóm mới.

### Phase 18 — Dữ liệu HK2_2025 + nghiệm thu (xong 2026-12-22)

Người dùng chốt đầu phase: cấu trúc lớp mô phỏng nhưng dùng được cho học máy, dữ liệu hiển thị không có chữ "demo / mẫu / dựng lại"; sao lưu rồi XÓA 2 bảng cũ; DB trên máy dựng lại bằng bộ mới.

**Rà soát đặc tả trước khi làm:** (1) Moodle lõi không có web service đọc nhật ký → phải viết hàm đọc trong plugin; (2) 14 file × nhiều khóa vượt trần 50 file → 1 lô / khóa; (3) chế độ Tự động cần xử lý ký hiệu điểm danh lạ; (4) giờ xuất đổi mỗi lần đồng bộ sẽ sinh lô rác → làm tròn về đầu ngày; (5) "20% tính tay" không đủ tin và không lặp lại được → thay bằng chương trình Python độc lập cho 100% sinh viên + bảng số trung gian của 1/5 sinh viên để tự kiểm; (6) dữ liệu cho học máy không được sinh từ chính luật, nhãn lấy từ số liệu cả kỳ.

- [x] Đồng bộ Moodle: 3 hàm đọc của plugin → bộ ghép chung với lệnh 4 file → `COURSE_DATASET`.
- [x] 5 lớp học phần trên Moodle (`integrations/moodle/cli/{lib_mo_phong,ewars_hoc_ky}.php`, cấu trúc ở `HK2_2025/`), 6 kiểu hành vi + tình huống xấu (quên điểm danh, khóa ít bài, gia hạn, rút giữa kỳ, vào muộn, nghỉ Tết, nhóm thực hành). Danh sách lớp THẬT chưa có: khi có chỉ thay thư mục cấu trúc rồi chạy `npm run moodle:hoc-ky`.
- [x] Xuất 4 file / khóa → `npm run ghep` → `npm run chay-lai` theo tuần.
- [x] `docs/du-lieu/HK2_2025/KET_QUA_MONG_DOI.md` theo tuần; 3 test nghiệm thu; bộ v4 ở `_luu-tru-v4/`; cập nhật `demo:reset`, `docs/demo-script.md`.
- [x] Dọn bản 2: 1 bộ luật (bỏ `ruleSet`), gỡ 8 luật cũ, 4 loại nhập + file mẫu + mapper cũ, bước học lực, bảng `attendance_summaries` + `course_results` (migration `Phase18OneRuleSet`).

**DoD:** nghiệm thu xanh trên trọn đường đi — đạt.

**Chuyển sang Phase 19:** ngưỡng luật báo rộng (tuần 15: 64% sinh viên có dấu hiệu, nhãn nguy cơ khoảng 30–35% tùy định nghĩa Đ3) — hỏi GVHD, chỉnh bằng dữ liệu thật.

### Phase 18b — Nâng cấp kết nối Moodle (người dùng duyệt 2026-12-23)

Lý do: trang Kết nối Moodle là trang hội đồng xem kỹ nhất nhưng khó hình dung; khoa có nhiều lớp học phần thì mỗi lớp mới mất khoảng 7 lần bấm. Đợt 3 (mở bài trên Moodle từ cảnh báo, trang cho giảng viên phía Moodle) — người dùng: chưa cần.

**3 quyết định cũ được thay** (ghi `05`–`07`, `10`–`12`):

| Trước | Từ Phase 18b |
|---|---|
| Admin bật từng lớp | Tự nhận lớp theo danh mục Moodle, mã 12 chữ số, ngày trong học kỳ; vẫn tắt riêng được |
| Phải xác nhận tay lần đầu mới bật được Tự động | Tự nhập nếu lỗi ≤ 10% và ký hiệu đã rõ; không đạt thì chờ Admin |
| Xác nhận ký hiệu điểm danh ở từng lớp | 1 bảng ký hiệu chung của trường, chỉ hỏi ký hiệu lạ |

**Đợt 1 — Quy trình**

- [x] Bảng mới `moodle_term_rules`, `attendance_symbols`, `moodle_connection_state`; cột mới ở liên kết, lần đồng bộ, thông báo chuông (migration chỉ thêm).
- [x] Plugin `local_ewars`: danh sách khóa kèm danh mục và số đếm sinh viên / buổi / bài.
- [x] Tự nhận lớp theo quy tắc; ký hiệu chung; chọn nhiều lớp thao tác 1 lần; mỗi lớp chạy độc lập.
- [x] Sửa 3 lỗi: Moodle treo làm nghẽn hàng đợi · đồng bộ lỗi không báo chuông · dòng lỗi cũ còn hiện khi Moodle đã chạy lại.

**Đợt 2 — Trang mới**

- [x] Luồng 5 bước có lời nối đơn vị, dải dữ liệu ↔ luật, dòng an toàn dữ liệu, thời gian phản ứng đo thật.
- [x] "Vừa diễn ra" bấm vào thấy từng sinh viên (dữ liệu đổi → dấu hiệu đổi), tự hiện dòng mới.
- [x] Nhận lớp tự động, Cần xử lý, bảng lớp học phần có đối chiếu; trang chi tiết lớp.
- [x] Mốc đánh giá tự động không vượt ngày kết thúc học kỳ (`08`) — nếu không, học kỳ đã kết thúc bị coi là dữ liệu quá hạn và mất hết luật điểm danh.

- [x] Nhiều lớp cùng nhập → gom 1 lần đánh giá (chờ 15 giây), 1 lớp đổi lẻ → đánh giá ngay (`05`) — thêm khi thử tay, tránh 100 lớp thành 100 lần đánh giá và 100 chuông.

**DoD (đạt 2026-12-23, thử trên bản sao dữ liệu):** bật quy tắc 1 lần → mọi lớp của danh mục tự nhập, không bấm từng lớp; sửa điểm danh 1 sinh viên trên Moodle → dòng mới tự hiện, bấm vào thấy đúng em đó và mức thay đổi; tắt Moodle → chuông báo, bật lại → tự đọc bù.

### Phase 18c — Moodle đúng phiên bản của trường (người dùng yêu cầu 2026-12-25)

Trường xác nhận bằng ảnh: Moodle **4.1.22+ (Build: 20251212)**, trang chủ mặc định tiếng Việt.

- [x] Docker: Moodle 5.3 → 4.1.22+ (đúng commit), PHP 8.1, PostgreSQL 16, plugin Điểm danh nhánh 4.1, gói tiếng Việt; volume mới, dữ liệu 5.3 cũ giữ nguyên.
- [x] Plugin `local_ewars` chạy từ Moodle 4.1 trở lên (`compat.php`); script mô phỏng theo API 4.1.
- [x] Lệnh ghép đọc được file xuất tiếng Việt của 4.1 (nhãn cột, sổ điểm, nhật ký, giờ buổi — `12`).
- [x] Dựng lại HK2_2025 trên 4.1, đối chiếu với bộ cũ; ghi lại `tep-giang-vien`, `bo-du-lieu`, fixture web service.
- [ ] Hỏi trường bản plugin Điểm danh đang cài; chụp ảnh từng bước cho tin nhắn gửi giảng viên.

### Phase 19 — Công cụ nghiên cứu

- [ ] Xuất dấu hiệu theo tuần (~10 dấu hiệu, chỉ dữ liệu tới hết tuần k, xếp hạng trong lớp) + kết quả từng luật + đáp án Đ1–Đ3 — chỉ mã giả, bảng ghép mã để riêng ngoài hệ thống.
- [ ] Bảng chỉ số: độ nhạy, độ chính xác, báo trước mấy tuần, số cảnh báo mỗi lớp, khoảng tin cậy; tách ca đã vượt ngưỡng tại mốc.
- [ ] Bảng chất lượng dữ liệu theo khóa (buổi chưa điểm danh, khóa ít bài, bấm điểm danh ngoài mạng trường).
- [ ] Sổ tay Python mẫu chạy trên v5.

**DoD:** chạy trọn ghép → chạy lại → xuất → chấm trên v5. Trước khi nhận dữ liệu thật: diễn tập trọn quy trình, chốt máy giữ dữ liệu và người giữ bảng ghép mã.
