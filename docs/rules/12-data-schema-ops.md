# 12 — Data Schema Reference: Import & Operational Exceptions

Xem `00-project-context.md` trước. File này đặc tả các bảng vận hành của module `data-import` (`ImportBatch`, `ImportErrorRow`) và checklist chức năng nhập file. Có **2 loại nhập** (Phase 18): danh sách sinh viên (`STUDENT`) và **Dữ liệu lớp học phần** (`COURSE_DATASET`, 14 file / lớp học phần). 4 loại cũ (`ATTENDANCE_SUMMARY`, `LMS_QUIZ`, `LMS_ASSIGNMENT`, `COURSE_RESULT`) đã xóa cùng file mẫu; lô cũ còn trong DB chỉ xem được. Nhận file **CSV** và **Excel `.xlsx`** (đọc sheet đầu tiên).


## ImportBatch

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| dataType | String(40) | NOT NULL | | Kiểu TS `ImportDataType` (union + Zod, KHÔNG dùng enum Postgres — xem `01`): `STUDENT`/`COURSE_DATASET` |
| courseId | String(20) | NULL | FK → Course | Học phần Admin chọn trên form (tùy chọn, mặc định "tự nhận diện từ file") — có thì dòng thuộc học phần khác → `COURSE_MISMATCH` |
| termId | String(10) | NULL | FK → Term | Bắt buộc với mọi loại trừ `STUDENT`. Chọn trên form nhập, mặc định học kỳ `isCurrent` |
| source | ImportSource (enum) | NOT NULL | | `FILE` (người dùng tải lên) / `MOODLE` (file CSV do bộ đồng bộ Moodle sinh — Phase 10b, xem "Đồng bộ Moodle" cuối file). Tên enum `ImportSource` để tránh trùng class `DataSource` của TypeORM |
| fileName | String(255) | NOT NULL | | Tên file đầu tiên của lô (chỉ hiển thị; lô nhiều file hiện thêm "+ N file") |
| sourceChecksum | String(64) | NOT NULL | | SHA-256 nội dung file (lô 1 file) / SHA-256 của danh sách checksum các file đã sắp xếp (lô nhiều file) — chống nạp trùng (xem RÀNG BUỘC) |
| performedBy | String(20) | NOT NULL | FK → User | |
| status | ImportBatchStatus (enum) | NOT NULL | | `UPLOADING`→`VALIDATING`→`STAGED`→`LOADED`→`RECONCILED` / `REJECTED` / `DISCARDED` |
| totalRows | Int | NOT NULL | | |
| successRows | Int | NOT NULL | | |
| errorRows | Int | NOT NULL | | |
| warnings | Json | NULL | | Cảnh báo không chặn nạp (VD hạn nộp đổi so với lần trước): `[{ row, code, message }]`, tối đa 500 mục — validate Zod |
| summary | Json | NULL | | `columns` (header gốc theo thứ tự file — jsonb không giữ thứ tự khóa), `preview` (5 dòng đầu), `errorRate`, `confirmedAt/By`, `inserted/updated/unchanged`, `createdKeys` (khóa bản ghi lô tạo mới — dùng hoàn tác), `retried` — validate Zod |
| stagedAt | DateTime | NULL | | Lúc kiểm tra xong — tự hủy lô chờ quá 7 ngày |
| loadedAt | DateTime | NULL | | Lúc ghi xong — điều kiện hoàn tác lô |
| errorMessage | String (text) | NULL | | Lý do khi `REJECTED` (lỗi cả file) |
| parentBatchId | String (uuid) | NULL | FK → ImportBatch | Liên kết batch sửa lỗi với batch gốc |
| originalFilePath | String(255) | NOT NULL | | File đầu tiên trong MinIO — xem `01-architecture.md`; danh sách đầy đủ ở `ImportBatchFile` |
| createdAt | DateTime | NOT NULL | | |
| completedAt | DateTime | NULL | | |

Quy trình 2 bước (người dùng chọn) — trạng thái:
- `UPLOADING`: đang nhận file, lưu file gốc vào MinIO. Lô nhiều file: trình duyệt gửi lần lượt từng file (mỗi lần ≤ 20MB — giới hạn thân request Server Action), file cuối kèm cờ kết thúc → `VALIDATING`. Lô `UPLOADING` quá 1 ngày (tải lên dở) → tự `DISCARDED`.
- `VALIDATING`: job `import-batch-process` đọc file theo stream, kiểm tra từng dòng, ghi `ImportErrorRow`. KHÔNG ghi dữ liệu nghiệp vụ.
- `STAGED`: kiểm tra xong, chờ Admin xem trước ("X dòng hợp lệ, Y dòng lỗi") rồi bấm **Xác nhận nạp** hoặc **Hủy** (`DISCARDED`).
- `LOADED`: đã ghi các dòng hợp lệ (đọc lại file gốc từ MinIO, không dùng bảng tạm), theo lô ≤ 500 dòng/transaction; mọi thao tác là upsert theo khóa nghiệp vụ → chạy lại an toàn khi job lỗi giữa chừng.
- `RECONCILED`: mọi file của lô đã ghi xong, dữ liệu dẫn xuất (`Course`, `Enrollment`) cập nhật trong cùng transaction → kích hoạt `EvaluationRun` `AUTO_AFTER_IMPORT`.
- `REJECTED`: lỗi cả file — không đọc được, thiếu cột bắt buộc, không có dòng hợp lệ nào, học kỳ đã chốt. Ghi `errorMessage`.
- `ROLLED_BACK`: lô đã nạp bị hoàn tác (xem "Hoàn tác lô").

RÀNG BUỘC:
- Chỉ hủy được (`DISCARDED`) khi `status = STAGED` hoặc `UPLOADING` (chưa ghi dữ liệu nghiệp vụ nào). Lô `STAGED` quá 7 ngày không xác nhận → tự `DISCARDED` (job hằng ngày).
- **Kiểm tra lại khi xác nhận**: bước `LOADED` MUST kiểm tra lại mọi dòng với dữ liệu nền tại thời điểm nạp (sinh viên, lớp, học kỳ có thể đã đổi từ lúc xem trước); dòng mới thành lỗi được thêm vào `ImportErrorRow`, `successRows`/`errorRows` cập nhật lại.
- **Màn xem trước**: hiện số dòng hợp lệ/lỗi, vài dòng mẫu; tỷ lệ lỗi > 10% → cảnh báo nổi bật.
- **Thẻ nhận diện** (chốt 2026-10-18): màn xem trước hiện 1 thẻ cho mỗi học phần trong file — tên, mã lớp học phần, mã học phần (ghi "tự suy" nếu suy từ mã lớp học phần), số buổi / danh sách bài + hạn nộp / khoảng ngày dữ liệu, số sinh viên chia theo lớp sinh hoạt và khoa, nhãn "Khớp học kỳ" / "Học phần mới, sẽ tạo", số dòng lỗi và cảnh báo của học phần đó. Lưu ở `summary.courses` (validate Zod). Nút xác nhận ghi rõ số dòng sẽ nạp. KHÔNG chọn khoa/lớp sinh hoạt khi nạp (1 lớp học phần có sinh viên nhiều lớp, nhiều khoa). Lịch sử nạp có cột Học phần (khi lô chỉ có 1 học phần) và lọc theo học phần.
- **Nạp đồng thời**: bước nạp giữ khóa theo `(dataType, termId)` (PostgreSQL advisory lock) — lô thứ hai cùng loại, cùng học kỳ chờ lô đầu xong.
- **Giới hạn file**: ≤ 20MB mỗi file, ≤ 50 file mỗi lô, ≤ 50.000 dòng dữ liệu TỔNG cả lô (CSV và XLSX); XLSX: dung lượng sau giải nén ≤ 100MB (chống zip bomb), chỉ đọc giá trị ô (bỏ công thức, macro, sheet khác). Vượt → `REJECTED`. Giới hạn tần suất: 30 lô / giờ / Admin (đếm theo lô, không theo file).
- **Nạp nhiều file 1 lần** (chốt 2026-10-20, Phase 8f — trường xuất 1 file / lớp học phần / lần): 1 lô nhận 1–50 file CÙNG loại, CÙNG học kỳ (được trộn `.csv` và `.xlsx`; mỗi file có dòng tiêu đề và thứ tự cột riêng). Cả lô chung 1 lần xem trước, 1 lần xác nhận, 1 lần chạy đánh giá sau nạp, hoàn tác cả lô. 1 file lỗi cả file (không đọc được, thiếu cột) → `REJECTED` cả lô, `errorMessage` ghi tên file. Kiểm tra trùng khóa chạy xuyên các file: dòng trùng dòng của file trước → `DUPLICATE` "Trùng với dòng N của file X". Chống nạp trùng theo TỪNG file: file đã nằm trong 1 lô còn hiệu lực khác (cùng loại, học kỳ) hoặc chọn 2 lần trong cùng lô → từ chối khi tải lên. Màn xem trước có bảng từng file (số dòng, hợp lệ, lỗi, học phần nhận diện) + thẻ học phần gộp cả lô. Lịch sử nạp lọc theo học phần (học phần chọn trên form hoặc nhận diện trong `summary.courses`) và theo khoa (khoa của lớp sinh hoạt trong thẻ học phần).

