# 09 — Data Schema Reference: Identity & Enrollment

Xem `00-project-context.md` cho glossary/enum dùng chung. File này là đặc tả field-level để dịch trực tiếp sang entity TypeORM (`src/db/entities`) — MUST khớp chính xác tên field, kiểu dữ liệu, nullable, khóa. Phạm vi: 7 bảng nền tảng (danh mục + đăng ký học phần + lịch học).

> **Bản 2 — đang chạy:** các mục từ "User" tới "Quan hệ" mô tả code hiện tại. **Bản 3 — thiết kế, CHƯA cài:** mục cuối "Thiết kế bản 3" (Phase 14, 16) chỉ THÊM cột / quy tắc, không xóa cột đang có. Xem `00` mục "Hệ thống là gì".

## Quy ước kiểu → TypeORM (áp dụng cho cả `09`–`12`)

| Kiểu trong spec | TypeORM / PostgreSQL |
|---|---|
| `String(N)` | `type: 'varchar', length: N` |
| `String (uuid)` | `type: 'uuid'` (PK: `@PrimaryGeneratedColumn('uuid')`) |
| `String (text)` | `type: 'text'` |
| `Int` / `Float` / `Boolean` | `int` / `double precision` / `boolean` |
| `DateTime` / `DateTime (date)` | `timestamptz` / `date` |
| `Json` | `jsonb` (validate bằng Zod trước khi ghi) |
| `X (enum)` | `type: 'enum', enum: X` (enum khai báo ở `src/db/enums.ts`) |
| Cột "Null?" = NULL | `nullable: true` |
| "RÀNG BUỘC: UNIQUE (...)" | `@Index([...], { unique: true })` |

## User

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| userId | String(20) | NOT NULL | PK | `STUDENT`: = mã sinh viên. `ADVISOR`/`ADMIN`: mã cán bộ (nhập khi đăng ký, duy nhất; Admin sửa được trước khi duyệt). Admin đầu tiên do seed tạo có mã `ADMIN` |
| fullName | String(100) | NOT NULL | | |
| role | UserRole (enum) | NOT NULL | | `STUDENT`/`ADVISOR`/`ADMIN` |
| email | String(100) | NOT NULL | UNIQUE | Luôn lưu chữ thường (CHECK ở DB). `STUDENT`: MUST kết thúc `@student.ctuet.edu.vn` (CHECK ở DB). `ADVISOR`: MUST kết thúc bằng đuôi email cán bộ đọc từ biến môi trường `STAFF_EMAIL_DOMAIN` (giá trị `*` = mọi email trừ email sinh viên, chỉ dùng khi thử nghiệm — xem `06`). Validate bằng Zod ở server, không chỉ ở UI |
| accountStatus | UserAccountStatus (enum) | NOT NULL | | `PENDING_APPROVAL`/`ACTIVE`/`REJECTED`/`SUSPENDED`. Chỉ `ACTIVE` mới truy cập được dữ liệu |
| authUserId | String(64) | NULL | UNIQUE | Id tài khoản Better Auth (schema `auth`). Gán ở lần đăng nhập đầu tiên bằng cách khớp `email` |

RÀNG BUỘC liên kết Student–User: với mọi `Student`, `User` tương ứng có `role = STUDENT` và `User.userId = Student.studentId` (khóa nghiệp vụ). `User` của sinh viên được tạo khi Admin nhập danh sách sinh viên (`authUserId = NULL`), KHÔNG tạo khi đăng nhập. Đăng nhập Google mà email không khớp `User` nào có `role = STUDENT` → MUST từ chối, báo "Chưa có hồ sơ, liên hệ phòng Đào tạo". MUST NOT tự tạo `Student`/`User` mặc định.

## Department (Khoa)

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| departmentId | String(10) | NOT NULL | PK | VD: `K.CNTT` |
| departmentName | String(150) | NOT NULL | | |

