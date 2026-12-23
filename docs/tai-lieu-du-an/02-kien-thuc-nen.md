# 2. Kiến thức nền

[← Chương 1](01-tong-quan.md) · [Mục lục](README.md) · [Chương 3 →](03-du-lieu.md)

Chương này là từ điển. Đọc lướt một lần, sau đó quay lại tra khi gặp từ lạ.

## 2.1. Từ ngữ ở trường

| Từ | Nghĩa | Ví dụ |
|---|---|---|
| **MSSV** | Mã số sinh viên = mã lớp sinh hoạt + 3 số | `KTPM2411911` |
| **Lớp sinh hoạt** | Lớp hành chính, ở cùng nhau suốt khóa, có 1 cố vấn học tập | `KTPM2411` (ngành Kỹ thuật phần mềm, khóa 2024, lớp 11) |
| **Học phần** | Một môn học | Hệ điều hành, mã `0101000891` |
| **Lớp học phần** | Một lớp mở ra để dạy môn đó trong một học kỳ. Sinh viên nhiều lớp sinh hoạt có thể học chung | `010100089102` = mã học phần + 2 số thứ tự lớp |
| **Cố vấn học tập (CVHT)** | Giảng viên phụ trách một **lớp sinh hoạt** | GV001 phụ trách KTPM2411 |
| **Giảng viên học phần** | Người dạy một **lớp học phần** | Có thể không phải cố vấn |
| **Học kỳ** | Một năm học có 3 học kỳ chính. Mã ghi năm bắt đầu năm học | `HK2_2025` = học kỳ 2, năm học 2025–2026 |
| **Quy chế 336** | Quy chế đào tạo của trường. Điều 7: vắng quá 20% số giờ của học phần thì bị cấm thi | Căn cứ của luật `ATT-01` |

> **Dễ nhầm nhất: lớp sinh hoạt và lớp học phần.** Dữ liệu đến theo **lớp học phần** (vì Moodle tổ chức theo môn). Cảnh báo gửi theo **lớp sinh hoạt** (vì cố vấn phụ trách lớp sinh hoạt). Hệ thống là cầu nối giữa hai kiểu lớp này.

Việc bỏ 2 số cuối của mã lớp học phần để ra mã học phần là quy ước nhóm giả định từ dữ liệu của trường, chưa được trường xác nhận.

## 2.2. Từ ngữ về Moodle

**Moodle** là phần mềm học trực tuyến mã nguồn mở, trường đang dùng. Trong tài liệu còn gọi là **EL** (e-learning) hoặc **LMS** (hệ thống quản lý học tập).

| Từ | Nghĩa |
|---|---|
| **Khóa học** (course) | Trang của một lớp học phần trên Moodle |
| **Nộp bài** (Assignment) | Bài có hạn nộp, sinh viên nộp file hoặc nội dung |
| **Trắc nghiệm** (Quiz) | Bài làm trực tiếp trên Moodle, có giờ bắt đầu, giờ nộp, điểm |
| **Điểm danh** (Attendance) | Phần mở rộng cho Moodle, ghi `P` / `L` / `E` / `A` từng buổi |
| **Nhật ký khóa** (Logs) | Danh sách mọi thao tác trong khóa: ai, lúc nào, bấm gì |
| **Sao lưu khóa** (`.mbz`) | File đóng gói cấu trúc khóa: bài nào, hạn nào, lịch buổi nào |
| **Ghi danh** (enrol) | Sinh viên được thêm vào khóa học |

Bốn ký hiệu điểm danh cần thuộc:

| Ký hiệu | Tiếng Anh | Nghĩa |
|---|---|---|
| `P` | Present | Có mặt |
| `L` | Late | Đi trễ |
| `E` | Excused | Vắng có phép |
| `A` | Absent | Vắng không phép |

## 2.3. Từ ngữ của hệ thống

| Từ | Nghĩa | Hình dung |
|---|---|---|
| **Luật** | Một điều kiện "nếu … thì …" có ngưỡng rõ ràng | "Nếu vắng quá 20% số buổi thì Rất cao" |
| **Dấu hiệu** | Một lần một luật đúng với một sinh viên ở một môn | Một triệu chứng |
| **Cảnh báo** | Hồ sơ gộp mọi dấu hiệu của một sinh viên trong một học kỳ | Bệnh án, gồm nhiều triệu chứng |
| **Mức** | Độ nặng: Thấp < Trung bình < Cao < Rất cao. Mức cảnh báo = mức nặng nhất trong các dấu hiệu | |
| **Điểm ưu tiên** | Số từ 0 đến 1 để xếp ai cần xem trước. **Không** quyết định có cảnh báo hay không | Số thứ tự khám bệnh |
| **Can thiệp** | Việc cố vấn đã làm: gọi điện, gặp, gửi email | |
| **Lần đánh giá** | Một lần hệ thống chạy hết 14 luật cho cả học kỳ | Một đợt khám |
| **Tính đến ngày** (`asOf`) | Lần đánh giá chỉ dùng dữ liệu tới hết ngày này | Xem lại ảnh chụp cũ, không biết chuyện sau đó |
| **Đợt nhập** | Một lần đưa dữ liệu vào hệ thống | |
| **Học kỳ chạy lại** | Bản sao học kỳ dùng riêng cho nghiên cứu, dữ liệu mở dần từng tuần. Mã bắt đầu bằng `CL` | Tua lại cuốn phim từng đoạn |
| **Dữ liệu mô phỏng** | Dữ liệu do chương trình sinh ra, không có người thật | |