**Hoàn tác lô** (người dùng chọn "có điều kiện") — Admin bấm "Hoàn tác" trên lô `LOADED`/`RECONCILED`, xác nhận lần 2 (AlertDialog), chỉ khi ĐỦ cả 2 điều kiện (người dùng bỏ điều kiện "chưa có `EvaluationRun`" vì mỗi lô nạp xong đều tự chạy đánh giá, điều kiện đó khiến lô học tập không bao giờ hoàn tác được):
1. Lô chỉ THÊM dòng mới, không cập nhật dòng có sẵn (`summary.updated = 0`), và job nạp không phải chạy lại sau sự cố (`summary.retried` khác true).
2. Không dòng nào của lô đã bị lô khác cập nhật sau đó (`importBatchId` của mọi dòng vẫn là lô này).
Hoàn tác = trong 1 transaction: xóa các dòng nguồn lô đã tạo; xóa `Enrollment` có `firstSeenBatchId` = lô và không còn dữ liệu nguồn nào; với lô `STUDENT`: xóa `Student`/`User` lô đã tạo nếu chưa đăng nhập lần nào (`authUserId` NULL) và chưa có dữ liệu học tập; `status = ROLLED_BACK`; ghi Audit Log `IMPORT_ROLLED_BACK`; với lô dữ liệu học tập: tạo `EvaluationRun` (`AUTO_AFTER_IMPORT`, `importBatchId` = lô) để đánh giá lại — `RuleTrigger` cũ giữ làm lịch sử; từ Phase 5, `Alert` không còn trigger mới nào ở lần chạy lại được hệ thống chuyển `INVALIDATED` (`changedBy` NULL, lý do "dữ liệu nguồn đã được hoàn tác"). Không đủ điều kiện → nút bị vô hiệu kèm lý do; cách sửa là nạp file đúng (ghi đè) và Cố vấn học tập đánh dấu cảnh báo sai là "không còn hiệu lực" (`INVALIDATED`).
- Chống nạp trùng: partial unique index `(sourceChecksum, dataType, COALESCE(termId, ''))` `WHERE status NOT IN ('REJECTED', 'DISCARDED', 'ROLLED_BACK')` — file đã bị từ chối/hủy/hoàn tác được nạp lại.
- BullMQ `jobId` = `ImportBatch.id` (mỗi lô 1 mã; trùng file đã chặn ở DB). Job xác nhận nạp dùng `${id}-load` (BullMQ không cho dấu `:` trong jobId). Queue nhập chạy 1 job/lần (`05`).
- Partial unique index chống trùng loại trừ cả `ROLLED_BACK` (file đã hoàn tác được nạp lại).
- Học kỳ đã chốt (`closedAt` khác NULL) → từ chối MỌI loại nhập có `termId`.

## ImportErrorRow

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| importBatchId | String (uuid) | NOT NULL | FK → ImportBatch | |
| sourceRowNumber | Int | NOT NULL | | Số dòng trong file gốc, để người nhập đối chiếu khi sửa |
| sourceFileName | String(255) | NULL | | Tên file chứa dòng lỗi (lô nhiều file — Phase 8f); NULL ở lô cũ trước 8f |
| rawData | Json | NOT NULL | | Dữ liệu nguyên trạng dòng lỗi |
| errorDetail | String(255) | NULL | | Diễn giải cụ thể bằng tiếng Việt (VD "Lớp KTPM9999 chưa có trong hệ thống") |
| errorReason | String(40) | NOT NULL | | Kiểu TS `ImportErrorReason` (union + Zod, KHÔNG dùng enum Postgres — xem `01`): `INVALID_FORMAT`/`STUDENT_NOT_FOUND`/`CLASS_NOT_FOUND`/`DUPLICATE`/`OUT_OF_RANGE`/`TERM_MISMATCH`/`COURSE_MISMATCH` |
| resolved | Boolean | NOT NULL, default `false` | | |

`STUDENT_NOT_FOUND`: `mssv` chưa có trong danh sách sinh viên — MUST NOT tự tạo sinh viên. `TERM_MISMATCH`: cột `hoc_ky` khác học kỳ đã chọn, hoặc ngày chốt điểm danh / giờ bắt đầu làm bài nằm ngoài thời gian học kỳ. `DUPLICATE`: trùng khóa với 1 dòng trước đó trong CÙNG lô (cùng file hoặc file trước — giữ dòng đầu), hoặc email sinh viên đã thuộc tài khoản khác. `COURSE_MISMATCH`: Admin đã chọn 1 học phần trên form nhưng dòng thuộc học phần khác.

**File lỗi tải về** (Route Handler GET — export file, chỉ Admin): CSV UTF-8 có BOM (Excel mở đúng tiếng Việt), chống chèn công thức (xem `06`), cột `dong` (số dòng gốc), `ly_do` (diễn giải tiếng Việt), `ma_loi`, (lô nhiều file: `ten_file`), rồi các cột gốc của dòng — sửa xong nạp lại được ngay (batch mới có `parentBatchId`; các cột thêm được bỏ qua).

## ImportBatchFile (Phase 8f)

1 file của 1 lô. Lô trước 8f được migration điền 1 dòng từ cột của `ImportBatch`.

| Field | Kiểu | Null? | Khóa | Ghi chú |
|---|---|---|---|---|
| id | String (uuid) | NOT NULL | PK | |
| importBatchId | String (uuid) | NOT NULL | FK → ImportBatch (CASCADE) | |
| fileOrder | Int | NOT NULL | UNIQUE cùng `importBatchId` | Thứ tự tải lên, từ 1 |
| fileName | String(255) | NOT NULL | | |
| sourceChecksum | String(64) | NOT NULL | INDEX | SHA-256 nội dung file — chống nạp trùng từng file |
| originalFilePath | String(255) | NOT NULL | | Khóa đối tượng MinIO |
| sizeBytes | Int | NOT NULL | | |
| totalRows / successRows / errorRows | Int | NOT NULL, default 0 | | Cập nhật sau kiểm tra và sau nạp |
| courseIds | String(20)[] | NOT NULL, default `{}` | | Học phần nhận diện trong file (bảng từng file ở màn xem trước) |
| createdAt | DateTime | NOT NULL | | |

## Định dạng file và cột — header tiếng Việt không dấu