Danh sách khoa nạp bằng seed (danh mục chính thức do người dùng cung cấp): `K.CNTT` Khoa Công nghệ thông tin · `K.DDT` Khoa Điện - Điện tử · `K.KTCK` Khoa Kỹ thuật Cơ khí · `K.KTXD` Khoa Kỹ thuật Xây dựng · `K.CNSH` Khoa Công nghệ sinh học - Công nghệ hóa học - Công nghệ thực phẩm · `K.KTQL` Khoa Kinh tế - Quản lý công nghiệp · `K.KHXH` Khoa Khoa học Xã hội. Admin chỉ xem, không có màn hình sửa.

## Major (Ngành) — Phase 9a, chốt 2026-10-22

Lớp nhiều khóa cùng ngành (VD `HTTT2411`, `HTTT2511`) phải gom được để lọc / thống kê theo ngành qua mọi khóa — tên lớp không đủ.

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| majorId | String(10) | NOT NULL | PK | Mã ngắn, VD `KTPM` (KHÔNG dùng mã ngành của Bộ GD) |
| majorName | String(150) | NOT NULL | | |
| departmentId | String(10) | NOT NULL | FK → Department | |

Seed (người dùng cung cấp 2026-10-22, Khoa `K.CNTT`): `CNTT` Công nghệ thông tin · `KTPM` Kỹ thuật phần mềm · `HTTT` Hệ thống thông tin · `KHMT` Khoa học máy tính · `KHDL` Khoa học dữ liệu. Ngành của khoa khác: chưa có danh mục — hỏi người dùng, không tự đặt. Admin chỉ xem (như Khoa).

## AdministrativeClass (Lớp sinh hoạt) — đơn vị gán CVHT

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| classId | String(20) | NOT NULL | PK | VD: `KTPM2311` (mã ngành + 2 số khóa + số thứ tự lớp; MSSV = mã lớp + 3 số, VD `KTPM2311019`) |
| className | String(100) | NOT NULL | | |
| departmentId | String(10) | NOT NULL | FK → Department | |
| majorId | String(10) | NULL | FK → Major | Ngành (Phase 9a). MUST thuộc cùng khoa với lớp. NULL = khoa chưa có danh mục ngành |
| cohortYear | String(10) | NOT NULL | | Khóa tuyển sinh — năm 4 chữ số (VD `2024`). Xác định "học kỳ đầu khóa" = `HK1_{cohortYear}` cho ngưỡng 0,8 của `ACA-03` (`08`, chốt 2026-10-18) |
| advisorId | String(20) | NULL | FK → User.userId | CVHT chủ nhiệm. `User` phải có `role = ADVISOR` và `accountStatus = ACTIVE`. NULL = chưa gán |

Quản lý tài khoản cán bộ (Admin): trạng thái chỉ chuyển `PENDING_APPROVAL→ACTIVE` (duyệt), `PENDING_APPROVAL→REJECTED` (từ chối), `ACTIVE→SUSPENDED` (khóa), `SUSPENDED→ACTIVE` (mở khóa); vai trò chỉ đổi `ADVISOR↔ADMIN` khi `ACTIVE`; mã cán bộ sửa được khi `PENDING_APPROVAL`. MUST NOT tự thay đổi tài khoản của chính mình. CVHT đang phụ trách lớp MUST NOT bị khóa hay đổi vai trò — chuyển lớp cho người khác trước (giữ đúng ràng buộc `advisorId` là ADVISOR ACTIVE). Mọi thao tác ghi Audit Log.

RÀNG BUỘC: CVHT quản lý sinh viên QUA lớp sinh hoạt — phạm vi của `ADVISOR` là mọi `Student` có `classId` thuộc lớp có `advisorId` là mình. Đổi `advisorId` của 1 lớp MUST chạy trong 1 transaction: cập nhật lớp + chuyển `Alert.assignedAdvisorId` của mọi `Alert` đang mở (`OPEN`/`ACKNOWLEDGED`/`IN_PROGRESS`/`REOPENED`) của sinh viên lớp đó sang CVHT mới + ghi Audit Log.

