# 5. Chức năng và màn hình

[← Chương 4](04-bo-luat.md) · [Mục lục](README.md) · [Chương 6 →](06-kien-truc.md)

Nên mở hệ thống trên máy và làm theo. Cách đăng nhập từng vai ở [Hướng dẫn cài đặt, bước 7](../huong-dan-cai-dat.md#bước-7-đăng-nhập).

## 5.1. Quản trị viên

Menu bên trái xếp đúng theo thứ tự công việc:

| Nhóm | Màn hình | Để làm gì |
|---|---|---|
| Tổng hợp | **Bắt đầu** | Hướng dẫn từng bước vận hành, tự đánh dấu bước nào đã xong |
| | **Tổng quan** | Bao nhiêu cảnh báo, ai đã xử lý, môn nào nhiều em gặp khó |
| Dữ liệu nền | **Tài khoản** | Duyệt cố vấn mới đăng ký, khóa tài khoản |
| | **Học kỳ** | Tạo học kỳ, chọn học kỳ hiện tại, chốt học kỳ |
| | **Khoa và lớp sinh hoạt** | Tạo lớp, gán cố vấn cho lớp |
| | **Sinh viên** | Tra cứu sinh viên |
| Hằng tuần | **Nhập dữ liệu** | Tải file lên, xem trước, xác nhận |
| | **Kết nối Moodle** | Đặt quy tắc 1 lần, lớp học phần trên Moodle tự vào hệ thống; xem dữ liệu nào vừa đổi, của em nào, kéo theo cảnh báo gì |
| | **Chạy đánh giá** | Chạy 14 luật, xem kết quả từng lần |
| | **Cảnh báo sớm** | Xem mọi cảnh báo, chỉ đọc |
| Cấu hình và giám sát | **Cấu hình luật** | Xem và sửa ngưỡng |
| | **Nhật ký hệ thống** | Ai đã làm gì, lúc nào. Không sửa, không xóa được |

![Màn hình Tổng quan của quản trị viên](../screenshots/light-desktop-03-tong-quan.jpg)

### Đổi ngưỡng một luật

Luật ảnh hưởng tới nhiều sinh viên nên không cho đổi ngay lập tức:

1. Vào **Cấu hình luật**, chọn luật, sửa số, bấm **Lưu bản nháp**.
2. **Chạy thử**: hệ thống tính xem với ngưỡng mới thì thêm em nào, bớt em nào, mà chưa thay đổi gì thật.
3. Thấy hợp lý thì **Kích hoạt**. Không ổn thì bỏ bản nháp.

![Màn hình cấu hình luật ATT-01](../screenshots/light-desktop-07-cau-hinh-att-01.jpg)

## 5.2. Cố vấn học tập

| Màn hình | Để làm gì |
|---|---|
| **Tổng quan** | Tình hình lớp mình phụ trách |
| **Cảnh báo cần xử lý** | Danh sách việc phải làm, nặng nhất ở trên |
| **Sinh viên phụ trách** | Danh sách sinh viên, bấm vào xem hồ sơ |
| **Ma trận lớp** | Bảng sinh viên × môn học: nhìn một lần biết em nào xấu ở môn nào |
| **Thông báo** | Các lần được báo |

![Danh sách cảnh báo của cố vấn học tập](../screenshots/light-desktop-16-cvht-danh-sach.jpg)

Mỗi dòng trả lời ba câu hỏi: **ai**, **vì sao**, **làm gì tiếp**. Bấm vào dòng để mở chi tiết:

![Chi tiết một cảnh báo](../screenshots/light-desktop-17-cvht-chi-tiet.jpg)

### Vòng đời một cảnh báo

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Moi: luật phát hiện
    Moi: Mới
    DaXem: Đã xác nhận
    DangXuLy: Đang xử lý
    DaXong: Đã giải quyết
    BoQua: Đã bỏ qua
    MoLai: Mở lại
    Moi --> DaXem: xác nhận đã xem
    DaXem --> DangXuLy: ghi can thiệp hoặc gửi email
    DangXuLy --> DaXong: đánh dấu đã giải quyết
    Moi --> BoQua: báo sai, có ghi lý do
    DaXem --> BoQua
    DangXuLy --> BoQua
    DaXong --> MoLai: em có dấu hiệu mới hoặc nặng hơn
    BoQua --> MoLai: em có dấu hiệu mới hoặc nặng hơn
    MoLai --> DaXem: xác nhận lại
```

- Muốn "Đã giải quyết" thì phải ghi ít nhất một lần can thiệp.
- Muốn bỏ qua (báo sai) thì phải ghi lý do.
- Còn một trạng thái nữa là **Không còn hiệu lực**: dữ liệu gốc bị nhập sai và đã rút lại, hoặc cố vấn đánh dấu kèm lý do. Cảnh báo ở trạng thái này không mở lại.

### Email cho sinh viên

- Hệ thống **không bao giờ tự gửi**. Chỉ gửi khi cố vấn bấm.
- Khi cố vấn bấm **Xác nhận đã xem**, ô "Gửi email cho sinh viên khi xác nhận" được bật sẵn. Không muốn gửi thì bỏ chọn.
- Lời nhắn được viết sẵn theo dấu hiệu, cố vấn sửa được.
- Trong thư **không có** điểm ưu tiên, không có mức cảnh báo, không nhắc tới sinh viên khác.
- Khi chạy trên máy của bạn, mọi thư rơi vào hộp thư giả MailHog (http://localhost:8025). Không ai nhận được thư thật.

## 5.3. Sinh viên

Sinh viên thấy trang **Tình hình học tập của bạn**: số buổi vắng, số bài đã nộp, tài liệu đã mở theo từng môn, và nút liên hệ cố vấn.

![Trang của sinh viên](../screenshots/light-desktop-21-sinh-vien.jpg)

Có hai điều được cố ý thiết kế:

- Trang không dùng chữ "cảnh báo" hay "rủi ro" làm tiêu đề, để không gây hoang mang.
- Sinh viên chỉ thấy phần gợi ý cải thiện **sau khi cố vấn đã xác nhận**. Trước đó hệ thống có thể báo nhầm, cần con người xem trước.

## 5.4. Bài thực hành 15 phút

Làm tuần tự để thấy trọn một vòng. Cần đã nạp dữ liệu theo hướng dẫn cài đặt.

1. Đăng nhập **Quản trị viên** → **Tổng quan**. Tìm con số "Cảnh báo đang mở" (220) và số em mức Rất cao (49).
2. Vào **Cấu hình luật** → `ATT-01`. Đọc ba dòng ngưỡng, đối chiếu với chương 4.
3. Đăng xuất. Đăng nhập cố vấn **GV001** → **Ma trận lớp**. Tìm `KTPM2411911`, bấm vào ô màu.
4. Đọc các lý do, so với phần tính tay ở chương 4.
5. Vào **Cảnh báo cần xử lý**, tìm `KTPM2411903`, bấm **Xác nhận đã xem** (giữ nguyên ô gửi email).
6. Mở http://localhost:8025, đọc thư vừa gửi.
7. Quay lại cảnh báo đó, bấm **Ghi can thiệp**, chọn "Gọi điện", viết một câu.
8. Đăng xuất. Đăng nhập sinh viên của lớp **KTPM2411** (chính là `KTPM2411903`). Trang đã có thêm phần gợi ý.
9. Đăng nhập lại Quản trị viên → **Nhật ký hệ thống**. Mọi việc bạn vừa làm đều có ở đó.

Muốn đưa dữ liệu về như ban đầu:

```bash
npm run demo:reset -- --yes --evaluate=3
```

[← Chương 4](04-bo-luat.md) · [Mục lục](README.md) · [Chương 6: Kiến trúc và code →](06-kien-truc.md)
