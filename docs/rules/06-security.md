# 06 — Bảo mật

Xem `00-project-context.md` cho glossary và bảng phạm vi role.

## Xác thực (Better Auth)

- MUST: dùng cơ chế hash mặc định của Better Auth — MUST NOT tự viết hàm hash mật khẩu riêng.
- MUST: session hết hạn sau thời gian không hoạt động hợp lý (khuyến nghị 8 giờ phiên thường, tối đa 30 ngày cho "remember me").
- MUST: đăng nhập thất bại nhiều lần liên tiếp bị rate-limit và ghi Audit Log. Cài đặt: rate-limit của Better Auth lưu bảng `auth.rateLimit` (`/sign-in/email` 5 lần/phút); mỗi lần sai ghi `LOGIN_FAILED`; Google bị từ chối ghi `SIGN_IN_REJECTED`; form đăng ký CVHT 5 lần/giờ/IP (Redis).
- MUST: Google OAuth của sinh viên kiểm tra ở SERVER: email đã xác minh (`email_verified`) VÀ kết thúc `@student.ctuet.edu.vn` VÀ khớp 1 `User` `role = STUDENT` đã được Admin nhập. Thiếu 1 trong 3 → từ chối, không tạo phiên. Tham số `hd` của Google chỉ là gợi ý giao diện, MUST NOT dùng làm kiểm tra.
- MUST: form đăng ký CVHT luôn tạo `role = ADVISOR`, `accountStatus = PENDING_APPROVAL` — MUST NOT nhận `role` từ client; MUST NOT có đường tự đăng ký `ADMIN`. Email MUST đúng `STAFF_EMAIL_DOMAIN` và đã xác minh. Rate-limit form đăng ký. Tạm thời (người dùng yêu cầu, vì chưa có email trường để thử; đặt lại `@ctuet.edu.vn` trong Phase 7 trước demo — chốt 2026-10-15): `STAFF_EMAIL_DOMAIN=*` nhận mọi email trừ email sinh viên — MUST đặt lại `@ctuet.edu.vn` khi triển khai thật. Email sinh viên KHÔNG BAO GIỜ được dùng cho tài khoản cán bộ, kể cả khi là `*`.
- MUST: `DEMO_MODE=true` mới bật: nút đăng nhập nhanh tài khoản mẫu (Phase 9a, chốt 2026-10-22: ADMIN + theo 5 lớp khóa 2024 Khoa CNTT, mỗi lớp 1 Cố vấn học tập GV001–GV005 và 1 sinh viên `<lớp>903` — sinh viên chỉ khi đã có hồ sơ; danh sách ở `src/lib/demo-accounts.ts`), điền sẵn tài khoản demo ở `/login`, chọn mốc `asOf` trong quá khứ khi chạy đánh giá. Kiểm tra ở server (trả 403 khi tắt), không chỉ ẩn nút — cài thành endpoint Better Auth `POST /api/auth/demo/quick-login` (plugin trong `src/lib/auth.ts`), tạo phiên bằng Better Auth, ghi Audit Log `DEMO_QUICK_LOGIN`. Mật khẩu tài khoản seed đọc từ `ADMIN_SEED_PASSWORD` — MUST NOT ghi cứng trong code hay tài liệu.
- MUST: mọi truy vấn dữ liệu kiểm tra `accountStatus = ACTIVE`; tài khoản `PENDING_APPROVAL`/`REJECTED`/`SUSPENDED` chỉ thấy trang thông báo trạng thái.

## Phân quyền theo phạm vi (Scope-based Authorization) — không thương lượng

- MUST: kiểm tra quyền ở tầng Server Action/Route Handler cho MỌI thao tác đọc/ghi dữ liệu sinh viên — MUST NOT chỉ dựa vào việc ẩn UI. Gọi hàm dùng chung:
  ```ts
  await assertScope(session.user, { studentId, resourceType: 'Alert' })
  ```
- MUST: áp dụng đúng ma trận phạm vi trong `00-project-context.md` (`STUDENT` chỉ xem chính mình; `ADVISOR` chỉ sinh viên thuộc lớp sinh hoạt có `advisorId` là mình — suy ra qua `Student.classId → AdministrativeClass.advisorId`, MUST NOT đọc từ cột lưu lặp ở `Student`; `ADMIN` toàn quyền vận hành, đọc được mọi cảnh báo nhưng KHÔNG xử lý `Alert` và KHÔNG có quyền ghi `officialAcademicStatus`).
- MUST: dùng UUID cho mọi tài nguyên nhạy cảm (`Alert`, `Intervention`) — MUST NOT dùng ID tuần tự dễ đoán (chống IDOR).

## Checklist STRIDE khi code từng module

