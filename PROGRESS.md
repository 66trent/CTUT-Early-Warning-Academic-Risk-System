# Tiến độ

Mỗi phase ghi tối đa ~15 dòng: đã làm gì, file chính, kết quả test, việc còn lại, cách tự kiểm tra trên giao diện.

## Phase 0 — Hạ tầng (2026-10-12)

- Làm: Next.js 16 + TS 5.9 strict, Tailwind 4 + shadcn/ui, token màu `03` (sáng/tối), khung AppShell (sidebar, header tên/vai trò/học kỳ), `/design-check`; Docker 6 service (user không root, port chỉ mở 127.0.0.1); env Zod; TypeORM singleton; 4 queue BullMQ + worker; `/api/health`; CI; Husky + lint-staged.
- File chính: `src/app/globals.css`, `src/components/layout/app-shell.tsx`, `src/lib/env.ts`, `src/db/{enums,data-source}.ts`, `scripts/{db-init,run-migrations,seed}.ts`, `src/workers/index.ts`, `docker-compose.yml`, `Dockerfile.{app,worker}`, `.github/workflows/ci.yml`.
- Kiểm tra: typecheck, lint, format:check, db:init (chạy 2 lần), migration:run, migration:check, seed, test (23/23), build — xanh. `docker compose --profile dev up` đủ 6 service, `/api/health` 200; thiếu biến môi trường → app thoát mã 1.
- CI trên GitHub: xanh (PR #1).
- Lỗ hổng dev-only chưa có bản vá: `braces ≤3.0.3` (qua `eslint-config-next` → `fast-glob`), không vào image production. Kiểm tra lại mỗi phase.
- Việc còn lại: chọn lại thư viện biểu đồ thay Tremor (peer dependency chỉ nhận React 18) trước Phase 6.
- Tự kiểm tra: `docker compose --profile dev up -d --build` → mở http://localhost:3000/design-check, bấm nút mặt trăng/mặt trời để so màu sáng/tối; thu nhỏ cửa sổ thấy menu chuyển thành nút ☰.

## Phase 1 — Xác thực và danh tính (2026-10-12)

- Làm: entity `User`, `Department`, `AdministrativeClass`, `Student`, `Term`, `AuditLog` + migration `Phase1Identity` (CHECK email sinh viên, partial unique index học kỳ hiện tại); seed 7 khoa + Admin (mã `ADMIN`); Better Auth (Google cho sinh viên, email/mật khẩu + xác minh email cho cán bộ, session 8h, rate-limit); chính sách tạo tài khoản 5 mã lỗi, không tự tạo hồ sơ; `getCurrentUser()`/`requireUser()` (React.cache), `assertScope()` qua lớp sinh hoạt; `/login` 2 tab, `/register`, `/no-profile`, `/pending-approval`; đăng nhập nhanh demo = endpoint Better Auth (403 khi tắt); layout theo vai trò chặn ở server; `writeAuditLog()`.
- File chính: `src/lib/{auth,auth-policy,auth-server,authz,audit}.ts`, `src/db/entities/*`, `src/modules/admin/{actions,services,validators}/*advisor*`, `src/app/{login,register,no-profile,pending-approval,admin,advisor,student}`.
- Kiểm tra: typecheck, lint, format, db:init, migration, schema drift, seed (chạy 2 lần), test 59/59, build — xanh. Test DoD: NO_STUDENT_PROFILE/INVALID_DOMAIN/STAFF_ACCOUNT_NOT_FOUND không phát sinh bản ghi; CVHT chờ duyệt bị chặn; demo tắt → 403; CVHT A không đọc được SV lớp CVHT B; bảng auth.* khớp Better Auth 1.7.
- Kiểm tra tay (đã làm trên trình duyệt): đăng nhập Admin; sai mật khẩu báo lỗi; Admin mở /advisor bị chuyển về /admin; đăng ký CVHT → email MailHog → xác minh → trang "Đang chờ duyệt".
- Sửa sau khi chạy Docker: bản production nhân bản module → TypeORM không nhận entity (lỗi 500 khi đăng nhập); DataSource giờ cache theo từng bản sao. Đã thử lại trong container.
- Chưa kiểm chứng: đăng nhập Google thật (cần tài khoản sinh viên có hồ sơ — có từ Phase 3 khi nhập danh sách sinh viên).
- Lưu ý: Better Auth cảnh báo AUTH_SECRET có độ ngẫu nhiên thấp — nên thay bằng chuỗi ngẫu nhiên.
- Tự kiểm tra: http://localhost:3000 → tab Cán bộ → "Quản trị viên"; /register đăng ký CVHT, mở email ở http://localhost:8025, bấm liên kết → thấy trang chờ duyệt.

## Phase 2 — Danh mục quản trị (2026-10-12)

- Làm: Học kỳ (tạo theo số học kỳ + năm, đặt hiện tại trong transaction, chốt có xác nhận); Khoa (chỉ xem, số lớp); Lớp sinh hoạt (tạo, sửa, gán/đổi CVHT trong transaction, sĩ số bằng COUNT … GROUP BY); Tài khoản (lọc vai trò/trạng thái, tìm kiếm, phân trang, duyệt/từ chối/khóa/mở khóa, đổi vai trò ADVISOR↔ADMIN, sửa mã khi chờ duyệt; cấm tự đổi của mình; CVHT đang phụ trách lớp không khóa/đổi vai trò được); mọi thao tác ghi Audit Log; `runAction()` dùng chung cho Server Action; `seed:demo` (GV001/GV002, KTPM2311/KHMT2311, HK2_2025/HK1_2026 hiện tại).
- File chính: `src/modules/admin/{services,actions,validators}/{term,class,account}*`, `src/components/admin/*`, `src/components/data-table/data-table.tsx`, `src/app/admin/{terms,classes,users}/page.tsx`, `src/db/seeds/demo-seed.ts`, `src/lib/{action,dates}.ts`.
- Kiểm tra: typecheck, lint, format, db:init, migration, schema drift, seed, seed:demo (chạy 2 lần), test 82 (+1 bỏ qua ở chế độ `STAFF_EMAIL_DOMAIN=*`), build — xanh. DoD: 2 học kỳ hiện tại → lỗi 23505; duyệt CVHT → đăng nhập được và đọc được SV lớp mình; DTO thuần (kiểm tra prototype).
- Lỗi tìm ra khi chạy giao diện: danh sách CVHT truyền instance entity xuống client ("Only plain objects…") — đã sửa và thêm vào test DTO.
- Cần người dùng xác nhận: mã khoa Cơ khí `K.CK` (rule 09) hay `K.KTCK` (code seed) — DB đang có cả 2.
- Tự kiểm tra: Admin → Tài khoản → duyệt `GV02`; Khoa và lớp sinh hoạt → tạo lớp, gán CVHT; Học kỳ → đổi học kỳ hiện tại, header đổi theo. Sĩ số > 0 sẽ thấy sau khi nhập danh sách sinh viên (Phase 3).

## Phase 3a — Khung nhập dữ liệu và danh sách sinh viên (2026-10-12)

- Làm: entity `ImportBatch`, `ImportErrorRow` + migration (partial unique index chống nạp trùng chỉ với lô còn hiệu lực); lưu file gốc MinIO (interface, test dùng bộ nhớ); bộ đọc CSV theo stream (`csv-parse`: BOM, `,`/`;`, `7,5`, RFC 4180, số dòng thật) và XLSX (sheet đầu, chỉ giá trị ô); chuẩn hóa header có dấu + bí danh, ngày VN (từ chối ngày mơ hồ), kiểm tra file theo nội dung thật, chống zip bomb, ≤ 50.000 dòng; registry loại nhập + loại `STUDENT`; quy trình 2 bước (kiểm tra → xem trước → xác nhận, kiểm tra lại khi nạp, khóa theo loại+học kỳ, tự hủy lô chờ > 7 ngày); hoàn tác lô có điều kiện; file lỗi CSV (BOM, lý do tiếng Việt, chống chèn công thức); worker xử lý queue nhập 1 job/lần + lịch hằng ngày; màn Nhập dữ liệu, lịch sử, chi tiết lô.
- File chính: `src/modules/data-import/{parsing,types,services,actions}/*`, `src/lib/storage.ts`, `src/workers/processors/import-batch.processor.ts`, `src/app/admin/imports/**`, `src/app/api/imports/[batchId]/errors/route.ts`.
- Kiểm tra: typecheck, lint, format, migration, schema drift, test 130 (129 xanh + 1 bỏ qua ở chế độ `*`), build — xanh. DoD: file demo CSV và XLSX → 13 sinh viên, 0 lỗi; nạp lại bị chặn; hủy lô không ghi dữ liệu; thiếu cột → từ chối; lớp lạ → CLASS_NOT_FOUND; lớp bị xóa giữa chừng → dòng lỗi khi nạp; hoàn tác đúng; ô `=1+1` có tiền tố `'`.
- Kiểm tra tay (trình duyệt, MinIO + worker thật): nạp demo → sĩ số KTPM2311 = 12, KHMT2311 = 1 (đạt mục còn lại của Phase 2); file `;` + header có dấu + lỗi → bảng lỗi và file lỗi đúng; hoàn tác lô demo → DB về 0 sinh viên.
- Quyết định kỹ thuật (đã ghi rule 05/12): bỏ papaparse (stream chậm bậc hai: 50.000 dòng ~38 giây); XLSX đọc cả file vào bộ nhớ vì bản stream của exceljs bỏ sót dữ liệu (đo ~270MB ở mức trần); lưu thứ tự cột gốc vì jsonb tự sắp xếp khóa.
- Việc còn lại (3b): 3 nguồn dữ liệu học tập; điều kiện hoàn tác "chưa chạy đánh giá" thêm ở Phase 4.
- Tự kiểm tra: Admin → Nhập dữ liệu → nạp `docs/demo-data/01_sinh_vien.csv` → Xác nhận nạp → Khoa và lớp sinh hoạt thấy sĩ số; sửa 1 dòng (VD lớp `KTPM9999`), nạp → tải file lỗi.

## Phase 3b — Nhập 3 nguồn dữ liệu học tập (2026-10-12)

- Làm: entity `Course`, `Enrollment`, `AttendanceSummary`, `LmsQuizAttempt`, `CourseResult` + migration `Phase3bSourceRecords` (chỉ tạo bảng mới); 3 loại nhập `ATTENDANCE_SUMMARY`, `LMS_QUIZ`, `COURSE_RESULT` trên khung 3a; upsert theo khóa nghiệp vụ; `TERM_MISMATCH` (cột `hoc_ky`, ngày ngoài học kỳ); chuẩn hóa `8/10`, `12 phút`, `Đã nộp`, `Đạt`/`Không đạt`; thang điểm chữ 9 mức; tự tạo Course/Enrollment + tính lại `attemptNumber` trong cùng transaction; `RESULT_ALREADY_FINAL`; cảnh báo `LETTER_GRADE_MISMATCH`/`RESULT_MISMATCH` (`ImportBatch.warnings`, hiện ở trang chi tiết lô); hoàn tác lô nguồn (xóa dòng + Enrollment mồ côi, trả outcome, tính lại lần học); chặn hoàn tác lô sinh viên đã có dữ liệu học tập.
- File chính: `src/db/entities/{course,enrollment,attendance-summary,lms-quiz-attempt,course-result}.entity.ts`, `src/modules/data-import/types/{academic-row,attendance,lms-quiz,course-result}.import.ts`, `services/{enrollment-sync,source-rollback}.ts`, `parsing/grade-scale.ts`.
- Đổi ngày trong `docs/demo-data` 02–05 sang `YYYY-MM-DD` (quyết định đã chốt, file trước đó chưa đổi).
- Kiểm tra: typecheck, lint, format, migration, schema drift, test 183 (+1 bỏ qua), coverage data-import 84%, build, worker:build — xanh. DoD: 4 file demo → 29/17/32/10 bản ghi, 0 lỗi, 0 cảnh báo; nạp lại bị chặn; cùng ngày chốt / cùng lượt → cập nhật; mssv lạ → STUDENT_NOT_FOUND; KTPM2311009·KTPM103·HK1 = lần 2 cả khi nạp HK2 sau.
- Kiểm tra tay (Docker, trình duyệt): file 02 + 1 dòng sai vào HK2_2025 → xem trước 29/1, file lỗi "Điểm thi 11 phải từ 0 đến 10", nạp 29, hoàn tác về 0.
- Lưu ý: DB dev của bạn đã CHỐT `HK1_2026` → không nạp được file 03/04/05 vào học kỳ đó (đúng luật, chốt không mở lại).
- Tự kiểm tra: Nhập dữ liệu → Điểm danh tổng hợp → chọn học kỳ còn mở → sửa 1 dòng (VD `co_mat` lớn hơn `tong_buoi`) → nạp → tải file lỗi.

## Phase 4 — Rule engine (2026-10-13)

- Làm: entity `Rule`, `RuleVersion`, `RuleTrigger` (`alertId` NULL, có `evaluationRunId`), `RiskScoreLog`, `EvaluationRun` + 2 migration; seed 10 luật + `RISK-SCORE` (trọng số + tham số dữ liệu chung); evaluator thuần (mỗi luật 1 file + registry, 10 bước, DataStatus, trạng thái/lần học tính theo `asOf`, nhóm LMS theo lớp học phần); RiskScore cộng dồn học phần, chỉ hiển thị; queue `evaluation-run` (lô 200 SV, idempotent khi retry); tự chạy sau nạp/hoàn tác lô; chặn 2 lần chạy cùng phạm vi; tạo phiên bản luật, chạy thử chỉ đọc, chặn kích hoạt khi chưa chạy thử; trang Admin "Chạy đánh giá" + chi tiết lần chạy.
- Gộp sửa lỗi Phase 3: file mẫu `.xlsx`, BOM cho CSV, báo lỗi tên mất dấu; `seed:demo` mở lại học kỳ demo; lệnh `npm run demo:load`.
- Lỗi tìm ra khi viết test: dòng `FINAL` ghi đè ngày công bố điểm giữa kỳ → chạy lại mốc 10/10 mất `ACA-01`; thêm `CourseResult.processPublishedAt` (rule `10`).
- Kiểm tra: typecheck, lint, format, migration, schema drift, test 275 (+1 bỏ qua), coverage rule-engine 92%, build — xanh. Nghiệm thu: HK2 asOf 15/06 đúng 4 trigger, HK1 asOf 10/10 đúng 13 trigger; chạy lại không đổi; thêm dữ liệu sau 10/10 không đổi kết quả mốc 10/10.
- Kiểm tra tay (Docker): `demo:load` → 4 lần chạy tự động; chạy tay HK1 mốc 10/10 trên giao diện → 13 dấu hiệu (2 Rất cao · 5 Cao · 5 Trung bình · 1 Thấp).
- Còn lại (Phase 5): gắn trigger vào Alert, cooldown (đang tạm 168 giờ), thông báo.
- Tự kiểm tra: Admin → Chạy đánh giá → Học kỳ 1 → mốc 2026-10-10 → Chạy đánh giá ngay → so với `docs/demo-data/KET_QUA_MONG_DOI.md`.

## Phase 5 — Cảnh báo, giao diện Cố vấn học tập và sinh viên (2026-10-13)

- Làm: entity `Alert` (1 / sinh viên / học kỳ, CHECK chỉ tham khảo), `AlertStateHistory`, `Intervention`, `Notification` + migration (đưa `cooldown` về 0); gộp trigger vào cảnh báo trong cùng transaction lần chạy (tạo / cập nhật mức / mở lại theo dấu hiệu mới-nặng hơn / mốc cũ chỉ thêm bằng chứng / không còn hiệu lực sau hoàn tác); máy trạng thái + lịch sử + Audit Log; can thiệp (tự sang Đang xử lý, nội dung bảo mật ẩn với Admin); chuyển cảnh báo khi đổi Cố vấn học tập của lớp hoặc sinh viên đổi lớp; thông báo trong ứng dụng + email qua `send-notifications` (chuông, số chưa đọc).
- Giao diện: Cố vấn học tập (danh sách cần xử lý, Sheet chi tiết nhóm 3 nguồn + bằng chứng tải khi mở, ghi can thiệp, đánh dấu đã xem mức Thấp, sinh viên phụ trách, hồ sơ theo học phần); sinh viên ("Tình hình học tập", liên hệ Cố vấn học tập); Admin (cảnh báo chỉ đọc, lọc "chưa có Cố vấn học tập", xem hồ sơ ghi Audit Log); đăng nhập nhanh 2 sinh viên demo.
- Kiểm tra: typecheck, lint, format, migration, schema drift, test 302 (+1 bỏ qua), build — xanh. Nghiệm thu: đúng 12 cảnh báo theo bảng mới của `KET_QUA_MONG_DOI.md`, 12 thông báo + 11 email; chạy lại không tạo trùng; kịch bản mở lại và tăng mức đúng; Admin không xử lý được, Cố vấn học tập khác không xem được, sinh viên chỉ xem của mình.
- Kiểm tra tay (Docker): chạy 2 mốc → 12 cảnh báo, 11 email trong MailHog; GV001 thấy 8 (HK1), GV002 chỉ KHMT2311012; GV001 xử lý KTPM2311003 tới Đã giải quyết; đổi lớp KTPM2311 sang GV002 → GV001 mất quyền ngay (đã trả lại GV001); sinh viên KTPM2311003/001 đăng nhập nhanh thấy đúng trang của mình.
- Lỗi tìm ra khi tự rà: đánh dấu "không còn hiệu lực" sau hoàn tác có thể bắt nhầm cảnh báo chỉ được thêm bằng chứng — đã sửa (chỉ khi sinh viên không còn trigger nào).
- Tự kiểm tra: đăng nhập nhanh "Cố vấn học tập GV001" → Cảnh báo cần xử lý → Xem → Xác nhận đã xem → Lưu can thiệp → Đánh dấu đã giải quyết; MailHog http://localhost:8025; đăng nhập nhanh "Sinh viên KTPM2311003".


## Phase 6 — Quản trị và vận hành (2026-10-13)

- Làm: trang Cấu hình luật (danh sách 10 luật + RISK-SCORE; form ngưỡng tự sinh từ Zod của luật; bản nháp → chạy thử so với bản đang áp dụng + danh sách sinh viên thêm/bớt ≤ 50 → kích hoạt có xác nhận → gợi ý "Chạy đánh giá ngay"; bỏ nháp = `ARCHIVED`; mỗi luật tối đa 1 nháp); "Chạy đánh giá ngay" chọn được học phần, thanh tiến độ, tóm tắt cảnh báo chất lượng dữ liệu; đánh dấu / bỏ đánh dấu rút học phần ở hồ sơ sinh viên (Audit Log); trang tìm sinh viên `/admin/students`; Nhật ký hệ thống (lọc thời gian, hành động, người, đối tượng — chỉ đọc); trang `/legal/privacy-policy` 7 mục (biến `PRIVACY_*`, thiếu → "[Cần nhà trường xác nhận]"); Tổng quan Admin (KPI, biểu đồ Recharts theo mức/lớp, chất lượng nhập liệu, sinh viên chưa đủ dữ liệu); trang "Bắt đầu" 12 bước, tự đánh dấu, khóa bước thiếu dữ liệu.
- Quyết định (ghi rule `00`, `03`, `04`, `05`, `07`, `08`, `09`, `11`): biểu đồ = Recharts + shadcn Chart; ẩn danh hóa HOÃN theo yêu cầu người dùng.
- Kiểm tra: typecheck, lint, format, migration, schema drift, test 338 (+1 bỏ qua), build — xanh. Lưu ý: chạy cả bộ test liền nhau trong < 1 phút có thể vấp giới hạn đăng nhập 5 lần/phút (test đăng nhập đỏ chập chờn), chạy lại sau 1 phút là xanh.
- DoD (Docker, DB rỗng chỉ `seed`, backup `backups/before-phase6-dod-20261013.dump`): làm theo trang "Bắt đầu" trên giao diện — đăng ký GV001/GV002 (xác minh qua MailHog) → duyệt → tạo 2 lớp → 2 học kỳ → nạp 5 file demo (0 lỗi) → chạy HK2 mốc 15/06 (4 dấu hiệu) và HK1 mốc 10/10 (13 dấu hiệu) → GV001 thấy 3 + 8 cảnh báo, GV002 chỉ KHMT2311012. Không sửa DB tay.
- Còn lại (Phase 7): bảo mật, hiệu năng, backup/restore, responsive/dark mode, kịch bản demo.
- Tự kiểm tra: Admin → Bắt đầu; Cấu hình luật → ATT-03 → sửa "Số lần đi trễ từ" = 1 → Lưu bản nháp → Chạy thử (mốc 2026-10-10) → xem 3 sinh viên thêm vào → Bỏ bản nháp; Sinh viên → tìm KTPM2311003 → Đánh dấu đã rút; Nhật ký hệ thống → lọc "Đánh dấu rút học phần".

## Phase 7 — Hoàn thiện và demo (2026-10-15)

- Sửa logic (chốt với người dùng): chạy theo 1 học phần không hạ mức; cảnh báo lưu "dấu hiệu hiện tại" (`currentTriggerIds`) — điểm danh quá hạn thì GIỮ dấu hiệu cũ, không hạ mức; hết dấu hiệu → nhãn "Lần đánh giá gần nhất không còn dấu hiệu" (không tự đóng); lịch chạy mỗi đêm `SCHEDULED` (tắt khi demo); demo không tự chạy sau nạp; bộ lọc Khoa (Tổng quan, cảnh báo Admin, chọn học phần). 2 migration (sao lưu trước khi chạy).
- Bảo mật: rà STRIDE + checklist `06` (`docs/bao-cao/01`), thêm header bảo mật, sinh `AUTH_SECRET` mới, `STAFF_EMAIL_DOMAIN=@ctuet.edu.vn`; `npm audit` 0 high/critical (6 moderate gián tiếp qua exceljs/minio).
- Hiệu năng (`docs/bao-cao/02`, DB `ewars_perf`): 5.000 SV, đánh giá cả học kỳ ~22 giây; mọi danh sách < 110 ms → giữ phân trang hiện tại. Sao lưu/khôi phục `npm run backup|restore`, diễn tập khớp 100% số dòng, khôi phục 5.000 SV 3,7 giây (`docs/bao-cao/03`).
- Demo: `README.md` (máy sạch, TLS, Google OAuth, đặt lịch sao lưu), `npm run demo:reset -- --yes [--evaluate]`, 8 kịch bản nhỏ `docs/demo-data/kich-ban/` + `npm run demo:scenario -- <số>`, `docs/demo-script.md` (10 phút + "hội đồng hỏi gì → mở gì"), 40 ảnh `docs/screenshots/` (`npm run screenshots`, 0 trang tràn ngang).
- Kiểm tra: typecheck, lint, format, migration, test 356 (gồm 8 kịch bản nghiệm thu), độ phủ rule-engine 91,4% / data-import 89,2% / khác ≥ 60%, Playwright 2/2, build — xanh (`docs/bao-cao/04`).
- Kiểm tay (Docker): `demo:reset --evaluate` → đúng 12 cảnh báo; GV001/GV002/sinh viên; cấu hình luật chạy thử; kịch bản 02 nạp qua worker → đúng 7 cảnh báo.
- DoD máy sạch: clone mới từ GitHub → làm đúng README (npm ci, docker compose up --build, db:init, migration:run, seed, demo:reset --evaluate) trên stack Docker riêng → đúng 12 cảnh báo, Playwright 2/2, kịch bản 08 nạp 2 đợt đúng kết quả.
- Còn lại: ẩn danh hóa sinh viên (hoãn); TLS/Google OAuth khi triển khai thật.
- Tự kiểm tra: `npm run demo:reset -- --yes` → làm theo `docs/demo-script.md`; `npm run demo:scenario -- 8 --evaluate` rồi đọc `docs/demo-data/kich-ban/08-vong-doi-canh-bao/README.md`.

## Phase 8a — Điều chỉnh theo dữ liệu thật của trường (2026-10-19)

- Căn cứ: `docs/doi-soat-du-lieu-truong.md` (ảnh hệ thống trường + Quy chế 336). Rules `00`, `08`–`12` viết lại; 12 luật: ATT-01/02 (theo tiết), LMS-01–04 (trắc nghiệm + bài thực hành có hạn nộp), ACA-01–04 (Điều 11, A = 3,8, ACA-04 so học kỳ trước), COMB-01/02. Bỏ ATT-03 và điểm giữa kỳ.
- Dữ liệu: sao lưu `backups/before-phase8a-20261018.dump` rồi migration làm sạch; bảng mới `lms_activities`, `lms_assignment_submissions`; điểm danh theo tiết; kết quả có được dự thi / vắng thi; `Enrollment.sectionCode`; chốt học kỳ = lần chạy `TERM_CLOSING` rồi mới `closedAt`.
- Nhập: 5 mẫu file mới, mã học phần tự suy từ mã lớp học phần, cảnh báo sai tên / đổi hạn nộp / lệch thang điểm 4, chọn học phần tùy chọn (`COURSE_MISMATCH`), thẻ nhận diện học phần ở màn xem trước, tự tìm dòng tiêu đề.
- Demo v2: lớp KTPM2411, 20 SV giả, 3 môn, HK1 2025–2026, 3 mốc → 10/13/16 cảnh báo (`KET_QUA_MONG_DOI.md`). Demo cũ + 8 kịch bản lưu ở `_luu-tru-v1/` (viết lại Phase 9).
- Kiểm tra: typecheck, lint, format, migration:check, 365 test, build — xanh. Kiểm tay 3 mục DoD đạt. Playwright chưa sửa (8b).
- Tự kiểm tra: `npm run demo:reset -- --yes --evaluate=2` → Admin → Nhập dữ liệu → mở lô điểm danh (thẻ học phần, cảnh báo sai tên) → GV001 xem KTPM2411908 (LMS-03) → Admin → Học kỳ → Chốt học kỳ (mốc 2025-12-31).

## Phase 8b — Nền tảng giao diện dùng chung (2026-10-19)

- Kế hoạch giao diện chia 8b–8f (`docs/implement.md`); giữ shadcn, thêm `pagination`, `breadcrumb`, `command` (cmdk), `popover`, `progress`, `collapsible`, `scroll-area`.
- Phân trang + sắp xếp phía server (`src/lib/list-params.ts`, `DataPagination`, cột `meta.sortKey`): tài khoản, sinh viên, lô nhập, dòng lỗi, lần chạy đánh giá, cảnh báo Admin (trước giới hạn 500), nhật ký. Cỡ trang 20/50/100, giữ bộ lọc, trang vượt quá có nút về trang cuối.
- `DataTable`: < 768px mỗi dòng thành thẻ. Menu gom 4 nhóm (Admin), 768–1023px thu thành biểu tượng. `loading.tsx`/`error.tsx`/`not-found.tsx` cho 3 khu vực + gốc; `EmptyState`; breadcrumb thay nút "Quay lại"; nút "?" mở đúng bước trang Bắt đầu.
- Tìm nhanh Ctrl+K (Admin, CVHT): MSSV/họ tên gõ không dấu, CVHT chỉ lớp mình, 60 lần/phút; đo 20 ms / 5.000 SV (`ewars_perf`, không cần index). Toast lỗi giữ 10 giây (`@/lib/notify`).
- Rules: `03` (thành phần, phân trang, thẻ điện thoại, menu), `07` (tải/lỗi/trống, Ctrl+K, breadcrumb, nút "?").
- Kiểm tra: typecheck, lint, format, migration:check, 376 test, build — xanh. Kiểm tay trên trình duyệt đạt (xem `implement.md`); chưa thử tắt DB để xem trang lỗi.
- Tự kiểm tra: Admin → Nhật ký hệ thống → đổi trang / số dòng / bấm tiêu đề cột; Ctrl+K gõ "le van cuong"; thu nhỏ cửa sổ < 768px xem bảng thành thẻ.

## Phase 8c — Trang quản trị (2026-10-19)

- Rà trước khi code, người dùng chốt: họ tên sắp theo tên rồi họ; RiskScore giữ 0–1 + thanh; danh mục khoa = chip lọc + mục thu gọn.
- Bắt đầu: tài liệu hướng dẫn 4 phần, mỗi bước "Làm gì / Vì sao cần / Cần chuẩn bị (file mẫu)", thanh tiến độ, bước tiếp theo, mục lục, hỏi đáp; thêm bước "Xem lại luật cảnh báo" (nội dung `getting-started-content.ts`).
- Tài khoản: cột Lớp (CVHT: lớp phụ trách + sĩ số, "Chưa gán lớp"; sinh viên: lớp), lọc "CVHT chưa gán lớp", thẻ đếm chờ duyệt / hoạt động / bị khóa bấm để lọc.
- Khoa và lớp: chip khoa (số lớp, SV), bảng phẳng phân trang (khóa mới trước, cột cảnh báo đang mở), tìm + lọc khóa / chưa có CVHT, ô chọn CVHT có tìm kiếm; danh mục khoa thu gọn.
- Kết quả đánh giá: 1 bảng theo sinh viên (SQL tổng hợp, phân trang DB, bỏ giới hạn 500), mở dấu hiệu trong dòng, lọc có dấu hiệu / mức / lớp / luật. Bảng luật dạng thẻ trên điện thoại.
- Rules `03`, `07`. Kiểm tra: typecheck, lint, format, migration:check, 378 test, build — xanh; kiểm tay đạt (xem `implement.md`).
- Tự kiểm tra: Admin → Bắt đầu; Tài khoản → lọc Cố vấn học tập; Khoa và lớp → bấm chip khoa, "Đổi Cố vấn" gõ tìm; Chạy đánh giá → mở 1 lần chạy → bấm "N dấu hiệu".

## Phase 8d — Hai trang tổng quan (2026-10-19)

- Rà trước khi code, người dùng chốt: xu hướng theo các lần đánh giá (mốc dữ liệu), học phần chậm dữ liệu so với ngày dữ liệu mới nhất của học kỳ.
- Service dùng chung `alerts/services/dashboard.service.ts` (+ `advisor-dashboard.service.ts`): tóm tắt cảnh báo, diễn biến, nguồn, học phần, lớp × mức; Admin thêm độ mới dữ liệu, lô lỗi, lớp chưa có CVHT, nhắc thiết lập (`overview.service.ts` viết lại).
- Tổng quan Admin: dải Cần chú ý, 4 thẻ số, tiến độ xử lý + theo mức, biểu đồ diễn biến, nguồn, top học phần, bảng lớp × mức, độ mới dữ liệu; chọn học kỳ + khoa. Mọi khối bấm sang danh sách đã lọc.
- Tổng quan CVHT (`/advisor`): cần chú ý (chờ xác nhận, quá 7 ngày, hẹn theo dõi), 4 thẻ, theo mức / nguồn, lớp phụ trách, 5 SV cần chú ý, diễn biến, hẹn đến hạn, hoạt động gần đây. Danh sách cảnh báo chuyển `/advisor/alerts` (email, chuông, link cũ chuyển hướng).
- Hiệu năng: tạo lại `ewars_perf` theo cấu trúc 8a, đo lại toàn bộ (`docs/bao-cao/02`): tổng quan ≤ 76 ms.
- Kiểm tra: typecheck, lint, format, migration:check, 385 test, build — xanh; kiểm tay Admin + GV001, điện thoại, chế độ tối.
- Tự kiểm tra: Admin → Tổng quan → bấm mục trong "Cần chú ý" / ô bảng lớp × mức; đăng nhập GV001 → Tổng quan → bấm "Cần xử lý".

## Phase 8e — Màn hình CVHT và sinh viên (2026-10-19)

- Rà trước khi code, người dùng chốt: ma trận sinh viên × học phần; dòng thời gian = cảnh báo + can thiệp (chỉ loại) + ngày chốt dữ liệu. Vạch vắng đọc từ ATT-01 đang áp dụng.
- Danh sách cảnh báo (CVHT + Admin): phân trang server, lý do = dấu hiệu nặng nhất, nhãn quá 7 ngày, lọc từ khóa / lớp / mức / nguồn / trạng thái; xuất `.xlsx` + CSV (`/api/alerts/export`, `src/lib/spreadsheet.ts`, Audit Log `ALERT_EXPORT`).
- Thông báo: trang `/advisor/notifications` (tất cả / chưa đọc, đánh dấu từng cái / tất cả), chuông không tự đánh dấu hết, có "Xem tất cả".
- Ma trận `/advisor/matrix` (`class-matrix.service.ts`); hồ sơ sinh viên thêm mức theo nguồn, biểu đồ vắng, ĐTB các học kỳ, dòng thời gian (`student-insights.service.ts`, `rule-engine/services/student-academic.service.ts`).
- Trang sinh viên: thẻ từng học phần với thanh vắng so với vạch, bỏ nhãn "Ổn định"; thẻ "Lần đầu dùng?" cho CVHT và sinh viên.
- Rules `06`, `07`. Kiểm tra: typecheck, lint, format, migration:check, 395 test, build — xanh; kiểm tay GV001 + sinh viên, điện thoại.
- Tự kiểm tra: GV001 → Cảnh báo cần xử lý → lọc + Xuất Excel; Ma trận lớp → bấm 1 ô; mở 1 sinh viên → biểu đồ vắng; đăng nhập sinh viên KTPM2411903 → thẻ học phần.

## Phase 8f — Nạp nhiều file và chốt giao diện (2026-10-20)

- Rà trước khi code, người dùng chốt: 1 lô thật nhiều file (không "nhóm lô"), tối đa 50 file / lô, bảng độ mới theo cách của 8d.
- Nạp nhiều file: bảng mới `import_batch_files` + `import_error_rows.source_file_name` (migration `Phase8fImportFiles`, điền 1 dòng cho lô cũ); tải lên lần lượt từng file (`beginImportUpload` / `addImportFile` / `finishImportUpload`, trạng thái `UPLOADING`); xử lý đọc lần lượt các file, trùng khóa xuyên file, trần 50.000 dòng cả lô; rate-limit 30 lô / giờ.
- Giao diện nhập: kéo thả nhiều file, thanh tiến độ tải lên; xem trước có bảng từng file, dòng lỗi / cảnh báo ghi tên file; file lỗi thêm cột `ten_file`; lịch sử lọc loại / học phần / khoa; bảng "Học phần nào cần nạp dữ liệu" (`getDataFreshness` thêm từng học phần).
- Playwright 2 luồng viết lại theo demo v2; `npm run screenshots` 22 trang (62 ảnh); `docs/demo-script.md` viết lại; README mục 6 ảnh; demo `docs/demo-data/nhieu-file/`.
- Rà 3 khổ + tối + bàn phím: sửa tràn ngang form luật (bảng mức cảnh báo).
- Rules `07`, `12`. Kiểm tra: typecheck, lint, format, migration:check, 402 test, build, e2e (cả image Docker) — xanh.
- Tự kiểm tra: Admin → Nhập dữ liệu → loại "Điểm danh" → kéo 3 file trong `docs/demo-data/nhieu-file/` → xem bảng từng file → Hủy lô; xem bảng "Học phần nào cần nạp dữ liệu"; lọc lịch sử theo học phần.

## Phase 9a — Danh mục Ngành, 5 lớp, tài khoản demo (2026-10-22)

- Rà trước (người dùng chốt, đối chiếu chương trình khung KTPM2311): toàn Khoa CNTT khóa 2024, 5 lớp theo mẫu `KTPM2411`, danh mục Ngành, mỗi lớp 1 CVHT, làm lại KTPM theo HK4 thật (9b), GDTC/GDQP bỏ qua. Kế hoạch 9a/9b/9c ở `implement.md`.
- Bảng `majors` + `administrative_classes.major_id` (migration `Phase9aMajors`), seed 5 ngành; lớp chọn ngành cùng khoa (`MAJOR_DEPARTMENT_MISMATCH`, `MAJOR_NOT_FOUND`).
- Lọc Ngành: Khoa và lớp (cột + lọc), Tổng quan Admin, Cảnh báo sớm (+ xuất file), Sinh viên (`DashboardScope.majorId`, `MajorFilter`).
- Seed demo: 5 lớp, GV001–GV005, học kỳ `HK3_2024` + `HK1_2025`; đăng nhập nhanh Admin + 5 CVHT + 5 SV gom theo lớp (`src/lib/demo-accounts.ts`).
- Rules `06`, `07`, `08`, `09`; `KET_QUA_MONG_DOI.md` (dữ liệu nền), `demo-script.md` cập nhật theo seed mới.
- Kiểm tra: typecheck, lint, format, migration:check, 406 test, build, e2e — xanh.
- Tự kiểm tra: Admin → Khoa và lớp → lọc Ngành; Tạo lớp → chọn khoa CNTT → chọn ngành; Tổng quan → ô Ngành; trang đăng nhập → tab Cán bộ → nút theo lớp.

## Phase 9b — Bộ demo v3 + nghiệm thu (2026-10-23)

- Rà rủi ro giả định trước (người dùng chốt): SV KHDL chuyển đến, ghi `ma_hoc_phan` ở file học lại / HK3, SV sạch theo thiết kế, vòng đời chỉ trong test + thao tác tay, 3–4 học phần / lớp.
- `KET_QUA_MONG_DOI.md` v3 (5 lớp × 1 chủ đề, học phần HK4 thật, `HK3_2024`) viết và duyệt trước; bộ v2 + `nhieu-file` lưu `_luu-tru-v2/`.
- `gen_demo_v3.py`: 100 SV, 1 file / lớp học phần / nguồn (30 + 32 + 10 + 9 + 4 + 12 file), `minh-hoa-loi/`; `demo:load` nạp mỗi thư mục thành 1 lô nhiều file.
- Test nghiệm thu mới `demo-v3-acceptance.test.ts` (helper `tests/helpers/demo-v3.ts`): khớp 100% bảng tính tay ngay lần đầu; test tính năng cũ giữ fixture v2.
- Kiểm tra: typecheck, lint, format, migration:check, 415 test, build — xanh; `demo:reset --evaluate` 24 → 29 → 35.
- Phát hiện: `npm audit` báo Next.js 16.4.0 có lỗ hổng critical (RCE Image Optimization, DoS Server Actions) — chưa nâng cấp, chờ người dùng quyết.
- Tự kiểm tra: `npm run demo:reset -- --yes --evaluate=2` → đăng nhập nhanh từng CVHT GV001–GV005 → Cảnh báo cần xử lý; sinh viên `<lớp>903`.

## Nâng cấp bảo mật Next.js 16.4.3 (2026-10-23)

- `next` + `eslint-config-next` 16.4.0 → 16.4.3 (bản vá mới nhất dòng 16.x), không đổi tính năng; sửa phát hiện ở Phase 9b (RCE Image Optimization API với SVG, DoS App Router qua Server Actions).
- `npm audit --omit=dev --audit-level=high`: 0 high/critical. Còn 6 moderate gián tiếp, chưa có bản vá không phá vỡ: `minio` (qua `query-string`/`decode-uri-component`, `stream-json`) và `exceljs` (qua `uuid` < 11.1.1) — theo dõi lại mỗi phase.
- Kiểm tra: typecheck, lint, format, migration:check, 415 test, build — xanh; image Docker app/worker build lại (Next 16.4.3); `demo:reset --evaluate=2` + e2e 2/2 — xanh.
- Lưu ý: chạy `demo:reset` từ worktree cần `COMPOSE_PROJECT_NAME=ewars` (script gọi `docker compose exec postgres`).

## Phase 9c — Kịch bản trình diễn theo lớp (2026-10-24)

- Rà rủi ro giả định trước (người dùng chốt 8 phương án): vòng đời KHMT lồng vào kịch bản chính trước Chạy 2; chốt học kỳ là bước cuối; kịch bản phụ ghi "số nào đổi"; video dự phòng; mỗi vai 1 cửa sổ (giới hạn đăng nhập nhanh 10/phút); bảng câu hỏi theo lời đời thường; gỡ `demo:scenario`; thêm bộ ảnh sau chốt.
- `docs/demo-script.md` viết lại theo v3 (12 bước, bảng hỏi phủ 12 luật + cột "khi nào", kịch bản phụ A–F); lời nói `docs/bao-cao/kich-ban-thuyet-trinh.md`.
- Gỡ `npm run demo:scenario` + `scripts/load-scenario.ts`; `_luu-tru-v1/README.md` ghi lưu trữ.
- `npm run screenshots` chụp lại theo v3 (62 ảnh) + `-- --closed` (4 ảnh luật học lực sau chốt); README mục 6.
- Báo cáo Word cập nhật theo trạng thái sau 9b (12 luật, bộ v3, 6 sơ đồ vẽ lại, ảnh v3, Hình 8.11–8.13, độ phủ + diễn tập khôi phục đo lại); `docs/bao-cao/03`, `04` cập nhật số đo.
- Kiểm tra: typecheck, lint, format, migration:check, 415 test (độ phủ rule-engine 92,3%, data-import 89,3%), build, e2e 2/2 (image Docker) — xanh.
- Chạy tay trên giao diện: 24 → 29 → 35 cảnh báo, KHMT2411905 mở lại + email, hộp thoại chốt 2 SV, GV002 bị chặn hồ sơ KTPM.
- Tự kiểm tra: `npm run demo:reset -- --yes` → làm theo `docs/demo-script.md` từ bước 1 đến 12.

## Phase 10a — Moodle 5.3 Docker + dữ liệu demo (2026-11-07)

- Làm: nghiên cứu + chốt hướng tích hợp (`docs/tich-hop-moodle.md`); profile Docker `moodle` (Moodle 5.3 LTS ghim SHA-256 + `mod_attendance` ghim commit, PostgreSQL 17 riêng, cổng 127.0.0.1:8080); script PHP `integrations/moodle/cli/{ewars_setup,ewars_seed_demo}.php` (web service chỉ đọc 11 hàm + token; dựng khóa học / điểm danh / trắc nghiệm / thực hành theo JSON); bộ sinh `docs/demo-data/moodle/gen_moodle_demo.py`; lệnh `moodle:up|down|setup|fixtures`; client REST `src/modules/data-import/moodle/client.ts`; env tùy chọn `MOODLE_BASE_URL`, `MOODLE_WS_TOKEN`; học kỳ `HK1_2026` (không đặt hiện tại).
- File chính: `integrations/moodle/**`, `scripts/moodle-{setup,record-fixtures}.ts`, `docs/huong-dan-moodle.md`, `tests/fixtures/moodle/*.json`, `tests/unit/data-import/moodle-client.test.ts`.
- Kiểm tra: typecheck, lint, format, test (+5 test client), build — xanh. `moodle:fixtures` xác nhận tài khoản dịch vụ đọc được dữ liệu cả 20 sinh viên, khớp tình huống thiết kế.
- Ghi chú: thêm commit riêng cho chế độ tự nhập demo (`demo:reset --no-data`, `demo:load --only`) làm từ trước, chưa commit.
- CI đỏ ở `npm audit` (2026-11-07): GHSA-qr28-fpjm-wq7f (high, công bố 29/10) ở `decode-uri-component ≤ 0.5.0` qua `minio@8.0.7 → query-string@7`. Sửa bằng `overrides` ép `decode-uri-component@0.5.1` (bản ESM) chỉ dưới `query-string`: minio chỉ gọi `stringify` (không giải mã) — đã kiểm put/stat/tag/get MinIO + test nạp. KHÔNG ép `query-string@9/10` (chỉ có default export ESM → `qs.stringify` của minio thành undefined). Bỏ override khi minio dùng `query-string` đã vá. Còn 8 lỗ hổng moderate (CI chỉ chặn high).
- Rà soát sau phase (2026-11-08): (1) dữ liệu demo neo ngày cố định → quá 24/11 cả lớp bị báo bỏ bài chương 3 → viết lại bộ sinh bằng TypeScript `scripts/lib/moodle-demo-spec.ts` neo theo ngày chốt (`moodle:setup --cutoff`, mặc định hôm qua), bỏ bản Python; (2) fixture ghi đủ 20 sinh viên + `_meta.json` ở ngày chốt 06/11; (3) container app/worker gọi Moodle bằng `http://moodle`; (4) phát hiện ATT-02 so 2 ngày chốt liền nhau → đồng bộ liên tục làm ATT-02 không bao giờ báo — cần chốt ở 10b.
- Việc còn lại: Phase 10b (đồng bộ kéo + chế độ Chạy tay + trang Kết nối Moodle + kết quả mong đợi chính thức).
- Tự kiểm tra: `npm run moodle:up` → `npm run moodle:setup` → mở http://localhost:8080, đăng nhập `gv.moodle` (mật khẩu `MOODLE_DEMO_PASSWORD` trong `.env`) → 2 khóa học HK1 2026–2027, mục Điểm danh có 15 buổi (12 đã điểm danh), 3 bài trắc nghiệm, 3 bài thực hành; đăng nhập `ktpm2411905` thấy chưa làm 2 bài trắc nghiệm Hệ điều hành.

## Phase 10b — Đồng bộ Moodle, chế độ Chạy tay (2026-11-08)

- Chốt trước code (`docs/tich-hop-moodle.md` 9b): ATT-02 so với ngày chốt cũ nhất trong 14 ngày; Admin bật từng khóa; SV Moodle chưa có trong EWARS bỏ qua + đếm riêng; 1 lần đồng bộ = 3 lô + Xác nhận nạp cả 3. Kết quả mong đợi viết trước: `docs/demo-data/moodle/KET_QUA_MONG_DOI.md`.
- Làm: bảng `moodle_course_links`, `moodle_sync_runs`, `ImportSource.MOODLE`, cột `lms_assignment_submissions.extended_due_at` (2 migration); `data-import/moodle/{schemas,fetch-course,mappers}.ts` (mapper thuần → CSV đúng mẫu), `services/moodle-{link,sync}.service.ts`, queue `moodle-sync` + processor, Server Action `moodle.actions.ts`, trang `/admin/moodle` (`components/moodle/*`), nhãn "Moodle" ở lịch sử nạp; cột tùy chọn `han_rieng` (gia hạn) cho file thực hành + LMS-03/04 dùng hạn riêng; client thử lại lỗi tạm thời.
- Kiểm tra: typecheck, lint, format, migration:check, test (unit + nghiệm thu `moodle-sync-acceptance` + v3/v2 không đổi), build — xanh. Kiểm tay trên giao diện với Moodle 5.3 Docker: bật 2 khóa → Đồng bộ ngay → 480 · 121 · 120 dòng, 0 lỗi → Xác nhận nạp cả 3 → Chạy đánh giá mốc 07/11 → 9/20 SV, 12 dấu hiệu (đúng bảng mong đợi); Hủy chạy đúng; điện thoại không tràn ngang.
- Phát hiện khi làm: Moodle giấu Course ID number nếu thiếu `moodle/course:update`; gọi song song → "Unable to acquire a lock for caching" (đổi sang tuần tự + thử lại); luật suy ra "không nộp" khi thiếu dòng → bỏ dòng gia hạn không đủ, phải lưu hạn riêng.
- Dữ liệu DB dev: học kỳ `HK1_2026` có 3 lô Moodle đã nạp + 9 cảnh báo của lần chạy thử (dọn: `demo:reset` rồi `moodle:setup`).
- Việc còn lại: Phase 10c (plugin `local_ewars` đẩy sự kiện, chế độ Tự động, job hẹn giờ hết hạn, lịch 10 phút/đêm).
- Tự kiểm tra: `npm run moodle:up` → `npm run moodle:setup` → đăng nhập Admin EWARS → Kết nối Moodle → làm theo `docs/huong-dan-moodle.md` mục 5.

## Phase 10c — Đồng bộ Moodle, chế độ Tự động (2026-11-08)

- Rà kế hoạch trước code (người dùng chọn 4 đề xuất, `docs/tich-hop-moodle.md` 9c): tự xác nhận khi lỗi ≤ 10%; dữ liệu xóa trên Moodle chỉ liệt kê; tài khoản hệ thống `SYSTEM_MOODLE`; lịch 10 phút dò dấu vân tay. Kèm: chế độ theo khóa, chặn xác nhận dữ liệu cũ, bỏ qua file theo file mới nhất của khóa (sửa lỗi 10b), DEMO_MODE vẫn tự đánh giá lô Moodle tự động.
- Làm: migration `Phase10cMoodleAuto` (cột chế độ / dấu vân tay / rời khóa, bảng `moodle_event_inbox`); `moodle-{auto,event}.service.ts`, `moodle-queue.ts`, `moodle/{webhook,departures}.ts`; route `POST /api/integrations/moodle/events` (HMAC + chống gửi lại + giới hạn tần suất); worker: tự xác nhận sau kiểm tra, job gom / dò / đêm / hạn nộp; plugin PHP `integrations/moodle/local_ewars` (observer + adhoc task); `moodle:setup` cài URL + khóa bí mật + mở cURL demo; script mô phỏng `ewars_simulate.php`; trang Kết nối Moodle (Bật Tự động, trạng thái, Cần Admin xem, rời khóa / bài đã xóa).
- Kiểm tra: typecheck, lint, format, migration:check, 468 test (+ unit `moodle-auto`, nghiệm thu `moodle-auto-acceptance`), build — xanh. Kiểm tay Moodle Docker: điểm danh vắng → cảnh báo đổi mức sau 34 giây; hết hạn nộp → đánh giá lại sau 5 phút.
- Phát hiện: điểm danh qua web service / app di động của Attendance không phát sự kiện; Docker dừng giữa chừng → mất job gom + lần đồng bộ treo (đã thêm tự phục hồi).
- DB dev: 2 khóa `HK1_2026` ở chế độ Tự động; hạn "Thực hành 2" trên Moodle đã bị đổi khi thử → `npm run moodle:setup -- --reset`.
- Việc còn lại: Phase 10d (kịch bản trình diễn Moodle, sơ đồ tích hợp, ảnh chụp).
- Tự kiểm tra: `npm run moodle:up` → `npm run moodle:setup` → chạy app + worker → Kết nối Moodle → Bật Tự động → làm theo `docs/huong-dan-moodle.md` mục 5 (lệnh `ewars_simulate.php`).

## Phase 10c bổ sung — Chuông cập nhật + kịch bản Moodle trọng tâm (2026-11-08)

- Người dùng chốt: chuông cho Admin + CVHT lớp liên quan; 1 thông báo / lần đánh giá xong (mọi nguồn); tự tải lại 15 giây; kịch bản thuyết trình lấy Moodle làm trọng tâm.
- Làm: bảng `update_notifications` + `alerts/services/update-notification.service.ts` (gọi khi lần đánh giá xong), `data-import/services/import-describe.service.ts` (mô tả lô / lần đồng bộ Moodle), chuông `notification-bell.tsx` cho Admin + CVHT (toast "Tải lại" 20 giây), action `listMyBellAction` / `markUpdatesReadAction`; viết lại `docs/bao-cao/kich-ban-thuyet-trinh.md` (16 slide, demo M1–M9, hỏi đáp Moodle) và `docs/demo-script.md` (A. Moodle, B. nạp file); `ewars_simulate.php --session=N`.
- Diễn tập thật lộ 4 lỗi (đã sửa + test): lô kiểm tra trước khi lần đồng bộ ghi xong; tự coi mình là lần mới hơn (micro-giây); job nạp mất khi worker dừng; plugin không thử lại 404. Gốc: Docker tự bật container cũ (bẫy #0).
- Kiểm tra: typecheck, lint, format, migration:check, 472 test, build — xanh. Kiểm tay: GV001 giải quyết 906 → Moodle điểm danh vắng → chuông "Lớp KTPM2411: 1 mở lại" + email; toast chuông hiện sau 38 giây.
- DB dev: học kỳ `HK1_2026` đã bị diễn tập nhiều lần; trước buổi bảo vệ làm đúng mục Chuẩn bị của `docs/demo-script.md` (demo:reset + moodle:setup --reset + đặt học kỳ hiện tại).
- Tự kiểm tra: đăng nhập Admin hoặc GV001 → chuông góc trên; thao tác trên Moodle (hoặc lệnh `ewars_simulate.php`) → ~1 phút có toast "… vừa cập nhật" + nút Tải lại.

## Phase 11 đợt 0 — Sửa lỗi giao diện và từ ngữ (2026-11-08)

- Rà soát 30 màn hình, báo cáo: https://claude.ai/artifact/BZPB8MSLscXmY1uVLQS1nG. Người dùng chốt: sidebar navy, nền đặc cho mức Rất cao + Cao, đổi thuật ngữ, ẩn mã luật với CVHT, "Điểm ưu tiên" (ghi `07`).
- Lỗi đã sửa: trang sửa luật báo "Only plain objects"; bảng Tài khoản cắt cột thao tác (email gộp cột họ tên, ẩn `SYSTEM_MOODLE`); ô học kỳ cắt chữ; nút Moodle "cả 3" (đếm đúng nguồn chờ xác nhận); thanh "SV có cảnh báo" màu xanh lá; "· và N dấu hiệu" thừa dấu chấm; điểm ưu tiên CVHT thiếu badge độ đầy dữ liệu; lưới hướng dẫn 3 ô.
- Từ ngữ: Nạp → Nhập, lô → đợt nhập, Chạy tay → Thủ công, Mốc dữ liệu → Tính đến, bỏ chữ demo, bỏ gạch dài (trừ dòng bắt buộc của `03`), lời nhắn Moodle không còn tên hàm / biến môi trường. Lý do COMB-01/02 ghi tên nguồn + mức (`describeSignals`).
- Kịch bản `docs/demo-script.md`, `docs/bao-cao/kich-ban-thuyet-trinh.md` đã đổi thuật ngữ; báo cáo Word chưa (đợt 4).
- Kiểm tra: typecheck, lint, format, 473 test xanh; kiểm trên app 16 trang, không còn từ cũ, không lỗi console. Chưa chạy Playwright e2e và build.
- Còn: bảng Lịch sử nhập (21px) và bảng Lớp (42px) vẫn cuộn nhẹ, xử lý ở đợt 3. Cảnh báo đã có trong DB giữ lý do cũ có mã luật đến lần đánh giá sau.
- Tự kiểm tra: Admin → Tài khoản, Cấu hình luật → ATT-01; CVHT → Tổng quan, mở 1 cảnh báo.

## Phase 11 đợt 1 — Màu, khung, cỡ chữ (2026-11-08)

- Token: sidebar navy `#0F2A5C`, nền làm việc `#F1F5FB`, chữ phụ `#475569`, tiêu đề trang 26px, `text-xs` = 13px. Mức Rất cao + Cao nền đặc chữ trắng, Trung bình + Thấp nền nhạt (`globals.css`, ghi `03`).
- Khung: sidebar navy + logo trên đĩa trắng + tên trường đủ 2 dòng; menu tài khoản `layout/user-menu.tsx` (avatar, đổi giao diện, chính sách dữ liệu, đăng xuất), bỏ `theme-toggle.tsx`; cụm học kỳ nổi hơn; nhóm menu "Bắt đầu" đổi thành "Tổng hợp".
- Độ rộng đặt 1 lần ở `AppShell`: 12 trang Admin đo mép trái đều 280px (trước đó 280–464px).
- Kiểm tra: typecheck, lint, 473 test xanh; xem trên app desktop, tablet, điện thoại, chế độ tối; điện thoại không tràn ngang; đăng xuất qua menu chạy được. Chưa chạy Playwright e2e và build.
- Còn: đợt 2 (Tổng quan, danh sách + chi tiết cảnh báo, Ma trận, trang Sinh viên, đăng nhập).
- Tự kiểm tra: đăng nhập Admin, xem sidebar + cột Mức ở Cảnh báo sớm; bấm tên góc phải mở menu tài khoản.

## Phase 11 đợt 2 — Sáu màn hình trọng tâm (2026-11-08)

- Tổng quan Admin + Cố vấn: băng rôn đỏ kèm nút đi thẳng tới việc cần làm, 1 thẻ số nền navy, thanh tiến độ đúng màu trạng thái, bảng theo lớp dùng màu mức, Độ mới dữ liệu gọn 4 ô. Khối hướng dẫn tự thu gọn từ lần xem thứ hai.
- Cảnh báo: vạch màu đầu dòng, gom theo mức, bấm cả dòng để mở, bỏ cột Trạng thái ở tab Cần xử lý, bộ lọc thu vào 1 nút. `DataTable` thêm `rowClassName`, `onRowClick`, `groupLabel`.
- Chi tiết: đầu Sheet ghi "N dấu hiệu: nguồn", nút Xác nhận + Ghi can thiệp ghim đáy, thao tác phụ vào menu Khác.
- Ma trận: ô cùng kích thước, màu đặc, "Cả học kỳ" lên đầu, bỏ dấu chấm thừa. Trang Sinh viên: 3 thẻ số, khối "Việc nên làm" chỉ hiện khi có, tông hổ phách thay đỏ, thẻ 3 cột.
- Đăng nhập: nửa trái navy, thêm `h1`, Tài khoản trình diễn thu gọn (đã đổi `tests/e2e/helpers.ts`, `scripts/screenshots.ts`). Ghi `03`, `07`.
- Kiểm tra: typecheck, lint, 473 test xanh; xem trên app desktop + điện thoại, không tràn ngang. Chưa chạy Playwright e2e và build.
- Còn: đợt 3 (Nhập dữ liệu, Chạy đánh giá, Moodle, Nhật ký, Bắt đầu, Cấu hình luật), đợt 4.
- Tự kiểm tra: GV001 → Tổng quan → Xử lý ngay → bấm 1 dòng; Ma trận lớp; sinh viên → Tình hình học tập.

## Phase 11 đợt 3 — Trang quản trị (2026-11-08)

- Nhập dữ liệu: 3 tab theo URL (Nhập mới, Cần nhập, Lịch sử), dải nhắc đợt nhập chờ xác nhận, trạng thái có màu, số dòng lỗi đỏ, gom 10 nút mẫu vào 1 menu, hết cắt cột.
- Chạy đánh giá: khối lần chạy gần nhất, cụm số theo mức ở lịch sử, lọc theo học kỳ (mặc định hiện tại), cột Tính đến ghi "Lúc chạy" khi trùng thời điểm. Trang kết quả dùng thẻ số mới.
- Nhật ký: tên đối tượng và nhãn tiếng Việt, JSON + mã lỗi gấp vào "Thông tin kỹ thuật" (`presentAuditDetail`, test mới). Bắt đầu: gấp giai đoạn đã xong (3.250 → 2.467px). Luật: gom theo nhóm, trang sửa còn 1 bảng + báo số giá trị đã đổi.
- Moodle: khung trạng thái có màu, câu dẫn ngắn, cột "Mã lớp học phần". Học kỳ: nút Chốt kiểu cảnh báo. Lớp: gộp Khoa + Ngành, hết cắt cột. Chi tiết đợt nhập: tiêu đề kèm học phần, "đồng bộ tự động", rút gọn ngày chốt.
- Kiểm tra: typecheck, lint, format, 475 test xanh; xem 14 trang desktop + 5 trang điện thoại, không tràn ngang, không lỗi console. Chưa chạy Playwright e2e và build.
- Còn: đợt 4 (điện thoại, chế độ tối, trang trống, dữ liệu trình diễn, ảnh, báo cáo Word; cột mức ở danh sách Sinh viên).
- Tự kiểm tra: Admin → Nhập dữ liệu (3 tab), Chạy đánh giá, Nhật ký hệ thống, Bắt đầu, Cấu hình luật.

## Phase 11 đợt 4 — Hoàn thiện, bộ demo v4 (2026-11-08)

- Bộ demo v4 làm lại từ đầu (người dùng chốt): 6 lớp, 110 sinh viên mỗi người một tên, cố vấn có tên người, lớp năm nhất `KTPM2511`, thêm `GV006`, `GV007` (chờ duyệt), `HK2_2024`, điểm danh 4 ngày chốt, 9 đợt nhập, 7 file minh họa lỗi. Bộ v3 lưu ở `_luu-tru-v3/`.
- `KET_QUA_MONG_DOI.md` viết tay trước, có ma trận bao phủ từng nhánh luật. Engine khớp ngay: 52 → 44 → 42 dấu hiệu, 32 → 40 → 50 cảnh báo, thông báo 32/30 · 11/11 · 11/11.
- Test `demo-v4-acceptance` thêm: đủ trạng thái cảnh báo KHMT (Đang xử lý, Bỏ qua, Mở lại, Không còn hiệu lực + cảnh báo mới), học lại lần 3, học kỳ đầu khóa, 7 file lỗi.
- Giao diện: thẻ cảnh báo điện thoại gọn (167 → 116px), trang Sinh viên phụ trách thành thẻ + tìm kiếm + mức cao lên đầu, cột Cảnh báo ở danh sách Sinh viên, màu chữ chế độ tối đạt 4,5:1, thay các câu trống bằng `EmptyState`, trang 404 canh giữa. Ghi `03`, `07`.
- Sửa `demo-script.md`, `kich-ban-thuyet-trinh.md`, README, e2e, script ảnh theo v4.
- Ảnh chụp lại 66 tấm, không tràn ngang. Báo cáo Word bản hội đồng: đổi thuật ngữ, số liệu v4, 13 ảnh mới, thêm câu giải thích "Điểm ưu tiên", vẫn 83 trang (bản cũ `backups/Bao-cao-do-an-CTUT-EWARS.truoc-dot4-20261108.docx`).
- Kiểm tra: typecheck, lint, format, migration:check, 484 test, build, e2e 2/2 xanh; kiểm trên app desktop + điện thoại + chế độ tối, 0 chữ dưới 4,5:1.
- DB dev đã `demo:reset -- --yes` (có tự sao lưu): chưa chạy đánh giá. Moodle demo chưa dựng lại.
- Còn: báo cáo kỹ thuật Word vẫn 10 luật (ngoài đợt này); chạy `npm run moodle:setup -- --reset` trước khi thử Moodle.
- Tự kiểm tra: Admin → Sinh viên (cột Cảnh báo); chạy đánh giá mốc 2025-10-10 → 32 cảnh báo; GV006 → sinh viên năm nhất sau chốt; mở điện thoại xem Cảnh báo cần xử lý.

## Phase 12 — Cố vấn học tập gửi email cho sinh viên (2026-12-16)

- Làm: giảng viên yêu cầu; người dùng chốt CVHT chủ động gửi, lời nhắn tự điền theo dấu hiệu (12 câu gợi ý, sửa được), ô gửi bật sẵn khi xác nhận, gửi hàng loạt ≤ 50, không nhận thư trả lời. Mỗi thư = 1 can thiệp loại Email + Audit Log `ALERT_STUDENT_EMAILED`; thư không có Điểm ưu tiên / mức. Gửi lại phải xác nhận; "đã gửi" tính từ lần mở lại gần nhất.
- File chính: `src/modules/alerts/services/{student-email.service,student-email-template}.ts`, `alert.actions.ts`, `components/alerts/{student-email-panel,bulk-email-bar,alert-sheet,alerts-table}.tsx`, migration `Phase12StudentEmail` (thêm `notifications.intervention_id`, `evaluation_run_id` cho phép NULL).
- Kiểm tra: typecheck, lint, format, migration:check, 501 test (+17), build, worker:build xanh; e2e `advisor-handling` sửa theo luồng mới, chạy xanh.
- Kiểm tay (DB dev, học kỳ Moodle `HK1_2026`, GV001): xác nhận `KTPM2411903` kèm thư; gửi hàng loạt 903/904/905 → 2 thư, bỏ qua 1; MailHog nhận đúng 3 thư; sinh viên 903 thấy cảnh báo. 3 cảnh báo này đã đổi trạng thái — trước buổi bảo vệ vẫn `demo:reset -- --yes`.
- CI PR #24: `npm audit` chặn vì lỗ hổng mới công bố (`cross-spawn` critical, `unzipper` high) → `overrides` (HANDOFF bẫy #37); còn 14 moderate (gồm Next 16.4.4 — PR #18), không chặn CI.
- Còn: báo cáo Word chưa thêm phần email sinh viên; test riêng Admin gọi Server Action (đang chặn ở `runAction` chỉ `ADVISOR`).
- Tự kiểm tra: GV001 → Cảnh báo cần xử lý → mở 1 cảnh báo → "Xem / sửa lời nhắn" → "Xem trước thư" → Xác nhận đã xem → mở http://localhost:8025; tick nhiều dòng → "Xác nhận và gửi email".

## Phase 13 — Dọn nền + đặc tả luật v3 (2026-12-19)

- Gộp PR: commit việc dở trên `bai-bao` (lịch buổi Moodle demo, `.gitignore`, gỡ 3 mục nhạy cảm, `ewars_nckh_drill.php`); gộp #9–#17, #19–#24 và #25 (`bai-bao`) vào `main` bằng merge commit; đóng #18 vì Next 16.4.3 đã vào qua #19 (gộp riêng thì xung đột `PROGRESS.md`). Tag `v1-do-an-3`, nhánh `phase-13` từ `main`.
- `npm audit fix` (không `--force`): vá `vite` critical làm CI `main` đỏ; còn 16 mức trung bình (glob/uuid qua `typeorm`, `exceljs`) cần nâng bản lớn — để lại.
- Lỗi 18/12: 1 khóa Moodle chỉ nối 1 học kỳ (`MOODLE_COURSE_IN_OTHER_TERM`, tính liên kết đang bật hoặc đã đồng bộ); bài thực hành + dòng trắc nghiệm "Chưa làm" có hạn nộp ngoài học kỳ → `TERM_MISMATCH`; trang Kết nối hiện "Đã nối với …" và cảnh báo ngày bắt đầu khóa ngoài học kỳ. File: `moodle-link.service.ts`, `types/{academic-row,lms-assignment.import,lms-quiz.import}.ts`, `components/moodle/course-link-table.tsx`; test `moodle-sync-acceptance` +3 ca.
- `08` bản 3 — **người dùng duyệt 2026-12-19** sau rà soát như hội đồng: 14 luật, mã giữ khi cùng nghĩa / mã mới khi đổi nghĩa, ENG-01 theo buổi + chỉ thao tác học, ENG-02 chỉ tuần có buổi, ATT-04 tính cả A và E, luật thử nghiệm mức Thấp, chấm báo 2 con số. Rà soát đổi thêm: `CRITICAL` chỉ cho vượt quy chế (COMB-01 → Cao), ATT-05 → Cao, buổi không ai có mặt = buổi nghi lỗi, đếm theo buổi cho mọi môn (bảng ngưỡng 10–30 buổi), ENG-03 theo buổi, ENG-02 nền ≥ 1 ngày/tuần, (b) chỉ loại ca đã thỏa Đ1, Đ2 bài không nộp = 0; chống rò rỉ cho điểm / gia hạn; bảng ca kiểm thử. Bản 2 (code đang chạy tới Phase 17) ở `docs/rules/_luu-tru/`.
- `00`, `09`–`12`: tách rõ "Bản 2 — đang chạy" / "Thiết kế bản 3 — CHƯA cài" (chỉ tài liệu, tên tạm): buổi học + điểm danh từng buổi + ghép ký hiệu theo khóa, nhóm + "áp dụng cho ai", mã bài ổn định, hạn riêng / gia hạn có lúc đặt, điểm bài, tài liệu + lượt mở đầu, truy cập theo ngày, bộ dữ liệu chuẩn (13 file / lớp học phần), học kỳ chạy lại (`isReplay`, tuần k) + bảng cắt dữ liệu theo tuần, `SYSTEM_REPLAY`, `REPLAY_WEEK`, mã kiểm tra chất lượng. Câu hỏi #8 để Phase 14.
- Kiểm tra: typecheck, lint, format, migration:check, 504 test (+3), build xanh; kiểm tay trang Kết nối Moodle trên dev server. Lần sửa tài liệu cuối: format:check xanh (không đụng code).
- Gộp PR #26 vào `main` (2026-12-20, merge commit `98f2c36`), CI `main` xanh, không còn PR mở — đạt DoD. Tiếp: Phase 14.
- Tự kiểm tra: Admin → Kết nối Moodle → chọn "Học kỳ 1, 2025–2026": 4 khóa HK1 2026–2027 hiện "Đã nối với…, không bật được" + dòng cam "Bắt đầu …, ngoài học kỳ".

## Phase 14 — Dữ liệu theo buổi, theo bài, theo ngày (2026-12-20)

- Hỏi đầu phase (người dùng chốt): #8 sinh viên vào khóa muộn → KHÔNG tính buổi / bài / tài liệu trước lúc ghi danh (`ghi-danh.csv` → `Enrollment.enrolledAt`); 1 loại nhập `COURSE_DATASET`; mapper Moodle bản 3 dời sang Phase 18.
- Dữ liệu: sao lưu `backups/ewars-20261220-000824.dump`; 12 bảng mới (buổi, điểm danh từng buổi, ghép ký hiệu, nhóm + thành viên, áp dụng cho ai, hạn riêng, điểm bài, tài liệu + lượt mở đầu, truy cập theo ngày, độ phủ nguồn) + cột mới ở `LmsActivity`, `LmsAssignmentSubmission`, `Enrollment` — migration `Phase14SessionData`. `AttendanceSummary` giữ làm nguồn cũ.
- Nạp: `data-import/types/dataset/` — 14 file / lớp học phần, nhận diện theo tên (được thêm tiền tố mã lớp), đọc theo thứ tự phụ thuộc, chung 1 ngữ cảnh; lỗi mới `NOT_IN_AUDIENCE`, `UNMAPPED_STATUS`; chỉ thêm / cập nhật; hoàn tác như cũ (giữ ghép ký hiệu). Khung nhập: `planPass` + `accept` (`import-processor.service.ts`), `summary.dataset`, bỏ chống trùng từng file cho loại này, chặn xác nhận khi còn ký hiệu chưa xác nhận.
- Giao diện đợt nhập: bảng số dòng theo file × lớp học phần, mục "Ký hiệu điểm danh" (gợi ý P/L/E/A, Admin chọn + xác nhận, Audit Log `ATTENDANCE_STATUS_MAP_CONFIRMED`); menu "Tải file mẫu" thêm gói `.zip`. Mẫu `public/templates/bo-du-lieu-chuan/` (`npm run templates:build` sinh `.zip`).
- Agent tự chốt khi cài (đã ghi `12`): `bo-du-lieu.json` → `lop-hoc-phan.csv`; mọi file có `ma_lop_hoc_phan`; `lan_thu` bắt buộc ở lượt trắc nghiệm; ghép ký hiệu chỉ có dòng khi đã xác nhận (không thuộc lô). Rules sửa: `08`, `09`, `10`, `12`, `implement.md`.
- Kiểm tra: typecheck, lint, format:check, migration:check, 528 test (+24: mẫu + `import-dataset.test.ts` — nạp đủ mẫu, lớp 2 nhóm mẫu số đúng nhóm, chặn ký hiệu, hoàn tác, nạp lại), build, worker:build xanh. Migration trên DB trống: CI.
- Kiểm tay (DB dev, `HK1_2026`, bản mẫu dời ngày): tải 14 file → 50/50 dòng hợp lệ, bảng theo lớp học phần, 6 ký hiệu (1 không đoán được), nút nhập bị khóa → hủy đợt nhập (không ghi dữ liệu).
- Còn: luật bản 3 chưa dùng các bảng mới (Phase 17); lệnh ghép 4 file (Phase 15).
- Tự kiểm tra: Admin → Nhập dữ liệu → "Tải file mẫu" → "Bộ dữ liệu chuẩn (theo buổi)" (.zip); giải nén, chọn loại "Bộ dữ liệu chuẩn", chọn cả 14 file → xem bảng + mục "Ký hiệu điểm danh" (cần học kỳ phủ tháng 1/2027, hoặc sửa ngày trong file cho vào học kỳ đang có) → Hủy đợt nhập.

## Ngừng tự tải lên 4 loại nhập bản 2 (2026-12-20, nhánh `phase-14`)

- Người dùng chốt "ẩn ngay, xóa sau": Admin chỉ tự nhập Danh sách sinh viên + Bộ dữ liệu chuẩn (dự phòng khi Moodle lỗi). `RETIRED_TYPES` + `isRetiredImportType`/`allImportTypes` ở `data-import/types/registry.ts`; Server Action tải lên từ chối loại cũ; bỏ nút "Nhập lại file đã sửa" cho lô cũ; tab Lịch sử vẫn lọc được mọi loại.
- Trang Bắt đầu: bước điểm danh / bài đổi chữ (file mẫu = Bộ dữ liệu chuẩn .zip); bỏ bước "Nhập kết quả học phần" và bỏ chặn "Chốt học kỳ" khi chưa có kết quả (chốt học kỳ vốn không bắt buộc kết quả).
- Giữ code 4 loại (đồng bộ Moodle bản 2, `demo:load`, test). Xóa hẳn sau Phase 18 (đã ghi `implement.md`). Rules: `12`.
- Test: thêm `registry.test.ts`; e2e `import-errors` đổi sang nhập danh sách sinh viên (chưa chạy e2e).

## Phase 15 — Lệnh ghép 4 file của giảng viên (2026-12-20)

- Hỏi đầu phase (người dùng chốt): viết TypeScript; hoãn Moodle demo đúng phiên bản trường (làm với file diễn tập Moodle 5.3); bỏ hẳn cờ IP (migration `Phase15DropOffCampus` xóa `session_attendances.off_campus`, mẫu bỏ cột `ngoai_mang_truong`); chép fixture nhỏ (dữ liệu giả) lên repo.
- Lệnh: `npm run ghep -- <thư mục 4 file> [--ra …] [--ma-lop-hoc-phan …] [--hoc-ky …]` (`scripts/merge-teacher-files.ts`) → 14 file bộ dữ liệu chuẩn + `bao-cao-kiem-tra.md`; có lỗi thì không ghi bộ dữ liệu, mã thoát 1. Nhận diện 4 file theo nội dung; đọc `.mbz` (tar.gz / zip), xlsx / ods / csv.
- Code: `src/modules/data-import/teacher-files/` (hàm thuần: sao lưu XML, nhật ký phân loại theo cột Description tiếng Anh, điểm danh, sổ điểm, ghép MSSV, cấu trúc khóa + nhóm theo giới hạn truy cập / tên mục, dòng theo sinh viên, báo cáo).
- Quy tắc ghép + bảng sự kiện → thao tác học đã ghi `10`, `12` (+ trỏ ở `08`); `implement.md` tick.
- Test: `tests/fixtures/ghep-4-file/` + đáp án rút gọn (không họ tên / IP); `teacher-files-merge.test.ts` khớp mốc `dung_lai.py`: điểm danh 997 (thiếu đúng 17 dòng em bị hủy ghi danh), tự bấm 780/780 đúng giờ, nộp bài, trắc nghiệm 98/98 cả điểm, truy cập theo ngày + mở tài liệu đúng mọi cặp, ghép theo họ tên không sai; `teacher-files-parsers.test.ts`; `tests/integration/merge-teacher-files.test.ts` nạp đầu ra qua `COURSE_DATASET`: 0 lỗi, đủ 14 bảng.
- Báo cáo kiểm tra chéo bản diễn tập: 0 lỗi; cần xem = nhóm đoán theo tên mục (khóa không đặt giới hạn truy cập), 4 tài liệu trùng tên, 1 gia hạn (nhật ký không có hạn mới), 1 em có nhật ký nhưng bị hủy ghi danh.
- Còn: ghép 4 file THẬT của khóa GVHD (chưa có file — mốc cứng của phase); Moodle demo đúng phiên bản + nhãn tiếng Việt (chờ phiên bản EL trường).
- Tự kiểm tra: `npm run ghep -- tests/fixtures/ghep-4-file --sao-luu tests/fixtures/ghep-4-file/sao-luu.mbz --diem-danh tests/fixtures/ghep-4-file/diem-danh-day-du.xlsx --ra du-lieu-that/thu` → mở `du-lieu-that/thu/bao-cao-kiem-tra.md`.

## Phase 16 — Lệnh chạy lại theo tuần (2026-12-20)

- Hỏi đầu phase (người dùng chốt): lệnh không phụ thuộc bộ luật (chạy luật đang áp dụng — bản 2 chỉ luật bài ra cảnh báo trên bộ dữ liệu chuẩn); ký hiệu điểm danh đoán được thì tự xác nhận, không đoán được thì dừng + `--ky-hieu`; email chặn 2 lớp (lệnh + worker, chỉ MailHog cục bộ); lệnh tự tạo học kỳ mã `CL…`, không đặt hiện tại.
- Lệnh: `npm run chay-lai -- <thư mục bộ dữ liệu> --hoc-ky CL1_2025 --tao --bat-dau … --ket-thuc …` rồi `--tuan <k>` / `--tuan-ke-tiep` / `--lam-lai` (`scripts/replay-weeks.ts`). Mỗi tuần: cắt bộ dữ liệu chuẩn tới hết tuần k (cộng dồn) → 1 lô `COURSE_DATASET` (nạp 2 bước trong tiến trình, người thực hiện `SYSTEM_REPLAY`) → đánh giá `REPLAY_WEEK` với asOf = 23:59:59 ngày cuối tuần → in tóm tắt (em mới bị báo, theo mức, theo luật). Nhảy tuần chạy bù, lùi tuần phải làm lại từ đầu.
- Dữ liệu: `Term.isReplay/replayWeek/replayDatasetRef`, `EvaluationRun.replayWeek` (UNIQUE theo học kỳ), `EvaluationTrigger.REPLAY_WEEK`, tài khoản hệ thống `SYSTEM_REPLAY`; migration `Phase16ReplayTerm`.
- Code: `src/modules/data-import/replay/` (tuần, cắt theo bảng `12`, đọc thư mục + gói lô, ghép ký hiệu), `services/replay{,-summary,-reset}.service.ts`, `lib/mail-safety.ts` (lớp 2 ở `notification.service.ts`).
- Chặn trên học kỳ chạy lại: nhập tay, Moodle, Chạy đánh giá, lịch đêm, tự đánh giá sau nạp, hoàn tác lô, chốt; "học kỳ liền trước" bỏ qua học kỳ chạy lại; form nhập / chạy đánh giá không liệt kê.
- Test: `tests/unit/data-import/replay.test.ts` (14), `tests/integration/replay-weeks.test.ts` (6): tuần 1→21 trên bản diễn tập, sau mỗi tuần DB không có dòng sau asOf, điểm danh cuối = 997 như nạp cả file; chạy lại tuần 21 không thêm cảnh báo / thư; lùi / quá tuần bị từ chối; làm lại từ đầu sạch. Toàn bộ 579 test xanh, typecheck, lint, format, migration:check, build, worker:build xanh.
- Thử tay trên DB dev (dữ liệu giả: lớp `NCKH2511` + 59 sinh viên diễn tập, CVHT GV006, học kỳ `CL1_2025`): tuần 1–4 không cảnh báo, tuần 5 có 10, tuần 6 có 19, tuần 21 có 59 (luật bản 2 trên dữ liệu diễn tập — hiệu chỉnh ở Phase 17); chuông CVHT "Chạy lại theo tuần: dữ liệu tới hết tuần k"; worker gửi 24 thư ra MailHog; lô của lệnh khóa hoàn tác; `--lam-lai` hỏi gõ lại mã. DB dev để ở tuần 4.
- Giới hạn: hồ sơ sinh viên vẫn là giao diện bản 2 (điểm danh theo buổi chưa hiện — Phase 17/18); ngày ở dòng thời gian là giờ thật chạy lệnh, không phải mốc tuần.
- Tự kiểm tra: `npm run chay-lai -- --hoc-ky CL1_2025 --tuan-ke-tiep` → đăng nhập nhanh GV006 → Cảnh báo cần xử lý → chọn học kỳ "Học kỳ 1, 2025–2026 (chạy lại)" → thấy cảnh báo mới; chạy thêm vài tuần thấy tăng dần.

## Phase 17 — Bộ luật 3 (2026-12-21, nhánh `phase-17`)

- Hỏi đầu phase (người dùng chốt): 2 bộ luật song song tới Phase 18 (cột `rule_versions.rule_set`; học kỳ chạy lại dùng bộ 3, học kỳ thường giữ bộ 2); buổi nghi lỗi loại khỏi nhóm truy cập; "cả lớp có mặt liền" / "điểm danh cùng lúc" để Phase 19; câu chữ không có "ví dụ / demo"; đồng ý sao lưu (`backups/ewars-20261220-222232.dump`).
- Agent đề xuất, người dùng duyệt 2026-12-21 (ghi `08`): buổi / tuần cả lớp không có thao tác học không tính cho nhóm truy cập (cảnh báo chất lượng `CLASS_NO_LEARNING`); chi tiết nhỏ khác ở đoạn "Chốt khi cài" đầu `08`.
- Code: `rule-engine/evaluator/v3/` (14 luật, điểm ưu tiên 3 nhóm điểm danh · bài · truy cập, độ mới theo buổi, kiểm tra chất lượng theo lớp học phần, câu hành động "còn được vắng N buổi"), `evaluator/rule-sets.ts`, `services/{term-evaluator,evaluation-loader-v3,student-snapshot-v3.service}.ts`; migration `Phase17RuleSetV3`, seed bộ 3; Cấu hình luật chia 2 nhóm; mẫu email + nhãn; hồ sơ sinh viên (buổi / bài / truy cập) + ma trận lớp theo bộ 3 ở học kỳ chạy lại.
- Mục 2 (ngừng ACA/COMB-02, nạp kết quả, chốt theo học lực) dời Phase 18 vì chạy song song. Rules sửa: `00`, `08`, `11`, `implement.md`.
- Test: `tests/unit/rule-engine/v3/` 75 ca (≥ 4 ca / luật, rò rỉ thời gian, FULL/PARTIAL/INSUFFICIENT trên 3 nhóm mới) + helper `evaluator-v3-fixtures.ts`; `replay-weeks` kiểm bộ 3 + hồ sơ khớp lý do ATT-01. Độ phủ `rule-engine/evaluator`: dòng 99,3%, lệnh 97,4%, nhánh 88,9%. Toàn bộ 670 test (57 file) xanh; typecheck, lint, format, migration:check, build, worker:build xanh.
- So bản diễn tập tuần 21 (59 em): bộ 2 báo 59/59 (LMS-03 báo nhầm bài theo nhóm); bộ 3 báo 40/59 — Rất cao 21 (vượt ngưỡng cấm thi), Cao 5, TB 11, Thấp 3. ENG-01/02 cao nhất tuần 15 rồi giữ dấu hiệu cũ vì nhật ký chỉ tới 05/01/2026 (dữ liệu chưa cập nhật).
- Giới hạn: ngày ở dòng thời gian hồ sơ là giờ thật chạy lệnh; "Sinh viên diễn tập NN", học phần "(thử dựng lại)" là dữ liệu diễn tập Phase 15–16 trong DB, không phải chữ của code.
- Tự kiểm tra: đăng nhập nhanh Admin → Cấu hình luật (2 nhóm) → ENG-01 bộ 3 → tạo nháp, chạy thử trên học kỳ "(chạy lại)"; GV006 → Cảnh báo cần xử lý → chọn học kỳ "(chạy lại)" → mở cảnh báo, bấm tên sinh viên xem hồ sơ (Vắng x/y buổi, Đã nộp a/b bài).

### Vá sau rà soát như hội đồng (2026-12-21, nhánh `phase-17`, trước khi gộp PR #30)

- Người dùng duyệt: bài nghi lỗi (đã đến hạn mà không em nào nộp → bỏ khỏi `D`, `B`, chuỗi LMS-06, điểm ưu tiên; cảnh báo `ACTIVITY_SUSPECT`); email sinh viên bỏ 4 luật thử nghiệm (`EXPERIMENTAL_RULE_CODES` khớp `meta.experimental`); đối chiếu độc lập làm ngay.
- Agent sửa theo nguyên tắc sẵn có: `ATT-05` + hồ sơ sinh viên lấy ngưỡng cấm thi / cách đếm vắng có phép theo `ATT-01` (bỏ 2 trường riêng của `ATT-05`); `OVERRIDE_TIME_UNKNOWN` đếm cả hạn nhóm; trung vị `LMS-08` bỏ em đã rút; hồ sơ nạp dữ liệu lớp học phần 1 lần thay vì 1 lần / học phần.
- Test: thêm ca cho LMS-06 (Cao, MISSING), LMS-07 (không báo, lấy lúc thêm bài, nộp trễ loại), ATT-03, LMS-04, ENG-03, ATT-05 theo ATT-01, bài nghi lỗi (4 ca); `tests/helpers/v3-oracle.ts` tính lại ATT-01/04/05, LMS-05/06 thẳng từ bộ dữ liệu → khớp DB của lệnh chạy lại ở tuần 6/10/15/21 (224 dấu hiệu, kể cả số "Vắng V/T buổi").
- Chạy lại bản diễn tập `CL1_2025` (sao lưu `backups/ewars-20261221-102951.dump`): không có bài nghi lỗi, kết quả giữ 40/59 em. Rules sửa: `06`, `08`, `11`, `implement.md`.

## Phase 18 — Dữ liệu HK2_2025, đồng bộ Moodle mới, 1 bộ luật (2026-12-22, nhánh `phase-18`)

- Chốt đầu phase: cấu trúc lớp mô phỏng dùng được cho học máy, dữ liệu hiển thị không có chữ "demo / mẫu / dựng lại" (tài liệu đi kèm ghi rõ là mô phỏng); sao lưu rồi xóa 2 bảng cũ (`backups/do-an-3-truoc-phase-18-20261222.dump`, giữ lâu dài); DB máy dựng lại.
- Dữ liệu: `npm run moodle:hoc-ky` dựng 5 lớp học phần trên Moodle (326 sinh viên, 335 lượt đăng ký, 19 tuần), xuất 4 file, ghép. Kết quả mong đợi do `tinh_ket_qua.py` tính độc lập, khớp hệ thống 100% ở 19 tuần.
- Đồng bộ Moodle: 3 hàm đọc của plugin `local_ewars` + bộ ghép dùng chung với `npm run ghep` → cùng dữ liệu với đường 4 file; 1 lô / khóa; token hết cần quyền ghi. Migration `Phase18OneRuleSet`: 1 bộ 14 luật, xóa bảng điểm danh theo tiết + kết quả học phần.
- Gỡ: 8 luật cũ, 4 loại nhập + file mẫu, test bộ v2–v4, 2 script số liệu bài báo (`weight-sensitivity`, `explanation-audit`) — chạy lại ở tag `v1-do-an-3`.
- Lỗi tìm được và sửa: sự kiện Moodle nghẽn ~20 phút sau khi EWARS tắt; hồ sơ sinh viên 2,4 giây ở quy mô 5.000 SV (nay 75 ms); `chay-lai` không nhận thư mục cha.
- Kiểm tra: 510 test, typecheck, lint, format, migration:check, build, e2e 2/2 xanh; độ phủ rule-engine 92,1%, data-import 84,8%. Thử thật: điểm danh vắng trên Moodle, 1–2 phút sau cảnh báo tăng mức + chuông.
- Cần bàn với GVHD: ngưỡng báo rộng (tuần 15: 208/326 em có dấu hiệu, nhãn nguy cơ 31,3%). Chưa có: danh sách lớp thật, 4 file thật, phiên bản Moodle trường.
- Tự kiểm tra: `docs/demo-script.md` (GV001 → KTPM2411911; Admin → Kết nối Moodle; `npm run chay-lai`).

### Sửa ATT-01 / ATT-05 sau rà soát (2026-12-22, nhánh `phase-18`, trước khi gộp PR #31)

- Lỗi: buổi nghi lỗi (quên mở điểm danh) bị trừ khỏi tổng số buổi `T` → em vắng 3/15 (đúng 20%) thành 3/14 = 21,4% và bị ghi "đã vượt ngưỡng cấm thi". Tuần 15 có 7/14 em Rất cao của khóa Hệ điều hành bị như vậy.
- Sửa (người dùng duyệt): buổi nghi lỗi vẫn nằm trong `T`, không vào `H`, `V`. Kéo theo `ATT-05` phải dự báo trên số buổi còn lại, nếu không cuối kỳ vẫn báo "giữ nhịp này sẽ vượt" khi đã hết buổi.
- Kết quả HK2_2025: chỉ khóa Hệ điều hành đổi; tuần 15 Rất cao 56 → 49, Cao 58 → 65, tổng 208 em giữ nguyên; `ATT-05` tuần 10: 83 → 90, tuần 15: 20 → 27, tuần 19: 0.
- Sửa thêm: nhãn tiếng Việt cho cảnh báo chất lượng `ACTIVITY_SUSPECT` (trước đây hiện mã). Ca trình diễn Rất cao đổi sang `KTPM2411911` (4/15).
- Test chạy lại theo tuần mở rộng từ 1 lên đủ 5 lớp; gỡ bảng AUC (không có script), tỷ lệ nhãn ghi theo từng cách hiểu Đ3 (29,9–34,9%), chờ GVHD chốt.
- File: `08`, `tinh_ket_qua.py` + kết quả mong đợi, `evaluator/{facts,types,quality}.ts`, `rules/att-05.ts`, `rule-oracle.ts`. 512 test xanh. Máy trình diễn phải build lại image và chạy lại `demo:reset`.

## Tài liệu cho thành viên mới + kiểm tra cài từ đầu (2026-12-23, nhánh `phase-18`)

- Tài liệu: `docs/tai-lieu-du-an/` (10 file, viết cho người chưa biết dự án), `docs/huong-dan-cai-dat.md` (Windows, từng bước, có mục xử lý lỗi). `README.md` trỏ tới hai tài liệu này.
- Thử cài từ bản tải mới trên GitHub, DB riêng: `npm ci` → `env:init` → Docker → `demo:reset --evaluate=3` ra 81 / 73 / 66 cảnh báo mới; `ghep`, `chay-lai` tuần 6 khớp bảng mong đợi; chế độ `npm run dev` + `worker:dev` chạy được.
- Thêm `npm run env:init` (`scripts/create-env.mjs`): tạo `.env` với mật khẩu ngẫu nhiên, không ghi đè file đã có.
- Vá lỗ hổng: `npm audit` có 2 lỗi mức high (better-auth, es-toolkit) sẽ làm CI đỏ → `npm audit fix` (không `--force`); còn 7 moderate cần đổi phiên bản lớn, chưa xử lý.
- Sửa chữ cũ ở trang đăng nhập (4 nguồn / 12 luật → 3 nhóm / 14 luật); chụp lại `docs/screenshots/` theo số liệu sau bản sửa ATT-01.
- Kiểm tra: 512 test, typecheck, lint, format, build image xanh.
- Moodle trên bản tải mới: `moodle:up` → `moodle:setup` → `moodle:hoc-ky -- --dung` (5 khóa, 2 phút 28), app nhận kết nối. Bổ sung vào hướng dẫn: khởi động lại app sau `moodle:setup`; lần đầu phải dựng đủ 5 khóa.
- Chưa kiểm: máy Windows hoàn toàn mới (chưa cài Docker / WSL), macOS, Linux.
- PR #31 đã gộp vào `main` (2026-12-23), người khác tải về được.

## Lệnh ghép chặn file của lớp khác (2026-12-23, bổ sung Phase 15)

- Lỗi: đặt nhầm file của lớp khác vào `npm run ghep` thì lệnh vẫn báo "0 lỗi", vẫn ghi dữ liệu, chỉ nhắc ở mục "Cần xem".
- Sửa: so 5 cặp file (sinh viên, giờ buổi, id hoạt động, tên bài); dưới 50% trùng → LỖI, nêu file nghi nhầm ngay trên terminal, không ghi dữ liệu, mã thoát 1. Chắc chắn đúng file thì thêm `--bo-qua-doi-chieu`. Quy tắc ở `12`.
- Sửa kèm trong lệnh: tên loại nhập in ra khớp màn hình ("Dữ liệu lớp học phần"); báo cáo không còn ghi "đã ghi" khi thật ra chưa ghi; nhắc nếu thư mục ra còn CSV của lần ghép trước.
- File: `teacher-files/same-course.ts` (mới), `merge.ts`, `roster.ts`, `report.ts`, `scripts/merge-teacher-files.ts`.
- Kiểm tra: thử 200 cách nhầm 1 file giữa 5 lớp mô phỏng + bản diễn tập: bắt đủ 200, chỉ đúng file nhầm; 8 bộ file đúng không bị chặn. 14 test mới, tổng 526 test, typecheck, lint, format, build xanh.
- Chưa kiểm: file thật của trường. Hai lớp giống hệt nhau cả sinh viên lẫn tên bài thì chỉ còn giờ buổi / id hoạt động để nhận ra.
- Tự kiểm tra: `npm run ghep -- docs/du-lieu/HK2_2025/tep-giang-vien/010100089102 --diem-danh docs/du-lieu/HK2_2025/tep-giang-vien/010100089601/diem-danh.xlsx --ra du-lieu-that/thu-nham` → phải báo nhầm file điểm danh, thư mục ra chỉ có báo cáo.

## Phase 18b — Nâng cấp kết nối Moodle (2026-12-23, nhánh `phase-18b`)

- Quy trình: tự nhận lớp theo danh mục Moodle, mã 12 chữ số, ngày trong học kỳ; tự nhập khi lỗi ≤ 10% và ký hiệu đã rõ; 1 bảng ký hiệu chung; chọn nhiều lớp thao tác 1 lần; mỗi lớp 1 đợt nhập độc lập; nhiều lớp cùng nhập thì gom 1 lần đánh giá.
- Trang mới: luồng 5 bước, dữ liệu ↔ luật, "Vừa diễn ra" bấm xem từng sinh viên, thời gian phản ứng đo thật, Cần xử lý, bảng đối chiếu, trang chi tiết lớp.
- Sửa 3 lỗi: Moodle treo làm nghẽn hàng đợi; mất kết nối không có chuông; dòng lỗi cũ còn hiện khi Moodle đã chạy lại.
- Quyết định mới (`08`): mốc đánh giá tự động không vượt ngày kết thúc học kỳ.
- File chính: `data-import/services/moodle-{rule,review,changes,flow,activity,overview,connection,course-state,sync,auto}.service.ts`, `attendance-symbol.service.ts`, `components/moodle/*`, `app/admin/moodle/**`, migration `Phase18bMoodleFlow` (chỉ thêm), plugin `local_ewars` (thêm danh mục + số đếm).
- Kiểm tra: 545 test, typecheck, lint, format, build, build image xanh. Thử tay trên bản sao dữ liệu với Moodle thật trong Docker: bật quy tắc → 5 lớp, 31.850 dòng, 0 lỗi, 220 → 245 cảnh báo đang mở; điểm danh vắng 1 em → 33–34 giây sau đánh giá xong, dòng mới tự hiện; tắt / bật Moodle → đủ 2 chuông; tải trang 378 lượt lúc có sự kiện, không lỗi.
- Chưa kiểm: Playwright e2e (không chạy lại), Moodle của trường, khoa có hàng trăm lớp thật (mới thử 5 lớp). `docs/bao-cao/kich-ban-thuyet-trinh.md` và 2 báo cáo Word vẫn tả trang cũ.
- Tự kiểm tra: `docs/demo-script.md` bước 9–10.

## Phase 18c — Moodle đúng phiên bản của trường (2026-12-25, nhánh `phase-18b`)

- Trường dùng Moodle 4.1.22+ (Build: 20251212), mặc định tiếng Việt (ảnh giảng viên gửi, khớp trang chủ elearning.ctuet.edu.vn). Moodle của nhóm chuyển từ 5.3 về đúng bản này: PHP 8.1, PostgreSQL 16, plugin Điểm danh nhánh 4.1, gói tiếng Việt. Dữ liệu 5.3 cũ giữ ở volume riêng.
- Plugin `local_ewars` chạy từ Moodle 4.1 trở lên (`compat.php`). Script CLI chuyển ra ngoài thư mục web.
- Lỗi tìm thấy nhờ thử bản thật: lệnh ghép không đọc được file xuất tiếng Việt (nhãn cột "Mã số ID", "Tên đầy đủ"; sổ điểm `Bài tập:Tên`; nhật ký có `&#039;`; giờ buổi `7 thg 1 2026`). Đã sửa, thêm 3 test.
- Dựng lại 5 lớp HK2_2025 trên 4.1: 70 bảng trùng khớp từng dòng với bộ dựng trên 5.3, kết quả mong đợi không đổi. File giảng viên trong repo nay là bản tiếng Việt.
- File chính: `integrations/moodle/**`, `docker-compose.yml`, `teacher-files/{logs,gradebook,time,roster}.ts`.
- Kiểm tra: 548 test (test tích hợp chạy trên bản sao DB), typecheck, lint, format, build xanh. Chạy thật trên bản sao DB: 5 lớp tự nhận, 31.850 dòng, 0 lỗi, 220 → 245 cảnh báo (bằng lần thử với 5.3); điểm danh vắng 1 em → 84 giây sau đánh giá xong.
- Chưa kiểm: file thật của trường; bản plugin Điểm danh trường đang cài; theme Fordson.
- Tự kiểm tra: `docs/huong-dan-moodle.md` mục 1; `npm run ghep -- docs/du-lieu/HK2_2025/tep-giang-vien/010100089102 --ra du-lieu-that/thu`.

## Thử Moodle 4.1 như giảng viên (2026-12-25, nhánh `phase-18b`)

- Dọn: xóa 2 volume Moodle 5.3, 3 image cũ, DB `ewars_perf` / `ewars_sens` / `ewars_fig` (người dùng chọn); giữ `du-lieu-that/thu-chay-lai` và mọi bản sao lưu. `npm run backup` nhận `BACKUP_KEEP` để không tự xóa bản cũ.
- Dựng lại HK2_2025: 81 / 73 / 66 cảnh báo mới, 220 đang mở. Bật nhận lớp tự động: Moodle 4.1.22+, 5 lớp, 0 lỗi, 245 đang mở; đã đưa về 220.
- Tài khoản Moodle giả dùng đúng `MOODLE_DEMO_PASSWORD` như tài liệu; đặt lại bằng `npm run moodle:hoc-ky -- --mat-khau`.
- Thử trọn quy trình giảng viên trên giao diện tiếng Việt (khóa thử riêng, 5 sinh viên giả, đã xóa): giảng viên đủ quyền mọi bước; 4 file ghép ra khớp thao tác. Lệch duy nhất: gia hạn riêng không có hạn mới trong file nên bị ghi là trễ (giới hạn của Moodle, báo cáo ghép có nêu tên em).
- Sửa 3 lỗi lệnh ghép: em đứng đầu chưa có điểm danh thì không đọc được file; bài tạo theo mặc định của Moodle mất lúc thêm bài; tải file giữa kỳ bị báo thừa "khác số buổi" (nay buổi đã học mà thiếu mới báo, nêu rõ buổi). Quy tắc ở `12`.
- File chính: `teacher-files/{attendance,structure,student-rows,merge}.ts`, `integrations/moodle/cli/ewars_hoc_ky.php`, `scripts/{moodle-semester,db-backup}.ts`.
- Kiểm tra: 558 test (10 test mới; test tích hợp chạy trên bản sao DB), typecheck, lint, format, build xanh. Ghép lại 5 bộ file HK2_2025: dữ liệu không đổi.
- Chưa kiểm: khóa EL thật, lớp 60–80 em, khóa có 2 nhóm thực hành hoặc video lớn, plugin Điểm danh bản của trường.
- Đã sửa sau đó: nút "Mở Moodle" ở Admin → Kết nối Moodle trỏ `http://moodle` (tên trong Docker) nên trình duyệt không mở được → thêm biến `MOODLE_PUBLIC_URL` (Docker mặc định `http://localhost:8080`).
- Tự kiểm tra: `npm run ghep -- du-lieu-that/thu-moodle-41 --hoc-ky HK1_2026 --ra du-lieu-that/thu-moodle-41/ket-qua-ghep`; ảnh từng bước ở `docs/nckh-sv/anh-huong-dan/`.