**File mẫu** (`public/templates/`): mỗi loại có `.xlsx` (khuyên dùng — Excel giữ đúng tiếng Việt và ô ngày) và `.csv` UTF-8 CÓ BOM (Excel Windows mới nhận đúng tiếng Việt). `.xlsx` sinh từ `.csv` bằng `npm run templates:build` — sửa file `.csv` rồi chạy lại lệnh. Tên (họ tên, tên học phần, tên bài) chứa `?` hoặc ký tự U+FFFD → `INVALID_FORMAT` kèm hướng dẫn: dấu hiệu Excel đã lưu CSV sai bảng mã ("CSV (Comma delimited)" thay vì "CSV UTF-8").

**Kiểm tra file trước khi đọc** (`06`): đuôi `.csv`/`.xlsx` + nội dung thật (CSV: văn bản, không có byte NUL; XLSX: chữ ký ZIP) + ≤ 20MB. KHÔNG dựa vào MIME trình duyệt gửi (Windows gửi CSV dạng `application/vnd.ms-excel`).

**Đọc CSV** (RFC 4180): bỏ BOM; tự nhận dấu phân cách `,` hoặc `;` (Excel máy tiếng Việt hay lưu `;`); khi phân cách là `;`, số thập phân dạng `7,5` được hiểu là 7.5. **Đọc XLSX**: sheet đầu tiên, dòng 1 là header; ô ngày kiểu Excel đọc theo giá trị ngày, ô văn bản đọc như CSV. Đọc theo stream (`05`).

**Dòng tiêu đề**: dòng đầu tiên trong 10 dòng đầu chứa cột `mssv` (hoặc bí danh) — để dán cả vùng bảng có dòng tiêu đề phụ phía trên; số dòng báo lỗi vẫn là số dòng thật. **Header**: bỏ dấu, chữ thường, ký tự khác chữ/số → `_` rồi so khớp tên chuẩn (VD `Mã học phần` → `ma_hoc_phan`) + vài bí danh phổ biến (`ma_sv`, `ma_so_sinh_vien` → `mssv`). Thiếu cột bắt buộc → `REJECTED` cả file, báo rõ cột thiếu.

Học kỳ chọn trên form nhập (mặc định học kỳ hiện tại); cột `hoc_ky` là tùy chọn, nếu có MUST khớp. Ngày: `YYYY-MM-DD` hoặc `DD/MM/YYYY` với ngày và tháng đủ 2 chữ số (VD `05/10/2026`); ngày giờ: `YYYY-MM-DD HH:mm`, `DD/MM/YYYY HH:mm`, `HH:mm DD/MM/YYYY`. Dạng không đủ 2 chữ số mà ngày, tháng đều ≤ 12 và khác nhau (VD `10/2/2026` — Excel máy cài kiểu Mỹ tự đổi) hoặc tháng > 12 (VD `9/14/2026`) MUST báo `INVALID_FORMAT` với hướng dẫn dùng `YYYY-MM-DD` — KHÔNG đoán. Ô ngày trong XLSX đọc theo giá trị ngày của Excel. Số dòng báo lỗi = số dòng thật trong file (header = dòng 1). Parser MUST chấp nhận thêm dạng xuất phổ biến của LMS Việt Nam: `HH:mm DD/MM/YYYY`, điểm `8/10`, thời lượng `12 phút`, trạng thái tiếng Việt/Anh của Moodle (`Đã nộp`, `Nộp trễ`, `Chưa nộp`, `Chưa làm`, `Submitted for grading`, `No submission`, `Finished`, `Never submitted`) — chuẩn hóa về kiểu ở `10` trước khi validate. Cột thừa (VD: `lop`, `ngay_sinh`) được bỏ qua, không báo lỗi.

- `STUDENT`: `mssv,ho_ten,email,ma_lop_sinh_hoat,trang_thai_hoc_vu`. Lớp sinh hoạt MUST tồn tại (sai → `CLASS_NOT_FOUND`). Email MUST đuôi `@student.ctuet.edu.vn` (sai → `INVALID_FORMAT`). `trang_thai_hoc_vu` ∈ `OfficialAcademicStatus` (chấp nhận nhãn tiếng Việt: Đang học/Bảo lưu/Đình chỉ/Tốt nghiệp/Buộc thôi học). Tạo/cập nhật `Student` + `User` (`role = STUDENT`, `accountStatus = ACTIVE`, `authUserId = NULL`); sinh viên không có trong file KHÔNG bị xóa. Đây là đường DUY NHẤT ghi `Student.officialAcademicStatus`.
- `COURSE_DATASET`: 14 file theo tên chuẩn — bảng cột ở mục "Bộ dữ liệu lớp học phần". Mã học phần trống → mã lớp học phần bỏ 2 ký tự cuối (VD `010100240802` → `0101002408`, giả định chưa xác nhận chính thức, màn xem trước ghi "tự suy"). Dòng hợp lệ đầu tiên của `(mssv, mã học phần)` trong học kỳ MUST upsert `Course` và tạo `Enrollment` nếu chưa có (`09`), cập nhật `Enrollment.sectionCode`, trong cùng transaction với việc nạp dòng.

## Quan hệ tóm tắt

`ImportBatch 1—n ImportErrorRow` · `ImportBatch 1—n` (mọi bảng nguồn — xem `10`) · `ImportBatch 0..1—n ImportBatch` (qua `parentBatchId`) · `ImportBatch n—0..1 Term`.

## Chức năng module data-import — checklist bắt buộc

1. Nhập danh sách sinh viên.
2. Nhập dữ liệu lớp học phần (1 hoặc nhiều lớp, 2 bước, kiểm dòng, file dòng lỗi).
3. Xác nhận ghép ký hiệu điểm danh theo từng khóa trước khi nạp điểm danh.
4. Lệnh ghép 4 file → bộ dữ liệu + báo cáo kiểm tra chéo.
5. Lệnh chạy lại theo tuần + làm lại từ đầu, chỉ trên học kỳ `isReplay`.
6. Xem lịch sử các lần nhập (danh sách `ImportBatch`) và số dòng thành công/lỗi.
7. Tải file dòng lỗi kèm lý do diễn giải tiếng Việt.
8. Nhập lại các dòng đã sửa, liên kết batch gốc (`parentBatchId`).
9. Chống nhập trùng file bằng `sourceChecksum`.
10. Hủy batch `STAGED` chưa được dùng để tính RiskScore.
11. Dữ liệu lỗi hoặc chưa đối soát MUST NOT vào Rule Engine (chỉ đọc dữ liệu từ batch `LOADED`/`RECONCILED`).
12. Không nạp họ tên / IP; mọi tệp xuất cho nghiên cứu chỉ mã giả (Phase 19).

## Đồng bộ Moodle (Phase 10b–10c, viết lại Phase 18 — `docs/tich-hop-moodle.md`)

Bộ đồng bộ CHỈ ĐỌC Moodle (token `MOODLE_WS_TOKEN`, 3 hàm đọc của plugin `local_ewars`: danh sách khóa · ảnh chụp cấu trúc + điểm danh + điểm · nhật ký theo trang) → hàm thuần `moodle/dataset.ts` đưa về đúng cấu trúc của sao lưu khóa → dùng CHUNG bộ ghép với lệnh ghép 4 file → 14 file CSV của khóa → đi ĐÚNG đường nhập `COURSE_DATASET`. Nhờ vậy đồng bộ thẳng và 4 file giảng viên cho cùng 1 bộ dữ liệu (test đối chiếu). Moodle lõi không có web service đọc nhật ký khóa nên cần plugin (Phase 18).

### MoodleCourseLink — `moodle_course_links`

