# 1. Tổng quan

[← Mục lục](README.md) · [Chương 2 →](02-kien-thuc-nen.md)

## 1.1. Vấn đề cần giải quyết

Một sinh viên rớt môn thường không rớt đột ngột. Trước đó vài tuần đã có dấu hiệu: vắng vài buổi, bỏ vài bài, lâu không mở tài liệu. Những dấu hiệu này đều có trên Moodle, nhưng nằm rải rác ở nhiều lớp học phần. Cố vấn học tập phụ trách mấy chục sinh viên, không ai ngồi mở từng lớp để dò. Đến khi biết thì sinh viên đã vượt ngưỡng cấm thi.

**CTUT-EWARS** đọc các dấu hiệu đó thay con người, rồi báo cho cố vấn học tập biết **em nào cần quan tâm, vì sao, và nên làm gì**, khi vẫn còn kịp giúp.

Tên đầy đủ: *Early Warning Academic Risk System*, hệ thống cảnh báo sớm rủi ro học tập, làm cho Trường Đại học Kỹ thuật - Công nghệ Cần Thơ (CTUT).

## 1.2. Một ví dụ xuyên suốt

Sinh viên `KTPM2411911` (nhân vật giả trong dữ liệu mô phỏng) học môn Hệ điều hành, cả kỳ 15 buổi. Hệ thống nhìn thấy em này theo từng thời điểm như sau:

| Hết tuần | Chuyện đã xảy ra | Hệ thống nói gì |
|---|---|---|
| 4 (01/02) | Vắng 1 buổi (có phép) | Chưa có gì |
| 5 (08/02) | Vắng 2/15 buổi | **Cao**: mới học 5 buổi mà vắng 2, giữ nhịp này thì cuối kỳ sẽ vượt ngưỡng cấm thi |
| 8 (01/03) | Vắng 3/15 buổi, 2 buổi gần nhất vắng liền nhau | **Cao**: không còn được vắng thêm buổi nào |
| 10 (15/03) | Bỏ thêm 2 bài liên tiếp | **Cao**: xấu ở cả điểm danh lẫn bài |
| 13 (05/04) | Vắng 4/15 buổi = 26,7% | **Rất cao**: đã vượt ngưỡng cấm thi 20% |

Từ tuần 5 tới tuần 13 là **8 tuần** để cố vấn gọi điện, hẹn gặp, tìm hiểu lý do. Khoảng thời gian đó chính là giá trị của hệ thống. Chương 4 sẽ tính lại từng con số trong bảng này.

## 1.3. Ai dùng hệ thống

| Vai trò | Là ai | Làm gì trên hệ thống |
|---|---|---|
| **Quản trị viên** (Admin) | Người vận hành ở khoa hoặc phòng | Đưa dữ liệu vào, chỉnh ngưỡng luật, bấm chạy đánh giá, theo dõi chung. Chỉ được **xem** cảnh báo, không xử lý |
| **Cố vấn học tập** (CVHT) | Giảng viên phụ trách một lớp sinh hoạt | Nhận cảnh báo của sinh viên lớp mình, xác nhận, liên hệ, ghi lại đã giúp gì |
| **Sinh viên** | Người học | Xem tình hình học tập của chính mình |

Cố vấn chỉ thấy sinh viên lớp mình. Sinh viên chỉ thấy bản thân mình. Luật này được kiểm tra trên máy chủ, không phải chỉ giấu nút trên màn hình.

## 1.4. Dữ liệu đi như thế nào

```mermaid
flowchart LR
    A[Sinh viên học trên Moodle<br/>điểm danh, nộp bài, mở tài liệu] --> B[Dữ liệu lớp học phần<br/>14 file bảng]
    B --> C[(Cơ sở dữ liệu)]
    C --> D[14 luật chạy]
    D --> E[Dấu hiệu]
    E --> F[1 cảnh báo cho<br/>mỗi sinh viên]
    F --> G[Cố vấn học tập<br/>xác nhận và hỗ trợ]
    G --> H[Sinh viên xem,<br/>nhận email]
```

Đọc từ trái sang phải:

1. Sinh viên học bình thường trên Moodle. Moodle tự ghi lại mọi thao tác.
2. Hệ thống lấy dữ liệu đó về, bằng 4 file giảng viên tải hoặc đồng bộ thẳng từ Moodle (chương 3).
3. 14 luật kiểm tra từng sinh viên trong từng môn. Luật nào đúng thì sinh ra một **dấu hiệu** (chương 4).
4. Các dấu hiệu của cùng một em gộp lại thành **một cảnh báo**, để cố vấn không bị ngập trong thông báo.
5. Cố vấn xử lý (chương 5).

## 1.5. Hệ thống làm gì và không làm gì

| Có làm | Không bao giờ làm |
|---|---|
| Phát hiện dấu hiệu từ dữ liệu Moodle | Cấm thi, chấm rớt, xử lý học vụ |
| Tạo cảnh báo và báo cho cố vấn | Tự gửi email cảnh báo cho sinh viên |
| Cho cố vấn ghi lại việc đã hỗ trợ | Sửa tình trạng học vụ chính thức của sinh viên |
| Giải thích vì sao em đó bị cảnh báo | Kết luận sinh viên "yếu kém" |

Sinh viên chỉ nhận email khi **cố vấn chủ động bấm gửi**. Mọi cảnh báo đều ghi câu "mang tính tham khảo, không phải quyết định học vụ chính thức".

Đây là ranh giới cố định của dự án. Nếu bạn có ý tưởng tính năng mới mà vượt ranh giới này thì phải bàn cả nhóm trước.

## 1.6. Dự án có hai chặng

| | Chặng 1: Đồ án 3 | Chặng 2: Nghiên cứu khoa học (đang làm) |
|---|---|---|
| Mục tiêu | Làm ra phần mềm chạy được | Trả lời câu hỏi: **luật do người viết và học máy, cách nào báo sớm tốt hơn, kết hợp thì sao?** |
| Bộ luật | 12 luật, có dùng điểm học lực | 14 luật, **chỉ dùng tương tác trên Moodle** |
| Điểm danh | Tính theo tiết | Tính theo buổi |
| Dữ liệu | Mô phỏng | Mô phỏng (hiện nay), sau đó là dữ liệu thật thu ở học kỳ 2 năm học 2026–2027 |
| Ở đâu trong repo | Mốc `v1-do-an-3` | Code hiện tại |

Vì có hai chặng nên trong vài tài liệu cũ bạn sẽ gặp "12 luật", "bộ luật 2", "điểm danh theo tiết", "học lực". **Đó là chuyện của chặng 1, không còn trong hệ thống.** Hai báo cáo Word và kịch bản thuyết trình trong `docs/bao-cao/` cũng viết theo chặng 1.

## 1.7. Tóm tắt chương

- Hệ thống đọc dữ liệu Moodle, dùng 14 luật tìm sinh viên cần hỗ trợ, báo cho cố vấn học tập.
- Có 3 vai trò: quản trị viên, cố vấn học tập, sinh viên.
- Cảnh báo chỉ để tham khảo, con người quyết định.
- Phần mềm đã chạy được. Việc chính của nhóm bây giờ là phần nghiên cứu.

[← Mục lục](README.md) · [Chương 2: Kiến thức nền →](02-kien-thuc-nen.md)
