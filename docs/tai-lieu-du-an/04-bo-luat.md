# 4. Bộ 14 luật

[← Chương 3](03-du-lieu.md) · [Mục lục](README.md) · [Chương 5 →](05-chuc-nang.md)

Đây là trái tim của hệ thống. Đọc kỹ chương này nhất.

## 4.1. Một luật trông như thế nào

> **Nếu** số buổi vắng vượt quá 20% tổng số buổi **thì** báo mức Rất cao, kèm câu "đã vượt ngưỡng cấm thi theo quy chế".

Mỗi luật có: mã (`ATT-01`), tên, điều kiện có ngưỡng, mức, và **câu gợi ý** cho cố vấn. Ngưỡng không viết cứng trong code. Quản trị viên đổi được trên màn hình **Cấu hình luật**, mỗi lần đổi tạo một phiên bản mới, phiên bản cũ vẫn giữ để tra lại.

## 4.2. Bốn mức

| Mức | Màu | Ý nghĩa |
|---|---|---|
| Thấp | Xám | Để ý thêm. Chỉ hiện trong ứng dụng, không gửi email |
| Trung bình | Vàng | Nên hỏi thăm |
| Cao | Cam | Cần liên hệ sớm |
| Rất cao | Đỏ | **Chỉ dành cho trường hợp đã vượt ngưỡng quy chế** (vắng quá 20%) |

## 4.3. Các chữ viết tắt

Tính cho **một sinh viên trong một môn**, tới một ngày nhất định:

| Chữ | Là gì |
|---|---|
| **T** | Tổng số buổi của cả học kỳ |
| **H** | Số buổi đã học và có điểm danh dùng được |
| **V** | Số buổi vắng (tính cả có phép và không phép) |
| **D** | Số bài đã đến hạn |
| **B** | Số bài đã đến hạn mà chưa nộp ("bỏ bài") |
| **K** | Số buổi đã qua kể từ lần cuối em học gì đó trên Moodle |

## 4.4. Danh sách 14 luật

### Nhóm điểm danh

| Mã | Tên | Báo khi | Mức |
|---|---|---|---|
| `ATT-01` | Vắng gần ngưỡng cấm thi | V ≥ 10% của T / ≥ 15% / **> 20%** | Trung bình / Cao / Rất cao |
| `ATT-03` 🧪 | Đi trễ nhiều | Trễ từ 3 buổi | Thấp |
| `ATT-04` | Vắng liên tiếp | Đang vắng 2 buổi liền / từ 3 buổi liền | Trung bình / Cao |
| `ATT-05` | Nhịp vắng (dự báo) | Đã học từ 5 buổi, vắng từ 2, và nếu giữ nhịp này thì cuối kỳ vượt 20% | Cao |

### Nhóm bài

| Mã | Tên | Báo khi | Mức |
|---|---|---|---|
| `LMS-02` | Điểm bài thấp | Trung bình 3 bài có điểm gần nhất dưới 50% | Trung bình |
| `LMS-04` | Nộp trễ nhiều | Từ 2 bài nộp trễ và chiếm từ 30% số bài đã nộp | Thấp |
| `LMS-05` | Bỏ bài | Bỏ từ 2 bài và ≥ 20% / từ 3 bài và ≥ 40% số bài đến hạn | Trung bình / Cao |
| `LMS-06` | Bỏ bài liên tiếp | 2 bài gần nhất liền nhau / từ 3 bài | Trung bình / Cao |
| `LMS-07` 🧪 | Nộp sát giờ chót | Từ 60% số bài nộp trong 2 giờ cuối (cần từ 4 bài) | Thấp |
| `LMS-08` 🧪 | Làm trắc nghiệm quá nhanh | Từ 2 bài làm nhanh hơn 25% thời gian ở giữa của lớp | Thấp |

### Nhóm truy cập

| Mã | Tên | Báo khi | Mức |
|---|---|---|---|
| `ENG-01` | Không có hoạt động học | Đã qua 2 buổi / từ 3 buổi mà không học gì trên Moodle | Trung bình / Cao |
| `ENG-02` | Hoạt động học giảm mạnh | Số ngày học 2 tuần gần đây dưới một nửa mức trước đó **của chính em** | Trung bình |
| `ENG-03` 🧪 | Không xem tài liệu | Mới mở dưới 30% tài liệu (cần từ 3 tài liệu) | Thấp |