## Student

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| studentId | String(20) | NOT NULL | PK | Mã số sinh viên |
| fullName | String(100) | NOT NULL | | |
| classId | String(20) | NOT NULL | FK → AdministrativeClass | Lớp sinh hoạt. Khoa, khóa, CVHT suy ra từ lớp — MUST NOT lưu lặp lại ở `Student`. Đổi lớp (qua nhập danh sách sinh viên) → từ Phase 5 MUST chuyển `Alert` đang mở của sinh viên đó sang CVHT của lớp mới trong cùng transaction |
| officialAcademicStatus | OfficialAcademicStatus (enum) | NOT NULL | | `ACTIVE`/`RESERVED`/`SUSPENDED`/`GRADUATED`/`DISMISSED`. MUST chỉ ghi bởi tiến trình nhập dữ liệu từ SIS (MVP: file CSV/seed), không do rule-engine/alerts/admin ghi — xem ràng buộc phạm vi ở `00-project-context.md` |

## Term

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| termId | String(10) | NOT NULL | PK | VD: `HK1_2026` = Học kỳ 1 năm học 2026–2027; `HK2_2025` = Học kỳ 2 năm học 2025–2026 |
| termName | String(50) | NOT NULL | | |
| academicYear | String(10) | NOT NULL | | |
| startDate | DateTime | NOT NULL | | |
| endDate | DateTime | NOT NULL | | Cùng `startDate` xác định cửa sổ quan sát cho RiskScore |
| isCurrent | Boolean | NOT NULL, default `false` | | Học kỳ đang hoạt động. MUST có partial unique index `WHERE is_current = true` (tối đa 1 học kỳ hiện tại). Đổi học kỳ hiện tại trong 1 transaction (bỏ cờ cũ → bật cờ mới); học kỳ đã chốt không đặt làm hiện tại được |
| closedAt | DateTime | NULL | | Thời điểm Admin chốt học kỳ sau khi nhập kết quả cuối kỳ. Học kỳ đã chốt MUST NOT nhận thêm dữ liệu điểm danh/LMS. Không mở lại được |

1 năm học = 3 học kỳ CHÍNH (HK1, HK2, HK3), không có học kỳ hè (người dùng chốt 2026-10-18) — mọi học kỳ xét đủ luật. Chốt học kỳ đi qua lần chạy đánh giá cuối `TERM_CLOSING` (`08`): `closedAt` được đặt khi lần chạy đó xong. Tạo học kỳ: Admin chọn số học kỳ (1–3) + năm bắt đầu năm học → hệ thống sinh `termId` = `HK{n}_{năm}`, `termName` = "Học kỳ n, năm–năm+1", `academicYear` = "năm-năm+1". `startDate`/`endDate` nhập theo ngày, lưu 00:00 và 23:59:59 giờ Việt Nam (UTC+7).

## Course (Học phần)

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| courseId | String(20) | NOT NULL | PK | Mã học phần (`ma_hoc_phan`, VD `0101002408`; trống thì suy từ mã lớp học phần — `12`). KHÔNG dùng mã lớp học phần (đổi mỗi học kỳ → không nhận ra học lại) |
| courseName | String(150) | NOT NULL | | |
| credits | Int | NULL | | Số tín chỉ. Điền khi nhập kết quả học phần; NULL thì học phần không được tính vào `ACA-02`/`ACA-03` |
| theoryPeriods | Int | NULL | | Số tiết lý thuyết — chỉ hiển thị, không dùng trong luật |
| practicePeriods | Int | NULL | | Số tiết thực hành — chỉ hiển thị, không dùng trong luật |

Tạo tự động (upsert theo `courseId`) khi một file nguồn nhắc tới mã học phần chưa có. File kết quả học phần có số tín chỉ thì cập nhật `credits`.