| Field | Kiểu | Null? | Ghi chú |
|---|---|---|---|
| id | uuid | NOT NULL | PK |
| moodleCourseId | Int | NOT NULL | `course.id` Moodle; UNIQUE (`moodleCourseId`, `termId`) |
| termId | String(10) | NOT NULL | FK → Term (xóa học kỳ → xóa liên kết) |
| sectionCode | String(30) | NOT NULL | = Course ID number (12 chữ số) của khóa Moodle |
| courseId | String(20) | NOT NULL | Mã học phần — mặc định bỏ 2 số cuối, Admin sửa được |
| courseName | String(150) | NOT NULL | Mặc định từ tên khóa Moodle (bỏ phần "(nhóm …) — …") |
| moodleShortname / moodleFullname | String(255) | NOT NULL | Hiển thị |
| enabled | Boolean | NOT NULL | Lớp có được đồng bộ không. Lớp do quy tắc tự nhận: `true` ngay; Admin tắt riêng được và quy tắc KHÔNG bật lại |
| autoLinked | Boolean | NOT NULL | `true` = hệ thống tự nhận theo quy tắc của học kỳ (Phase 18b) |
| moodleCategory | String(255) | NULL | Danh mục của khóa trên Moodle (đường dẫn tên) ở lần đọc danh sách gần nhất |
| moodleCounts | Json | NULL | Số đếm trên Moodle ở lần đọc danh sách gần nhất `{ students, sessions, activities, at }` — đối chiếu khi Moodle không trả lời |
| moodleChangedAt | DateTime | NULL | Lớp Thủ công: lịch dò thấy Moodle có dữ liệu mới chưa nhập |
| lastSyncAt / lastError | DateTime / text | NULL | Lần đọc gần nhất; lỗi đọc khóa này (không chứa token) |
| unknownStudents | Json | NOT NULL | Sinh viên Moodle chưa có trong EWARS ở lần gần nhất `[{ moodleUserId, idnumber, email }]` ≤ 500 |
| updatedBy | String(20) | NOT NULL | Người sửa gần nhất (Audit Log `MOODLE_LINK_UPDATED`) |
| syncMode | String(10) | NOT NULL | `MANUAL` (mặc định) / `AUTO` — Phase 10c |
| fingerprint | String(64) | NULL | Dấu vân tay dữ liệu Moodle ở lần kéo đủ gần nhất (lịch dò thay đổi so) |
| lastCheckedAt / pendingEventAt | DateTime | NULL | Lần dò gần nhất / có sự kiện chưa xử lý |
| seenStudentIds / leftStudents | Json | NOT NULL | MSSV lần kéo đủ gần nhất / sinh viên đã rời khóa `[{ studentId, detectedAt }]` |
| seenActivities / removedActivities | Json | NOT NULL | Bài lần gần nhất `[{ kind, id, name, dues }]` (`dues` = hạn chung + gia hạn, Unix giây) / bài đã xóa trên Moodle |

### MoodleSyncRun — `moodle_sync_runs`

1 lần đồng bộ của 1 học kỳ, 1 chế độ: `trigger` (`MANUAL` / `EVENT` / `SCHEDULED` / `NIGHTLY` / `DUE_DATE`), `mode` (`MANUAL`/`AUTO` — chỉ đọc khóa cùng chế độ), `linkIds` (NULL = mọi khóa cùng chế độ), `requestedBy` (tự động = tài khoản hệ thống `SYSTEM_MOODLE`), `status` `QUEUED` → `RUNNING` → `STAGED` (đã tạo lô) / `NO_CHANGE` / `FAILED`, `batchIds` (1 lô / khóa có thay đổi, khóa = mã lớp học phần — 14 file / khóa nên nhiều khóa sẽ vượt trần 50 file / lô), `stats` (theo khóa: số dòng sinh, số SV chưa có, ghi chú, lỗi; số file không đổi theo loại), `errorMessage`, `heartbeatAt` (cập nhật sau MỖI lớp đọc xong — Phase 18b), `createdAt`, `finishedAt`. Queue `moodle-sync`, `jobId` = id, chạy 1 job/lần. Phase 18b: `stats.total` = số lớp phải đọc (tiến độ x/N), `stats.courses[].changes` = khác biệt so với dữ liệu ĐANG CÓ trong hệ thống lúc tạo lô (số ô điểm danh / bài nộp / lượt làm / điểm đổi, buổi, bài, sinh viên mới; tối đa 50 dòng chi tiết theo MSSV — chỉ Admin xem).

### MoodleTermRule — `moodle_term_rules` (Phase 18b)

Quy tắc tự nhận lớp của 1 học kỳ: `termId` (PK, FK → Term, xóa theo), `autoLink` (Boolean), `categoryIds` (Json — id danh mục Moodle, gồm cả danh mục con; NULL = mọi danh mục), `updatedBy`, `updatedAt`. Không có dòng = chưa bật. Audit Log `MOODLE_RULE_UPDATED`.

### MoodleConnectionState — `moodle_connection_state` (Phase 18b)

Đúng 1 dòng (`id = 1`): `status` (`UP`/`DOWN`), `since` (từ lúc nào), `lastOkAt`, `lastError` (không chứa token), `siteUrl` (địa chỉ Moodle tự báo — theo tên máy mà EWARS gọi, nên trong Docker là `http://moodle`, trình duyệt không mở được; liên kết trên giao diện ưu tiên `MOODLE_PUBLIC_URL`, trống mới dùng `siteUrl`).

### Quy tắc