### Nhóm kết hợp

| Mã | Tên | Báo khi | Mức |
|---|---|---|---|
| `COMB-01` | Nhiều nguồn cùng xấu | Có dấu hiệu từ Trung bình trở lên ở ít nhất 2 trong 3 nhóm trên | Cao |

🧪 = **luật thử nghiệm**: luôn ở mức Thấp, không đưa vào email gửi sinh viên, không tính vào `COMB-01`. Các luật này cần dữ liệu thật mới biết có ích hay không.

Mã luật không liên tục (không có `ATT-02`, `LMS-01`, `LMS-03`) vì đó là mã của luật cũ đã bỏ. Nhóm quy định **một mã chỉ mang một nghĩa suốt đời**, không dùng lại mã cũ cho luật mới.

> **"Hoạt động học" không gồm việc mở trang khóa và bấm điểm danh.** Em nào đi học cũng phải mở trang khóa để bấm `P`. Nếu tính cả việc đó thì luật truy cập sẽ trùng với luật vắng học. Chỉ tính mở tài liệu, làm hoặc xem bài, tham gia diễn đàn.

## 4.5. Tính tay một trường hợp

Lấy lại `KTPM2411911` ở chương 1, môn Hệ điều hành, T = 15 buổi. Điểm danh của em trong file dữ liệu:

| Ngày | 06/01 | 13/01 | 20/01 | 27/01 | 03/02 | 24/02 | 03/03 | 10/03 | 17/03 | 24/03 | 31/03 | 07/04 | 14/04 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Ký hiệu | P | P | **E** | P | **A** | **A** | (A) | P | L | P | **E** | trống | P |

- Ngày 03/03 **cả 70 em đều `A`**: giảng viên quên mở điểm danh. Đây là buổi nghi lỗi, không tính vắng.
- Ngày 07/04 không có điểm danh: buổi bỏ sót, không tính vắng.
- Hai buổi này vẫn nằm trong tổng 15 buổi.

**Hết tuần 6 (15/02):** đã học 5 buổi, vắng 2 (20/01, 03/02).

- `ATT-01`: 2 / 15 = 13,3%. Lớn hơn 10%, nhỏ hơn 15% → **Trung bình**.
- `ATT-05`: vắng 2 trong 5 buổi đã học = 40%. Còn 10 buổi, giữ nhịp này thì cuối kỳ vắng khoảng 2 + 10 × 40% = 6 buổi, tức 6/15 = 40%, vượt 20% → **Cao**.

**Hết tuần 8 (01/03):** vắng 3 (thêm 24/02).

- `ATT-01`: 3 / 15 = 20%. Đúng 20% là **Cao**, vì quy chế nói "vượt quá 20%", đúng bằng thì chưa vượt.
- `ATT-04`: hai buổi gần nhất 03/02 và 24/02 vắng liền nhau → **Trung bình**. Đến 10/03 em đi học lại thì dấu hiệu này hết.

**Hết tuần 15 (19/04):** vắng 4 (thêm 31/03), có 11 bài đến hạn, bỏ 3.

- `ATT-01`: 4 / 15 = 26,7% → **Rất cao**.
- `ATT-05`: không xét nữa, vì đã vượt rồi thì dự báo không còn ý nghĩa.
- `LMS-05`: 3 / 11 = 27,3%, bỏ từ 2 bài và trên 20% → **Trung bình**.
- `COMB-01`: điểm danh xấu và bài xấu, tức 2 nhóm → **Cao**.
- Mức cảnh báo của em = mức nặng nhất = **Rất cao**.

Tự kiểm tra với các em khác bằng file [`bang-doi-chieu.csv`](../du-lieu/HK2_2025/bang-doi-chieu.csv): file này ghi sẵn T, H, V, D, B, K và kết quả của nhiều sinh viên.

## 4.6. Điểm ưu tiên

Cố vấn có thể nhận nhiều cảnh báo cùng mức. Điểm ưu tiên (0 đến 1) giúp xếp ai cần xem trước.