Tên trên màn hình và tên trong code khác nhau. Bảng tra nhanh:

| Trên màn hình | Trong code và cơ sở dữ liệu |
|---|---|
| Dấu hiệu | `RuleTrigger` |
| Cảnh báo sớm | `Alert` |
| Can thiệp | `Intervention` |
| Điểm ưu tiên | `RiskScore`, `RiskScoreLog` |
| Lần đánh giá | `EvaluationRun` |
| Đợt nhập | `ImportBatch` (tài liệu kỹ thuật gọi là "lô") |
| Thấp / Trung bình / Cao / Rất cao | `LOW` / `MEDIUM` / `HIGH` / `CRITICAL` |
| Lượt đăng ký một môn của một em | `Enrollment` |

## 2.4. Công nghệ, giải thích bằng ví dụ đời thường

Hãy hình dung hệ thống là một **phòng khám**.

| Công nghệ | Vai trò trong hệ thống | Trong phòng khám là |
|---|---|---|
| **Trình duyệt** | Nơi người dùng xem và bấm | Quầy tiếp tân |
| **Next.js** | Phần mềm web chính: vẽ màn hình và xử lý yêu cầu | Bác sĩ trực ở quầy |
| **PostgreSQL** | Cơ sở dữ liệu, lưu mọi thứ lâu dài theo bảng | Tủ hồ sơ |
| **Worker** | Chương trình chạy ngầm, làm việc nặng như chạy luật | Phòng xét nghiệm phía sau |
| **Redis + BullMQ** | Hàng đợi việc giao cho worker | Khay phiếu xét nghiệm chờ làm |
| **MinIO** | Kho giữ file gốc đã tải lên | Kho lưu giấy tờ gốc |
| **MailHog** | Hộp thư giả: giữ mọi email lại, không gửi ra ngoài thật | Hộp thư nháp |
| **Docker** | Đóng gói các phần trên để máy nào cũng chạy giống nhau | Phòng khám di động dựng sẵn trong container |
| **TypeScript** | Ngôn ngữ lập trình của dự án (JavaScript có kiểu dữ liệu) | |
| **TypeORM** | Cầu nối giữa code TypeScript và bảng trong PostgreSQL | Người lấy hồ sơ từ tủ |
| **Git và GitHub** | Lưu lịch sử thay đổi code, làm chung nhiều người | Sổ ghi ai sửa hồ sơ gì, lúc nào |
| **Migration** | File mô tả thay đổi cấu trúc bảng, chạy theo thứ tự | Biên bản đóng thêm ngăn tủ |
| **Test** | Đoạn code tự kiểm tra code khác có đúng không | Kiểm định máy đo |

Vì sao cần worker riêng? Chạy 14 luật cho cả trường mất hàng chục giây. Nếu web tự làm thì người bấm nút phải ngồi chờ màn hình đứng. Giao cho worker thì web trả lời ngay "đang chạy", worker làm xong sẽ báo.

## 2.5. Kiểm tra lại

Nếu trả lời được các câu sau là bạn đã đủ nền để đọc tiếp:

1. Một sinh viên học 3 môn, bị 5 dấu hiệu. Cố vấn thấy mấy cảnh báo?
2. Vì sao cùng một lớp học phần mà cảnh báo lại gửi cho nhiều cố vấn khác nhau?
3. Điểm ưu tiên cao có tự tạo ra cảnh báo không?

<details>
<summary>Đáp án</summary>

1. Một. Mọi dấu hiệu của một em trong một học kỳ gộp vào một cảnh báo.
2. Vì lớp học phần có sinh viên từ nhiều lớp sinh hoạt, mỗi lớp sinh hoạt có cố vấn riêng.
3. Không. Chỉ luật mới tạo ra cảnh báo. Điểm ưu tiên chỉ để sắp xếp.

</details>

[← Chương 1](01-tong-quan.md) · [Mục lục](README.md) · [Chương 3: Dữ liệu →](03-du-lieu.md)