| Đe dọa | Việc phải làm |
|---|---|
| Spoofing | Dùng session token ký bởi Better Auth — MUST NOT tự chế cookie/token thủ công |
| Tampering | Mọi thay đổi `RuleVersion` qua Server Action có validate + Audit Log — MUST NOT cho sửa DB trực tiếp qua công cụ ngoài ở production |
| Repudiation | Mọi thay đổi trạng thái `Alert` ghi Audit Log đầy đủ actor + timestamp — không cho xóa bản ghi này |
| Information Disclosure | MUST có test tự động xác nhận CVHT A không truy vấn được dữ liệu sinh viên thuộc CVHT B |
| Denial of Service | Rate-limit import file; giới hạn kích thước file upload (khuyến nghị tối đa 20MB) |
| Elevation of Privilege | MUST NOT có endpoint nào tự nâng `role` của chính người gọi — đổi vai trò chỉ qua module `admin`, có Audit Log |

## Audit Logging — append-only, bắt buộc

- MUST NOT: expose bất kỳ Server Action nào `UPDATE`/`DELETE` bảng `AuditLog`. Nếu cần "xóa" theo yêu cầu pháp lý, dùng ẩn danh hóa (xem `04-legal-compliance.md`).
- MUST: ghi Audit Log cho: cấu hình luật, mỗi lần tạo `EvaluationRun` thủ công (ai, phạm vi), duyệt/từ chối/khóa tài khoản, gán hoặc đổi CVHT của lớp sinh hoạt, tạo học kỳ/đổi học kỳ hiện tại/chốt học kỳ, đổi trạng thái `Alert`, truy cập hồ sơ chi tiết 1 sinh viên bởi người không phải CVHT phụ trách trực tiếp, mọi thao tác `ImportBatch` (tạo/hủy/nhập lại), đăng nhập thất bại, thay đổi vai trò tài khoản, xuất danh sách cảnh báo ra file (`ALERT_EXPORT`, ghi định dạng, số dòng, bộ lọc — Phase 8e), đồng bộ Moodle (`MOODLE_LINK_UPDATED`, `MOODLE_SYNC_REQUESTED`, `MOODLE_SYNC_CONFIRMED`, `MOODLE_SYNC_DISCARDED` — Phase 10b; `MOODLE_SYNC_AUTO` khi lần đồng bộ Tự động tạo lô, đổi chế độ ghi `MOODLE_LINK_UPDATED` — Phase 10c; `MOODLE_RULE_UPDATED` khi sửa quy tắc tự nhận lớp, `MOODLE_COURSES_AUTO_LINKED` khi hệ thống tự nhận lớp mới — Phase 18b), Cố vấn học tập gửi email cho sinh viên (`ALERT_STUDENT_EMAILED` — Phase 12, ghi mã cảnh báo, người nhận, không ghi nội dung lời nhắn).
- MUST: dùng đúng 1 hàm `writeAuditLog()` trong `lib/audit.ts`, gọi từ mọi nơi liên quan — MUST NOT copy-paste logic ghi log ở nhiều chỗ.

## Bảo vệ dữ liệu khi lưu trữ và truyền tải

- MUST: TLS cho mọi kết nối: trình duyệt–app, app–PostgreSQL, app–SMTP, worker–Redis (nếu Redis không nằm trong mạng Docker nội bộ tin cậy). Người dùng chốt 2026-10-15: đây là yêu cầu TRIỂN KHAI — README hướng dẫn bật (reverse proxy HTTPS, `sslmode=require`); môi trường dev/demo localhost không bật TLS và ghi rõ trong báo cáo.
- MUST NOT: commit biến môi trường bí mật (`DATABASE_URL`, `SMTP_PASSWORD`, `AUTH_SECRET`) vào Git — dùng `.env.local` (gitignore) cho dev, secret manager cho production.

## Bảo mật tầng ứng dụng web

- MUST: tận dụng bảo vệ CSRF mặc định của Server Actions (same-origin check) — MUST NOT tắt.
- MUST NOT: dùng `dangerouslySetInnerHTML` cho bất kỳ dữ liệu nào có nguồn gốc từ người dùng nhập (`Intervention.content`, `RuleTrigger.reason` nếu cho nhập tự do).
- MUST: dùng repository/`QueryBuilder` của TypeORM với tham số (`:name` + `setParameters`) cho mọi truy vấn. Nếu buộc dùng `dataSource.query()`, MUST truyền tham số dạng mảng (`$1`, `$2`) — MUST NOT nối chuỗi SQL thủ công.
- MUST: kiểm tra đuôi file + nội dung thật của file (magic bytes / văn bản hợp lệ) + giới hạn kích thước (≤ 20MB) trước khi xử lý file upload — MUST NOT tin tưởng đuôi file người dùng đặt, cũng KHÔNG dựa vào MIME trình duyệt gửi (xem `12`).
- MUST: chống chèn công thức (CSV/formula injection, OWASP) ở MỌI file xuất cho người dùng mở bằng Excel (file dòng lỗi, báo cáo): ô bắt đầu bằng `=`, `+`, `-`, `@`, tab hoặc CR → thêm tiền tố `'`.