## Enrollment — sinh viên × học phần × học kỳ, bảng trung tâm

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| enrollmentId | String (uuid) | NOT NULL | PK | |
| studentId | String(20) | NOT NULL | FK → Student | |
| courseId | String(20) | NOT NULL | FK → Course | |
| termId | String(10) | NOT NULL | FK → Term | |
| enrollmentStatus | EnrollmentStatus (enum) | NOT NULL | | `REGISTERED` / `WITHDRAWN` (Admin đánh dấu tay ở hồ sơ sinh viên, bỏ đánh dấu được — cả 2 chiều ghi Audit Log `ENROLLMENT_WITHDRAWN`/`ENROLLMENT_WITHDRAWAL_UNDONE`; người dùng chốt 2026-10-13) / `COMPLETED` (khi có kết quả học phần) |
| attemptNumber | Int | NOT NULL | | = 1 + số học kỳ TRƯỚC (theo `Term.startDate`) có `attemptOutcome = FAILED` cho cùng `(studentId, courseId)`. Tính khi tạo; tính lại khi kết quả `FINAL` của học kỳ trước thay đổi (xem `10`) |
| attemptOutcome | AttemptOutcome (enum) | NOT NULL, default `PENDING` | | `PENDING`/`PASSED`/`FAILED` — cập nhật từ `CourseResult` |
| sectionCode | String(30) | NULL | | Lớp học phần hiện tại (`ma_lop_hoc_phan` của dòng nguồn gần nhất) — bài LMS chỉ xét sinh viên cùng lớp học phần (`08`) |
| firstSeenBatchId | String (uuid) | NOT NULL | FK → ImportBatch | Batch đầu tiên làm phát sinh bản ghi |
| createdAt | DateTime | NOT NULL | | |

RÀNG BUỘC:
- UNIQUE `(studentId, courseId, termId)`.
- KHÔNG có file "đăng ký học phần" riêng: `Enrollment` được TẠO TỰ ĐỘNG khi 1 dòng điểm danh, LMS hoặc kết quả đầu tiên của `(mssv, ma_hoc_phan)` được nạp vào học kỳ đã chọn. `mssv` chưa có trong `Student` → dòng lỗi `STUDENT_NOT_FOUND`, MUST NOT tự tạo sinh viên.
- Mọi bảng dữ liệu nguồn (`10-data-schema-source-records.md`) trỏ qua `enrollmentId`.

## Quan hệ (TypeORM relation) tóm tắt

`Student 1—n Enrollment` · `Course 1—n Enrollment` · `Term 1—n Enrollment` · `Student n—1 AdministrativeClass` · `AdministrativeClass n—1 Department` · `AdministrativeClass n—0..1 User` (qua `advisorId`) · `Enrollment n—1 ImportBatch` (qua `firstSeenBatchId`).

## Thiết kế bản 3 — CHƯA cài (Phase 14, 16; tên tạm, chốt khi viết entity)

Theo `08` bản 3 (duyệt 2026-12-19). Chỉ thêm cột / quy tắc; cột bản 2 giữ nguyên để dữ liệu cũ đọc được.

**Term — học kỳ chạy lại** (Phase 16; `00` quy trình bản 3 bước 3):

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| isReplay | Boolean | NOT NULL, default `false` | `true` = học kỳ chạy lại cho NCKH: dữ liệu CHỈ vào qua lệnh chạy lại theo tuần; từ chối nạp file tay và đồng bộ Moodle |
| replayWeek | Int | NULL | Tuần học đã nạp + đánh giá tới (NULL = chưa chạy tuần nào). Lệnh "tuần kế tiếp" = `replayWeek + 1` |
| replayDatasetRef | String(255) | NULL | Đường dẫn thư mục bộ dữ liệu chuẩn trên máy (chỉ để ghi nhận nguồn; KHÔNG lưu nội dung file vào cột) |