| Nhóm | Trọng số | Cách tính |
|---|---:|---|
| Điểm danh | 0,4 | Tỷ lệ vắng chia cho 20%, tối đa 1 |
| Bài | 0,4 | Tỷ lệ bài bỏ |
| Truy cập | 0,2 | K chia cho 3, tối đa 1 |

Ví dụ `KTPM2411911` tuần 15: điểm danh = 26,7% / 20% → lấy tối đa 1. Bài = 3/11 = 0,273. Truy cập = 0 (vừa học gần đây). Điểm = 0,4 × 1 + 0,4 × 0,273 + 0,2 × 0 = **0,51**.

Nhóm nào thiếu dữ liệu thì bỏ khỏi phép tính, chia lại trọng số cho các nhóm còn lại. Trọng số hiện nay do nhóm chọn tạm; cuối đề tài sẽ thử thay bằng trọng số do học máy tìm ra (chương 7).

**Nhắc lại:** điểm ưu tiên không tạo ra cảnh báo và không hiện cho sinh viên.

## 4.7. Từ dấu hiệu đến cảnh báo

- Mỗi sinh viên có **tối đa một cảnh báo đang mở** trong một học kỳ. Dấu hiệu mới được gộp vào đó.
- Mức tăng thì cố vấn được báo lại. Mức không đổi thì không làm phiền.
- Hết dấu hiệu thì cảnh báo **không tự đóng**, chỉ ghi "lần đánh giá gần nhất không còn dấu hiệu". Con người quyết định đóng.
- Cảnh báo đã đóng mà em xấu hơn thì **tự mở lại**.

Vì cảnh báo không tự đóng nên số cảnh báo đang mở thường lớn hơn số em đang có dấu hiệu. Ví dụ sau tuần 15, màn hình có 220 cảnh báo đang mở, trong khi đúng thời điểm đó có 208 em mang dấu hiệu. Cả hai số đều đúng.

## 4.8. Không nhìn trước tương lai

Khi đánh giá "tính đến 15/02", hệ thống chỉ dùng dữ liệu phát sinh tới hết ngày 15/02, dù trong máy đã có dữ liệu cả học kỳ. Bài nộp ngày 16/02 coi như chưa nộp.

Quy tắc này quan trọng cho nghiên cứu. Nếu lỡ dùng dữ liệu tương lai thì "báo sớm" chỉ là nói lại chuyện đã rồi. Có test riêng: thêm dữ liệu tương lai vào, kết quả phải không đổi.

## 4.9. Căn cứ của ngưỡng, nói thật

| Ngưỡng | Căn cứ |
|---|---|
| Vắng quá 20% | Quy chế 336, Điều 7 khoản 2 điểm d |
| **Tất cả ngưỡng còn lại** | Nhóm đề xuất, **chưa được kiểm chứng trên dữ liệu thật** |

Không được nói "các ngưỡng này đã được chứng minh". Việc kiểm chứng và chỉnh ngưỡng chính là nội dung nghiên cứu.

Hiện bộ luật **báo khá rộng**: ở tuần 15 của dữ liệu mô phỏng có 208/326 em (64%) mang dấu hiệu, trong khi chỉ khoảng 30–35% em thật sự gặp vấn đề cuối kỳ. Nhóm đã biết điều này và cố ý không chỉnh cho đẹp số trên dữ liệu giả.

## 4.10. Giới hạn cần biết

- Môn thực hành theo quy chế phải tham gia 100%, nhưng luật đang dùng chung 20%.
- Bài nộp giấy, tài liệu gửi qua Zalo thì hệ thống không thấy.
- Sinh viên rút môn: hệ thống không tự biết, quản trị viên phải đánh dấu tay.
- Giảng viên đổi hạn nộp giữa kỳ: khi chạy lại từ file cuối kỳ chỉ thấy hạn sau cùng.

Danh sách đầy đủ và định nghĩa chính xác từng luật: [docs/rules/08](../rules/08-business-rules-catalog.md).

[← Chương 3](03-du-lieu.md) · [Mục lục](README.md) · [Chương 5: Chức năng và màn hình →](05-chuc-nang.md)