## Thông báo và email sinh viên

- MUST: địa chỉ email của `STUDENT` kết thúc bằng `@student.ctuet.edu.vn` — validate bằng Zod ở mọi điểm vào (import CSV, tạo tài khoản) và ràng buộc ở DB (xem `09-data-schema-identity.md`).
- Chuông "đánh giá đã cập nhật" (Phase 10c, `UpdateNotification` — `11`): Admin + Cố vấn học tập lớp liên quan, chỉ số đếm + tên học phần (không tên sinh viên); mỗi người chỉ đọc / đánh dấu đã đọc thông báo của chính mình.
- Người nhận thông báo cảnh báo TỰ ĐỘNG: CHỈ Cố vấn học tập phụ trách (`Alert.assignedAdvisorId`; NULL → không gửi). Sinh viên KHÔNG nhận email tự động — xem trên trang của mình, và chỉ thấy cảnh báo SAU KHI Cố vấn học tập xác nhận (`ACKNOWLEDGED`/`IN_PROGRESS`/`RESOLVED`; không bao giờ thấy `OPEN`/`REOPENED`/`DISMISSED`/`INVALIDATED`) — người dùng chốt 2026-10-13.
- Email cho sinh viên (Phase 12, giảng viên yêu cầu, người dùng chốt 2026-12-15): CHỈ khi Cố vấn học tập phụ trách CHỦ ĐỘNG bấm gửi, chỉ với cảnh báo sinh viên đã thấy được VÀ còn mở (`ACKNOWLEDGED`/`IN_PROGRESS` — cảnh báo đã đóng không ghi thêm can thiệp). Ô "Gửi email cho sinh viên khi xác nhận" cạnh nút xác nhận MẶC ĐỊNH BẬT (xác nhận + gửi cùng 1 transaction); cảnh báo đã xác nhận có mục "Email cho sinh viên" riêng trong chi tiết cảnh báo (bấm mới gửi). Gửi thư = 1 can thiệp → cảnh báo `ACKNOWLEDGED` tự sang `IN_PROGRESS`. Gửi hàng loạt: danh sách cảnh báo chọn nhiều → "Xác nhận và gửi email" → tóm tắt số thư → gửi, ≤ 50 thư / lần, mỗi sinh viên 1 thư riêng theo dấu hiệu của chính em đó, bỏ qua cảnh báo đã gửi email (đếm riêng). "Đã gửi" = có thư không lỗi kể từ lần mở lại gần nhất (cảnh báo mở lại → gửi được như mới). Gửi lại 1 cảnh báo đã gửi: được, nhưng hiện "Đã gửi lúc …" và hỏi lại. `assertScope` như mọi thao tác ghi; Admin KHÔNG gửi được. Người nhận = email `@student.ctuet.edu.vn` của chính sinh viên, qua SMTP nội bộ (`04`). Nội dung: lời nhắn TỰ ĐIỀN từ mẫu theo từng luật đang có dấu hiệu (CVHT sửa được, không bắt buộc; ≤ 2.000 ký tự, văn bản thuần; gửi hàng loạt dùng nguyên lời tự điền) + dấu hiệu viết dễ hiểu (KHÔNG gồm 4 luật thử nghiệm — `ATT-03`, `LMS-07`, `LMS-08`, `ENG-03`, người dùng duyệt 2026-12-21, `08`) + đường dẫn đăng nhập + câu "mang tính tham khảo, không phải quyết định học vụ chính thức" + tên Cố vấn học tập. KHÔNG nhận thư trả lời: gửi từ `SMTP_FROM`, ghi "Thư gửi tự động, vui lòng không trả lời", không đặt Reply-To. MUST NOT có Điểm ưu tiên (`RiskScore`), mức cảnh báo, `inputSnapshot`, nội dung can thiệp khác, thông tin sinh viên khác. Mỗi lần gửi tự ghi 1 `Intervention` loại `EMAIL` + Audit Log `ALERT_STUDENT_EMAILED`. KHÔNG gửi email nhắc hạn nộp / điểm danh thẳng cho sinh viên (Moodle đã nhắc — tránh trùng).
- MUST: gửi thông báo khi `Alert` được tạo mới, chuyển `REOPENED`, hoặc `severity` tăng — chạy lại đánh giá mà cảnh báo không đổi mức thì KHÔNG gửi. `LOW`: chỉ `IN_APP`, không gửi email; `MEDIUM`/`HIGH`/`CRITICAL`: `IN_APP` + `EMAIL` gửi ngay. Không có chống gửi trùng / giới hạn tần suất (người dùng quyết định bỏ). Kênh chỉ gồm `EMAIL` và `IN_APP`.
- MUST NOT: đưa `inputSnapshot` thô hoặc nội dung `Intervention` mức `SENSITIVE` vào nội dung email.
- Học kỳ chạy lại (`Term.isReplay`, Phase 16 — người dùng chốt 2026-12-20): thư chỉ được ra MailHog cục bộ, chặn 2 lớp (lệnh chạy lại + worker trước khi gửi) — chi tiết `11` mục Alert / Notification. Tài khoản hệ thống `SYSTEM_REPLAY` (cùng kiểu `SYSTEM_MOODLE`, không đăng nhập được) là người thực hiện lô nạp, lần đánh giá, xác nhận ký hiệu điểm danh, "làm lại từ đầu" (Audit Log `REPLAY_WEEK_RUN`, `REPLAY_RESET`).