- Chỉ khóa `enabled` của học kỳ (chưa chốt). "Đồng bộ" nhận danh sách lớp (không chọn = mọi lớp đang bật), tạo tối đa 2 lần: lớp Thủ công + lớp Tự động. Lớp Thủ công còn dữ liệu chờ xác nhận hoặc đang được đọc thì BỎ QUA lớp đó và báo số lượng, không chặn lớp khác (Phase 18b — trước đây chặn cả học kỳ).
- **Tự nhận lớp (Phase 18b, người dùng chốt 2026-12-23, thay "Admin bật từng lớp")**: Admin bật quy tắc 1 lần / học kỳ. Khóa Moodle được nhận khi đủ: thuộc danh mục đã chọn (gồm danh mục con) · Course ID number 12 chữ số · ngày bắt đầu nằm trong học kỳ · chưa nối học kỳ khác · mã lớp chưa có ở học kỳ này. Nhận xong → `enabled`, `AUTO`, đọc ngay. Chạy ở lịch dò, khi lưu quy tắc và khi Admin bấm "Tìm lớp mới". Lớp Admin đã tắt hoặc đã đặt Thủ công thì giữ nguyên. Không áp dụng cho học kỳ đã chốt / học kỳ chạy lại. Audit Log `MOODLE_COURSES_AUTO_LINKED`.
- **Mỗi lớp độc lập (Phase 18b)**: đọc xong lớp nào tạo lô lớp đó ngay (ghi `batchIds` TRƯỚC khi đưa vào hàng đợi). Job chạy lại sau khi worker dừng thì bỏ qua lớp đã đọc. Xác nhận chỉ nhập các lớp sẵn sàng, lớp vướng ký hiệu / dữ liệu cũ được giữ lại và nêu tên.
- **Ngắt khi Moodle không trả lời (Phase 18b)**: trước mỗi lần đồng bộ / dò gọi thử 1 hàm nhẹ (chờ 8 giây, thử lại 1 lần); 2 lớp LIÊN TIẾP lỗi mạng / quá giờ → dừng, lớp còn lại ghi "chưa đọc". Ghi `MoodleConnectionState` `DOWN`, chuông Admin 1 lần / đợt sự cố, 1 lần khi nối lại. Lần dò sau tự đọc bù. Trước đây 100 lớp × 61 giây ≈ 1 giờ 42 phút nghẽn hàng đợi.
- `lastError` của lớp được xóa ngay khi lần dò đọc được lớp đó (cả lớp Thủ công), không chờ lần đồng bộ sau.
- Khớp sinh viên: `user.idnumber` = MSSV (không phân biệt hoa thường); trống/không khớp → email đã lưu của sinh viên. KHÔNG suy MSSV từ email. Chỉ người có vai `student` trong khóa.
- **Ngoại lệ của `00` (từ chối + ghi `ImportErrorRow`)**: sinh viên Moodle chưa có trong EWARS bị BỎ QUA và đếm riêng (`MoodleCourseLink.unknownStudents`, `stats`) — 1 khóa Moodle có thể có sinh viên khoa khác chưa nhập; ghi dòng lỗi sẽ lặp lại mỗi lần đồng bộ và đẩy tỷ lệ lỗi > 10%.
- File sinh ra: `<mã lớp học phần>_<tên chuẩn>.csv`, UTF-8 có BOM. Bộ file giống hệt lô MỚI NHẤT còn hiệu lực của khóa → bỏ qua; mọi khóa không đổi → `NO_CHANGE`, không tạo lô. `sao_luu_luc`, `nhat_ky_toi` làm tròn về đầu ngày giờ Việt Nam — nếu ghi giờ thật thì lần nào cũng khác và lịch 10 phút sẽ sinh lô rác. KHÔNG so với mọi lô cũ (sửa điểm danh A → P rồi lại → A sinh file giống 1 lô cũ mà vẫn phải nạp) → lô `MOODLE` không bị chặn "file đã nạp", checksum lô gắn id lô.
- Chạy tay: lô `STAGED` → "Xác nhận nhập" (`MOODLE_SYNC_CONFIRMED`, mỗi lô vẫn ghi `IMPORT_CONFIRMED`) hoặc "Hủy" (`MOODLE_SYNC_DISCARDED`). Đánh giá sau nạp như nạp file (DEMO_MODE: Admin bấm chạy).
- **Lô nguồn `MOODLE` không hoàn tác** — Moodle là nguồn gốc: sửa trên Moodle rồi đồng bộ lại.
- Lỗi 1 khóa (mạng, quyền, Moodle) không chặn khóa khác; client thử lại lỗi tạm thời (mạng, quá giờ, HTTP 5xx, Moodle "Unable to acquire a lock") 2 lần; gọi Moodle TUẦN TỰ (gọi song song làm Moodle tranh khóa cache — gặp khi kiểm tay Phase 10b).
- Ký hiệu điểm danh: tra bảng ký hiệu CHUNG của trường trước (`AttendanceSymbol`, `10`); chỉ ký hiệu chưa từng gặp mới hỏi Admin, hỏi 1 lần cho mọi lớp đang chờ. KHÔNG tự đoán: lớp có ký hiệu lạ chờ Admin, các lớp khác vẫn nhập.
- Khóa nối nhầm học kỳ: buổi và hạn nộp ngoài học kỳ bị loại `TERM_MISMATCH` — vượt 10% dòng nên chế độ Tự động không bao giờ tự nạp.
- **Tự động (Phase 10c, sửa Phase 18b)**: KHÔNG còn bắt buộc xác nhận tay lần đầu — mọi lần (kể cả lần đầu) đi qua cùng 1 cổng: lỗi ≤ 10% VÀ mọi ký hiệu điểm danh đã rõ. Chuyển lớp đang có dữ liệu chờ xác nhận sang Tự động → hủy lô chờ của lớp đó, đọc lại bản mới nhất. Nguồn kích hoạt: sự kiện plugin `local_ewars` (gom 30 giây / học kỳ, chỉ kéo khóa có sự kiện), lịch `MOODLE_SYNC_INTERVAL_MINUTES` (mặc định 10) chỉ DÒ dấu vân tay (1 lần gọi ảnh chụp / khóa) rồi kéo khóa đổi, mỗi đêm `MOODLE_NIGHTLY_SCHEDULE` kéo đủ + đánh giá, job hạn nộp `hạn + 5 phút` (cả hạn gia hạn riêng; hạn đã đổi → job bỏ qua) kéo khóa + đánh giá (không có gì mới vẫn đánh giá). Lô tự xác nhận (tài khoản `SYSTEM_MOODLE`) khi tỷ lệ lỗi ≤ 10% (`HIGH_ERROR_RATE`); > 10% → chờ Admin ("Cần Admin xem"). Nạp xong tự đánh giá kể cả `DEMO_MODE=true`. Chạy cả khi `DEMO_MODE=true`. Audit `MOODLE_SYNC_AUTO` khi lần tự động tạo lô. Bền vững: sự kiện chờ > 2 phút (job gom mất khi Redis khởi động lại) → lịch dò coi là có thay đổi; lần đồng bộ `QUEUED`/`RUNNING` không có nhịp (`heartbeatAt`, chưa có thì `createdAt`) > 15 phút (worker dừng giữa chừng) → lịch dò đánh dấu `FAILED` (dấu vân tay chưa đổi nên lần dò tự kéo lại); lô đã tạo của các lớp đọc xong vẫn giữ.
- **Chặn xác nhận dữ liệu cũ** (xét theo TỪNG LỚP từ Phase 18b): lô chờ của lớp mà lần mới hơn đã xác nhận/nạp cho chính lớp đó → `SYNC_STALE`; lịch dò tự hủy lô cũ của lần Tự động.
- **Chuông Admin (Phase 18b)**: mất / có lại kết nối Moodle; lớp cần Admin xem (lỗi > 10%, ký hiệu lạ) hoặc đọc lỗi — gộp thành 1 thông báo chưa đọc / học kỳ, không dồn 100 chuông (`11` `UpdateNotification`).
- **Mốc đánh giá tự động**: `asOf` = bây giờ nhưng KHÔNG vượt quá ngày kết thúc học kỳ (`08`, Phase 18b).
- **Dữ liệu xóa trên Moodle** (người dùng chốt 2026-11-08): sinh viên rời khóa / bài bị xóa KHÔNG tự xóa ở EWARS — liệt kê ở trang Kết nối (`leftStudents`, `removedActivities`) để Admin đánh dấu Rút học phần.
- Plugin bỏ sự kiện cũ hơn 30 phút (`06`).

## Dữ liệu lớp học phần, lệnh ghép, lệnh chạy lại (Phase 14–16)

Không có quyền quản trị Moodle trường → nguồn thật là 4 file / giảng viên (chốt 2026-12-19).

### Bộ dữ liệu lớp học phần (Phase 14; trong code và thư mục mẫu gọi là "bộ dữ liệu chuẩn")

Định dạng chung cho MỌI nguồn: lệnh ghép 4 file (Phase 15) và đồng bộ Moodle (Phase 18). 14 file CSV UTF-8 có BOM / lớp học phần; thời gian ISO 8601 BẮT BUỘC có múi giờ (`2027-02-15T07:30:00+07:00`) — không đoán múi giờ; ngày `YYYY-MM-DD`; cờ `1`/`0`. KHÔNG có họ tên, tên đăng nhập, email, IP — chỉ MSSV. Báo cáo kiểm tra chéo của lệnh ghép là file riêng, không nạp. Mẫu: `public/templates/bo-du-lieu-chuan/*.csv` + gói `bo-du-lieu-chuan.zip` (`npm run templates:build`; không có `.xlsx` — file do lệnh ghép sinh, không gõ tay).