- **Tuần học k** = `[startDate + 7 × (k − 1) ngày, startDate + 7 × k ngày)` giờ Việt Nam, đều đặn từ `startDate`, KHÔNG bỏ tuần nghỉ (Tết); `asOf` của tuần k = 23:59:59 ngày cuối tuần k (`08`). Dùng chung cho học kỳ thường khi xuất dữ liệu nghiên cứu.
- `startDate`, `endDate` của học kỳ chạy lại đặt theo học kỳ thật của dữ liệu (VD HK2 2026–2027), `termId` riêng (không trùng học kỳ thật — tránh bẫy "học kỳ liền trước theo `startDate`", HANDOFF #32). Giao diện xem như học kỳ thường (Cố vấn học tập thấy cảnh báo hiện dần theo tuần).
- **Làm lại từ đầu** chỉ áp dụng cho `isReplay = true`: xóa toàn bộ dữ liệu gắn học kỳ đó (`Enrollment` + dữ liệu nguồn, lô nhập, ghép ký hiệu điểm danh, `EvaluationRun`, `RuleTrigger`, `RiskScoreLog`, `Alert` + lịch sử + can thiệp, thông báo + chuông cập nhật) trong 1 transaction (giữ `Term`, `Course`, file gốc trong MinIO, Audit Log), đặt `replayWeek = NULL`. MUST hỏi xác nhận + nhắc sao lưu; MUST từ chối với học kỳ thường. Audit Log ghi việc xóa.
- **Tạo** (người dùng chốt 2026-12-20, Phase 16): lệnh chạy lại tự tạo ở lần đầu — `--tao --bat-dau YYYY-MM-DD --ket-thuc YYYY-MM-DD`; mã `CL<số học kỳ>_<năm bắt đầu năm học>` (VD `CL2_2026`, cùng khuôn `HK…` để vừa `varchar(10)`), tên `Học kỳ 2, 2026–2027 (chạy lại)`. KHÔNG tự đặt làm học kỳ hiện tại (Cố vấn học tập chọn ở ô chọn học kỳ; Admin vẫn đặt hiện tại được). Giao diện Admin không tạo học kỳ chạy lại.
- **Chặn đường khác** (agent chốt khi cài — các đường này dùng mốc = hôm nay, làm hỏng tính theo tuần): nhập tay, nối / đồng bộ Moodle, Admin bấm "Chạy đánh giá", lịch đêm, tự đánh giá sau nạp, hoàn tác lô (dùng "làm lại từ đầu") đều bị từ chối / bỏ qua với học kỳ `isReplay`. "Học kỳ liền trước" (`findPreviousTerm`) bỏ qua học kỳ chạy lại (cùng `startDate` với học kỳ thật — bẫy HANDOFF #32).
- Học kỳ chạy lại KHÔNG chốt theo học lực. Chốt học kỳ (`TERM_CLOSING`) tạm CHẶN ở Phase 16 — lần chạy chốt dùng mốc hôm nay; cần thì làm sau bằng mốc hết tuần cuối.

**User — tài khoản hệ thống cho chạy lại** (Phase 16): `SYSTEM_REPLAY` — cùng kiểu `SYSTEM_MOODLE` (`06`): `SUSPENDED`, không có tài khoản Better Auth, email đuôi `.invalid` → không đăng nhập, không nhận thông báo. Là `performedBy` của lô nạp và `triggeredBy` của lần đánh giá do lệnh chạy lại tạo.

**Enrollment** — thêm `enrolledAt` (DateTime, NULL): lúc sinh viên được ghi danh vào khóa Moodle nếu nguồn có (nhật ký / đồng bộ). ĐÃ cài Phase 14 (2026-12-20). Câu #8 chốt: buổi / bài / tài liệu trước `enrolledAt` KHÔNG tính cho em (`08`); NULL = từ đầu học kỳ. Nạp từ `ghi-danh.csv` (`12`); lô không có file này thì giữ giá trị cũ. Bản 3 không dùng `attemptNumber`, `attemptOutcome` (không còn kết quả học phần — giữ cột). Nhóm của em trong lớp học phần: bảng `SectionGroupMember` (`10`). Quy tắc tự tạo `Enrollment` giữ nguyên: dòng hợp lệ đầu tiên của `(mssv, mã học phần)` trong bộ dữ liệu chuẩn.

**Course**, **AdministrativeClass** — không đổi cột. `credits`, `theoryPeriods`, `practicePeriods` và `cohortYear` (học kỳ đầu khóa cho `ACA-03`) chỉ bản 2 dùng trong luật.

**Khớp sinh viên** ở đường 4 file: lệnh ghép (Phase 15) lấy MSSV từ cột mã sinh viên của file điểm danh (diễn tập đã xác nhận có), ghép mã nội bộ Moodle của nhật ký / sổ điểm qua đó; KHÔNG suy MSSV từ email hay họ tên. Bộ dữ liệu chuẩn chỉ có MSSV; MSSV chưa có trong `Student` → `STUDENT_NOT_FOUND` như nạp file (`12`).