## Dependency & Container

- MUST: chạy `npm audit --omit=dev --audit-level=high` trong CI, chặn merge nếu dependency production có lỗ hổng mức `high`/`critical`. Lỗ hổng chỉ nằm trong devDependencies (công cụ lint/test, không vào image production) mà chưa có bản vá: ghi vào `PROGRESS.md`, kiểm tra lại mỗi phase.
- MUST: build Docker image multi-stage, MUST NOT chạy container với user `root`, image production không chứa devDependencies. Ngoại lệ ghi nhận (Phase 10a): image **Moodle demo** (`integrations/moodle/docker`, profile `moodle`) dựng trên ảnh chính thức `moodlehq/moodle-php-apache` — tiến trình chính Apache chạy root rồi hạ quyền `www-data`; KHÔNG phải image của EWARS, chỉ chạy ở máy để giả lập Moodle trường. Mã nguồn tải về được ghim theo commit của kho chính thức (Moodle, plugin điểm danh) / kiểm SHA-256 (gói tiếng Việt). Moodle 4.1 (bản của trường) đã hết hạn vá bảo mật tháng 12/2025 → cổng MUST chỉ mở `127.0.0.1`; script CLI để ngoài thư mục web.
- MUST (Phase 10): token web service Moodle chỉ nằm trong biến môi trường `MOODLE_WS_TOKEN` (không lưu DB, không ghi log, không đặt trên URL — gửi trong thân POST); external service phía Moodle chỉ chứa hàm loại `read` (script `ewars_setup.php` từ chối hàm khác). Từ Phase 18 token gọi đúng 4 hàm: `core_webservice_get_site_info` + 3 hàm đọc của plugin (`local_ewars_get_courses`, `local_ewars_get_course_snapshot`, `local_ewars_get_course_logs`); vai trò `ewarssync` KHÔNG còn cần quyền ghi / chấm điểm như Phase 10. Hàm nhật ký MUST NOT trả địa chỉ IP, nội dung bài làm. Lỗi Moodle hiện cho Admin KHÔNG chứa token.
- MUST (Phase 10c): endpoint sự kiện `POST /api/integrations/moodle/events` chỉ bật khi có `MOODLE_WEBHOOK_SECRET` (≥ 32 ký tự, chỉ trong biến môi trường + cấu hình plugin); kiểm `X-EWARS-Signature: sha256=HMAC-SHA256(khóa, "<timestamp>.<thân>")` bằng so sánh hằng thời gian, `X-EWARS-Timestamp` lệch > 5 phút → từ chối (chống gửi lại), thân ≤ 16KB, Zod, giới hạn 600 lần/phút/IP, `eventId` (UUID plugin sinh) chống nhận trùng (`moodle_event_inbox`, dọn sau 30 ngày). Sự kiện chỉ chứa tên + mã số (không điểm, không họ tên) và chỉ là "chuông báo" — EWARS luôn gọi lại web service chỉ đọc, KHÔNG tin nội dung sự kiện. Plugin chỉ gửi cho khóa có Course ID number 12 chữ số, qua adhoc task (Moodle tự thử lại); sự kiện cũ hơn 30 phút thì bỏ (Phase 18 — sự kiện hỏng dồn lại lúc EWARS tắt làm nghẽn hàng đợi Moodle, sự kiện mới phải chờ ~20 phút; phần bỏ đã có lịch dò và lịch đêm bù).
- Tài khoản hệ thống `SYSTEM_MOODLE` (Phase 10c, người dùng chốt): người thực hiện của chế độ Tự động; `SUSPENDED`, không có tài khoản Better Auth, email đuôi `.invalid` → không đăng nhập được, không nhận thông báo.
- Moodle demo: `moodle:setup` bỏ chặn cURL tới dải mạng riêng + mở cổng EWARS (CHỈ bản demo trong Docker); chạy thật dùng HTTPS tên miền công khai.