**Tên file + cột chung (agent chốt khi cài, 2026-12-20):** tên file = tên chuẩn (bảng dưới), được thêm tiền tố mã lớp học phần (`010100240802_buoi-hoc.csv`) — BẮT BUỘC khi 1 lô có nhiều lớp học phần (tên file trong 1 lô không được trùng). Nhận diện theo tên chuẩn dài nhất có trong tên file (`nop-bai` thắng `bai`); tên không nhận ra → từ chối ngay lúc tải lên. MỌI file có cột `ma_lop_hoc_phan` (1 file có thể chứa nhiều lớp học phần). `bo-du-lieu.json` của thiết kế cũ đổi thành `lop-hoc-phan.csv` (khung nhập chỉ đọc bảng CSV/xlsx). Thêm `ghi-danh.csv` (câu #8).

| File (thứ tự nạp) | Bảng (`10`) | Cột (in đậm = bắt buộc; ngoài `ma_lop_hoc_phan`) |
|---|---|---|
| `lop-hoc-phan.csv` (bắt buộc có) | `SectionSourceCoverage` + `Course` | **`ten_hoc_phan`**, `ma_hoc_phan` (trống = bỏ 2 số cuối mã lớp), `hoc_ky` (khác học kỳ đã chọn → `TERM_MISMATCH`), `nguon` (`TEACHER_FILES`/`MOODLE_WS`), `phien_ban_bo_ghep`, `nhat_ky_tu`, `nhat_ky_toi`, `sao_luu_luc`, `xuat_diem_danh_luc`, `xuat_so_diem_luc`, `so_bai_ca_ky` |
| `ghi-danh.csv` | `Enrollment.enrolledAt` | **`mssv`**, `ghi_danh_luc` (trống = từ đầu học kỳ) |
| `nhom.csv` | `SectionGroup` + `SectionGroupMember` | **`ma_nhom`**, `ten_nhom` (trống = mã nhóm), `mssv` (trống = nhóm chưa có ai) |
| `buoi-hoc.csv` | `ClassSession` | **`ma_buoi, bat_dau, thoi_luong_phut`** (1–600), `ma_nhom` (trống = cả lớp), `tao_luc`, `mo_ta`, `ma_nguon` |
| `ky-hieu-diem-danh.csv` | `AttendanceStatusMap` (gợi ý) | **`ky_hieu`**, `mo_ta`, `trang_thai` (`P`/`L`/`E`/`A` — trống = hệ thống đoán) |
| `diem-danh-buoi.csv` | `SessionAttendance` | **`mssv, ma_buoi, ky_hieu`**, `ghi_luc`, `tu_bam` (cột `ngoai_mang_truong` bỏ ở Phase 15) |
| `bai.csv` | `LmsActivity` + `ContentAudience` | **`ma_bai, loai`** (`QUIZ`/`ASSIGNMENT`), **`ten_bai`**, `han_nop` (trong học kỳ), `mo_tu`, `them_luc`, `diem_toi_da`, `ap_dung` (trống = cả lớp; `nhom:<mã>` / `mssv:<mã>` cách nhau `;`), `ma_nguon` |
| `han-rieng.csv` | `LmsDueOverride` | **`ma_bai, han_nop`**, đúng 1 trong `ma_nhom` / `mssv`, `dat_luc` |
| `luot-trac-nghiem.csv` | `LmsQuizAttempt` | **`mssv, ma_bai, lan_thu`** (1–100, lệnh ghép đánh số), **`bat_dau`**, `nop_luc` (trống = đang làm) — không có điểm (điểm ở `diem-bai`) |
| `nop-bai.csv` | `LmsAssignmentSubmission` | **`mssv, ma_bai`**, `nop_lan_dau`, `sua_lan_cuoi` (cần ≥ 1 trong 2) |
| `diem-bai.csv` | `LmsGrade` | **`mssv, ma_bai, diem`**, `diem_toi_da` (trống = của bài), `cham_luc` |
| `tai-lieu.csv` | `LearningResource` + `ContentAudience` | **`ma_tai_lieu, loai`** (`FILE`/`URL`/`PAGE`/`FOLDER`/`BOOK`/`OTHER`), **`ten, dang_luc`**, `ap_dung`, `ma_nguon` |
| `mo-tai-lieu.csv` | `ResourceView` | **`mssv, ma_tai_lieu, mo_lan_dau`** |
| `truy-cap-ngay.csv` | `DailyActivity` | **`mssv, ngay, thao_tac_hoc, xem_trang_khoa, thao_tac_diem_danh, tong_su_kien`** (≥ 1, 3 nhóm cộng ≤ tổng), `hoc_dau_luc`, `hoc_cuoi_luc` |

Kiểm dòng: tham chiếu trong cùng lô (mã buổi / bài / tài liệu / nhóm không có trong file trước, hoặc dòng đó lỗi) → `INVALID_FORMAT` ("không có trong `bai.csv`"); MSSV chưa có → `STUDENT_NOT_FOUND`; em không thuộc nhóm của buổi / bài / tài liệu, hoặc nhóm / em của hạn riêng không thuộc đối tượng bài → `NOT_IN_AUDIENCE`; ký hiệu điểm danh không có trong `ky-hieu-diem-danh.csv` lẫn ghép đã xác nhận → `UNMAPPED_STATUS`; buổi / hạn nộp ngoài học kỳ → `TERM_MISMATCH`. Dòng hợp lệ đầu tiên của `(mssv, mã học phần)` tạo `Enrollment` như bản 2. **Chỉ thêm / cập nhật, không bao giờ xóa** dòng có trong DB mà lô không có (nguồn cắt theo tuần chỉ tăng dần). Không chống nạp trùng TỪNG file (mỗi tuần chạy lại gửi lại `lop-hoc-phan.csv`, `nhom.csv` y nguyên — nạp lại không đổi gì); vẫn chống trùng CẢ lô (checksum lô). Hoàn tác: như bản 2 (lô chỉ thêm mới, chưa có lô sau), xóa theo thứ tự bảng con → cha; ghép ký hiệu điểm danh là cấu hình — KHÔNG xóa.

**Ký hiệu điểm danh** (chốt 2026-12-20): màn xem trước liệt kê ký hiệu của từng lớp học phần chưa có ghép, gợi ý theo cột `trang_thai`, rồi theo mô tả ("có phép" → `E`, "không phép" → `A`, "trễ"/"muộn" → `L`, "có mặt" → `P`, "vắng" → `A`), rồi theo ký hiệu (`P`/`L`/`E`/`A`, `CM`, `M`/`T`, `CP`, `V`/`KP`); đoán không được → Admin phải chọn. Admin xác nhận → ghi `AttendanceStatusMap` (Audit Log `ATTENDANCE_STATUS_MAP_CONFIRMED`); còn ký hiệu chưa xác nhận thì KHÔNG xác nhận nạp được (`STATUS_MAP_UNCONFIRMED`). Ghép đã xác nhận dùng cho mọi lô sau của lớp học phần đó; không sửa trên giao diện (điểm danh đã nạp lưu trạng thái theo ghép cũ — đổi ghép phải hoàn tác các lô liên quan).

**Loại nhập** (người dùng chốt 2026-12-20): 1 loại `COURSE_DATASET` — 1 lô = các file của bộ dữ liệu chuẩn của 1 hoặc nhiều lớp học phần, đọc theo thứ tự bảng trên, chung 1 ngữ cảnh kiểm tra; vẫn 2 bước (xem trước → xác nhận), kiểm dòng, file dòng lỗi, lịch sử nạp, khóa theo `(dataType, termId)`, ≤ 50 file / lô. Màn xem trước có bảng số dòng hợp lệ theo file × lớp học phần + mục "Ký hiệu điểm danh". `ImportErrorReason` thêm `UNMAPPED_STATUS`, `NOT_IN_AUDIENCE`. Học kỳ `isReplay` chỉ nhận lô do lệnh chạy lại tạo (`09`, Phase 16).

### Lệnh ghép 4 file (Phase 15)

**Cách chạy:** `npm run ghep -- <thư mục 4 file> [--ra <thư mục>] [--ma-lop-hoc-phan <mã>] [--hoc-ky <mã>] [--cot-mssv "<nhãn>"] [--khong-doan-nhom] [--bo-qua-doi-chieu] [--sao-luu f] [--diem-danh f] [--so-diem f] [--nhat-ky f]`. Viết TypeScript (người dùng chốt đầu Phase 15): `scripts/merge-teacher-files.ts` (vỏ terminal) + `src/modules/data-import/teacher-files/` (hàm thuần: `archive` đọc `.mbz` tar.gz / zip, `backup` XML, `sheet` xlsx / ods / csv, `logs`, `attendance`, `gradebook`, `roster`, `structure`, `student-rows`, `same-course`, `merge`, `report`). Nhận diện 4 file trong thư mục theo NỘI DUNG (tên file tùy giảng viên). Ra: `<mã lớp học phần>_<tên chuẩn>.csv` × 14 + `bao-cao-kiem-tra.md`; có mục LỖI → in ra terminal, chỉ ghi báo cáo, mã thoát 1. Mặc định ghi vào `<thư mục vào>/bo-du-lieu-chuan/`.

**Quy tắc ghép đã chốt khi cài:**
- Mã lớp học phần = `--ma-lop-hoc-phan`, không có thì Course ID number của khóa (viết hoa); thiếu cả hai → lỗi. Giờ trong file xuất của Moodle = giờ Việt Nam (người tải đặt múi giờ VN — giả định, ghi ở báo cáo).
- MSSV: cột ID number của file điểm danh (nhận nhãn Anh / Việt, `--cot-mssv` khi lạ); file không có cột mã → ghép theo họ tên với sổ điểm, tên trùng thì BỎ em đó + cảnh báo (không đoán). id Moodle trong nhật ký ghép qua cột "Student ID" của file điểm danh (hoặc theo tên).
- Buổi: từ sao lưu (giờ + thời lượng + nhóm), đối chiếu tiêu đề cột của file điểm danh theo giờ bắt đầu. `tao_luc` để trống (sao lưu chỉ có lúc sửa gần nhất). Ô trước ngày ghi danh (`User enrolment starts …`, `←`) không tạo dòng. Tự điểm danh: lần `took attendance` của em trong [bắt đầu − max(mở sớm, 15 phút), kết thúc] → `ghi_luc` + `tu_bam = 1`.
- Bài / tài liệu: bỏ hoạt động ẩn; giới hạn truy cập (nhóm, tổ nhóm, ngày mở, `&` / `|`) → `ap_dung` + ngày đăng; mục tên "… nhóm k" mà KHÔNG đặt giới hạn → đoán áp cho nhóm k + cảnh báo (`--khong-doan-nhom` để tắt). Lúc thêm: `added` của sao lưu nếu không muộn hơn NGÀY mở / hạn / lần dùng đầu, không thì lúc "đã tạo" trong nhật ký (chỉ so với hạn + lần dùng đầu), không thì trống (tài liệu lấy lần mở đầu tiên). MUST NOT so với GIỜ mở: Moodle tự điền "Cho phép bài nộp từ" = 00:00 ngày tạo bài, nên bài tạo bằng cài đặt mặc định luôn được thêm sau giờ mở (thử tay 2026-12-25). Tên trùng → thêm nhóm áp dụng rồi `|cm<id>` vào mã + cảnh báo.
- Điểm: cột sổ điểm ghép với bài theo tên (trùng tên → theo thứ tự); `cham_luc` = lần chấm cuối trong nhật ký (nộp bài) hoặc lần nộp lượt cuối (trắc nghiệm).
- Gia hạn cá nhân: nhật ký không ghi hạn mới → KHÔNG ghi `han-rieng`, báo cáo liệt kê để hỏi giảng viên (thêm tay).
- Truy cập theo ngày: bảng ghép sự kiện ở `10` (`DailyActivity`).
- Bỏ hẳn cờ IP "ngoài mạng trường" (người dùng chốt 2026-12-20): không đọc cột IP, xóa cột `ngoai_mang_truong` / `off_campus`.

**Chặn file của lớp khác** (`same-course.ts`, người dùng yêu cầu 2026-12-23 — trước đó đặt nhầm file vẫn báo "0 lỗi" và vẫn ghi dữ liệu): so 5 cặp file — điểm danh ↔ sổ điểm và điểm danh ↔ nhật ký (sinh viên, theo mã hoặc họ tên), nhật ký ↔ sao lưu (id hoạt động), điểm danh ↔ sao lưu (giờ buổi), sổ điểm ↔ sao lưu (tên bài). MUST so cả sinh viên lẫn nội dung khóa: 2 lớp cùng môn có thể trùng giờ và tên bài; 1 lớp sinh hoạt học 2 môn thì trùng gần hết sinh viên.
- Số chung chia cho tập NHỎ hơn (file tải theo nhóm, khóa dùng lại nhiều kỳ vẫn khớp); < 50% → LỖI `FOREIGN_FILE`, không ghi bộ dữ liệu; < 3 mục để so → không kết luận. File có mặt trong mọi cặp lệch (≥ 2 cặp) được nêu là file nghi nhầm.
- Người chạy đã tự kiểm và chắc chắn đúng file → `--bo-qua-doi-chieu`: hạ xuống "Cần xem" (vẫn ghi trong báo cáo). Đường đồng bộ Moodle không qua bước này (mọi dữ liệu lấy từ cùng 1 khóa).
- Ngưỡng 50% đo trên HK2_2025 + bản diễn tập (mô phỏng): đúng lớp ≥ 97%, nhầm lớp ≤ 5% sinh viên. Kiểm lại khi có file thật.

**Báo cáo kiểm tra chéo** (Markdown, giữ ở máy cạnh dữ liệu thật — có thể nêu họ tên người KHÔNG có trong file điểm danh để giảng viên nhận ra): đối chiếu số sinh viên / buổi / bài / tài liệu / nhóm; em có nhật ký mà không có trong điểm danh (hủy ghi danh); chênh danh sách điểm danh ↔ sổ điểm; ký hiệu lạ; gia hạn; nhóm đoán theo tên mục; mã gỡ trùng; thời lượng buổi ngoài 1–600 phút; dòng nhật ký hỏng giờ.

**File tiếng Việt của Moodle trường** (4.1.22+, kiểm bằng file xuất thật từ Moodle Docker cùng bản, 2026-12-25) khác bản tiếng Anh, lệnh ghép MUST đọc được cả hai:
- Nhãn cột: "Mã số ID" (MSSV), "Họ" / "Tên đệm và tên", "Tên đầy đủ" (nhật ký), "Thời gian", "Mô tả". Plugin Điểm danh không có bản dịch nên cột "Student ID" giữ tiếng Anh.
- Sổ điểm: `Bài tập:Tên bài (Thực)` — KHÔNG có khoảng trắng sau dấu hai chấm (tiếng Anh có).
- Nhật ký: ô mô tả ở dạng HTML (`&#039;2&#039;`) → giải mã trước khi nhận sự kiện; nội dung mô tả luôn là tiếng Anh.
- Tiêu đề cột buổi: `7 thg 1 2026 7.00AM …`.
- Dòng tiêu đề của file điểm danh = dòng đầu tiên có ô đọc được thành giờ buổi. MUST NOT lấy "dòng ngay trên ô trạng thái đầu tiên": em đứng đầu danh sách có thể chưa có điểm danh buổi nào (`?`). Buổi mà cả lớp `?` vẫn là 1 cột buổi. Tick "Include remarks" → tiêu đề buổi gộp 2 cột, đọc ra lặp nhãn ở cột ghi chú.
- File điểm danh mặc định chỉ có buổi đã điểm danh. Buổi trong sao lưu mà file không có: chưa học lúc sao lưu → chỉ ghi "Thông tin"; đã học → "Cần xem", nêu rõ ngày giờ từng buổi.

**Kiểm thử:** `docs/du-lieu/HK2_2025/tep-giang-vien/` là file tiếng Việt xuất từ Moodle 4.1.22+; fixture diễn tập (Moodle 5.3, tiếng Anh, dữ liệu giả) `tests/fixtures/ghep-4-file/` + đáp án rút gọn `ket-qua-mong-doi.json`; `tests/unit/data-import/teacher-files-{merge,parsers,same-course}.test.ts`, nạp qua `COURSE_DATASET` ở `tests/integration/merge-teacher-files.test.ts`.

Thiết kế ban đầu — Vào: thư mục 4 file của 1 khóa (sao lưu `.mbz` không kèm sinh viên — đọc XML bên trong, không khôi phục vào Moodle; điểm danh `.xlsx`; sổ điểm `.xlsx`/`.ods`/`.csv`; nhật ký `.csv`/`.xlsx`; nhãn tiếng Việt và tiếng Anh). Ra: bộ dữ liệu chuẩn + **báo cáo kiểm tra chéo** (số sinh viên / buổi / bài khớp giữa các file; em có nhật ký mà không có trong điểm danh; file điểm danh thiếu ô mã; có gia hạn; ký hiệu lạ). Dữ liệu thật chỉ đặt ở `du-lieu-that/` (`.gitignore`), không lên repo.

### Lệnh chạy lại theo tuần (Phase 16)

Lệnh terminal trên học kỳ `isReplay` (`09`): `tuần k` · `tuần kế tiếp` (= `replayWeek + 1`) · `làm lại từ đầu` (chỉ học kỳ chạy lại; hỏi xác nhận, nhắc sao lưu). Mỗi tuần: (1) cắt bộ dữ liệu chuẩn tới `asOf` = hết tuần k theo bảng dưới; (2) nạp qua đường nạp 2 bước, người thực hiện `SYSTEM_REPLAY`, tự xác nhận khi tỷ lệ lỗi ≤ 10% (> 10% → dừng, in lỗi — như Moodle Tự động); (3) đánh giá cả học kỳ (`REPLAY_WEEK`, `11`); (4) in tóm tắt: số em mới bị báo, theo mức, theo luật; kiểm tra chất lượng theo khóa. Chạy lại cùng tuần: upsert không đổi + đánh giá idempotent → không trùng `Alert` / thông báo. Tuần sau chỉ thêm / cập nhật dòng (lượt trắc nghiệm đang làm ở tuần k được cập nhật thành đã nộp ở tuần sau).

| File | Dòng được nạp ở tuần k (`asOf` = hết tuần k) |
|---|---|
| `nhom`, `ky-hieu-diem-danh` | Toàn bộ (giới hạn "nhóm hiện tại" — `08`) |
| `ghi-danh` | `ghi_danh_luc ≤ asOf`, hoặc trống |
| `buoi-hoc` | `tao_luc ≤ asOf`, hoặc `tao_luc` trống (lịch tạo đủ từ đầu kỳ — giới hạn) |
| `bai` | `them_luc ≤ asOf`, hoặc trống |
| `han-rieng` | `dat_luc ≤ asOf`, hoặc trống (coi như đặt trước hạn chung) |
| `diem-danh-buoi` | Buổi có `bat_dau ≤ asOf` VÀ (`ghi_luc ≤ asOf` hoặc trống) |
| `luot-trac-nghiem` | `bat_dau ≤ asOf`; `nop_luc > asOf` → nạp như đang làm (không có lúc nộp) |
| `nop-bai` | `nop_lan_dau` (trống thì `sua_lan_cuoi`) `≤ asOf`; `sua_lan_cuoi > asOf` → bỏ cột này |
| `diem-bai` | `cham_luc ≤ asOf`; `cham_luc` trống → KHÔNG nạp (`08`) |
| `tai-lieu` | `dang_luc ≤ asOf` |
| `mo-tai-lieu` | `mo_lan_dau ≤ asOf` |
| `truy-cap-ngay` | `ngay ≤` ngày của `asOf` |
| `lop-hoc-phan` | Nhật ký phủ tới `min(thật, asOf)`; số bài cả học kỳ giữ nguyên (`08` giới hạn) |

**Cách chạy + quyết định khi cài** (2026-12-20; người dùng chốt: ký hiệu tự nhận, email 2 lớp, tạo học kỳ bằng lệnh; còn lại agent chốt theo đặc tả):

`npm run chay-lai -- [<thư mục bộ dữ liệu> …] --hoc-ky CL2_2026 (--tuan <k> | --tuan-ke-tiep | --lam-lai) [--tao --bat-dau YYYY-MM-DD --ket-thuc YYYY-MM-DD] [--ky-hieu "<mã lớp>:<ký hiệu>=<P|L|E|A>" …] [--co]` (`scripts/replay-weeks.ts`).
- Thư mục: 1 hoặc nhiều (VD mỗi lớp học phần 1 thư mục ra của `npm run ghep`); đọc mọi file `.csv` nhận ra tên chuẩn. Lưu vào `Term.replayDatasetRef`; lần sau không ghi thư mục → dùng thư mục đã lưu.
- Mỗi tuần nạp **cộng dồn**: mọi dòng tới hết tuần k (không chỉ phần mới) → chạy lại tuần cũ không đổi gì, dòng tuần trước được cập nhật (lượt đang làm → đã nộp). File cùng tên chuẩn của mọi lớp học phần gộp thành 1 file (cột `ma_lop_hoc_phan`) → 1 lô / tuần (quá 50.000 dòng thì chia lô theo lớp học phần). Cột `hoc_ky` ghi lại = mã học kỳ chạy lại.
- Checksum lô gắn id lô (như lô Moodle — lô của lệnh không bị chặn "file đã nạp"). Bộ file của tuần y hệt bộ file của lô gần nhất đã nạp (tuần nghỉ không có dữ liệu mới, chạy lại cùng tuần) → bỏ qua bước nạp, chỉ đánh giá lại.
- Nạp + đánh giá chạy NGAY trong tiến trình lệnh (không cần worker; worker chỉ để gửi thư ra MailHog). Lỗi > 10% dòng → hủy lô, dừng, in lỗi.
- **Ký hiệu điểm danh** (người dùng chốt): lệnh tự xác nhận ký hiệu đoán được (cột `trang_thai`, mô tả, ký hiệu quen — như màn xem trước), người xác nhận `SYSTEM_REPLAY`, in bảng ghép + Audit Log `ATTENDANCE_STATUS_MAP_CONFIRMED`; ký hiệu không đoán được → dừng, thêm `--ky-hieu` rồi chạy lại.
- **Nhảy tuần** (k > tuần đã chạy + 1): chạy lần lượt mọi tuần còn thiếu (mỗi tuần 1 lần đánh giá — dữ liệu cho học máy). **Lùi tuần** (k < tuần đã chạy): từ chối, phải `--lam-lai` (DB đã có dữ liệu sau tuần k). k = tuần đã chạy: chạy lại (idempotent). k quá tuần cuối của học kỳ → từ chối.
- `--lam-lai`: in số dòng sẽ xóa, hỏi gõ lại mã học kỳ (hoặc `--co` để không hỏi — dùng cho script), nhắc sao lưu (`npm run backup`) trước.
- Tóm tắt mỗi tuần: `asOf`, số dòng nạp theo file, số sinh viên được đánh giá, số em lần đầu bị báo tuần này, cảnh báo đang mở theo mức, dấu hiệu theo luật, chưa đủ dữ liệu, cảnh báo dữ liệu (`dataWarnings`).
- Bảng cắt, thêm 1 điều (agent chốt): `nhom` bỏ dòng của em có `ghi_danh_luc > asOf` (em chưa vào khóa thì chưa có `Enrollment`); `lop-hoc-phan`: `sao_luu_luc`, `xuat_*_luc`, `nhat_ky_toi` cắt về `≤ asOf`, nhật ký chưa bắt đầu (`nhat_ky_tu > asOf`) → để trống cả 2.

Kiểm thử bắt buộc (Phase 16 DoD): sau lệnh tuần k, DB của học kỳ chạy lại KHÔNG có dòng phát sinh sau `asOf` tuần k; chạy lại cùng tuần không tạo cảnh báo / thông báo trùng.

### Câu hỏi mở

- ~~#8~~ chốt 2026-12-20: KHÔNG tính buổi / bài / tài liệu trước ngày ghi danh (`ghi-danh.csv` → `Enrollment.enrolledAt`, `08`). ~~Loại nhập~~ chốt 2026-12-20: `COURSE_DATASET`.
- ~~Đầu Phase 15: Python hay TypeScript~~ chốt 2026-12-20: TypeScript.

