# 3. Dữ liệu

[← Chương 2](02-kien-thuc-nen.md) · [Mục lục](README.md) · [Chương 4 →](04-bo-luat.md)

## 3.1. Hệ thống cần hai loại dữ liệu

| Loại | Gồm gì | Nhập khi nào |
|---|---|---|
| **Danh sách sinh viên** | MSSV, họ tên, email, lớp sinh hoạt | Đầu khóa, hoặc khi có sinh viên mới |
| **Dữ liệu lớp học phần** | Điểm danh, bài, truy cập của từng em trong một môn | Trong học kỳ, hoặc cuối kỳ với dữ liệu nghiên cứu |

**Phải nhập danh sách sinh viên trước.** Dòng dữ liệu có MSSV lạ sẽ bị báo lỗi, hệ thống không tự tạo sinh viên.

## 3.2. Ba nhóm dữ liệu học tập

Mọi luật đều dựa vào đúng ba nhóm này:

| Nhóm | Trả lời câu hỏi | Lấy từ đâu trên Moodle |
|---|---|---|
| **Điểm danh** | Em có đến lớp không? | Phần Điểm danh, từng buổi `P` / `L` / `E` / `A` |
| **Bài** | Em có làm bài không, đúng hạn không, điểm bao nhiêu? | Trắc nghiệm và Nộp bài |
| **Truy cập** | Em có mở tài liệu, có học trên Moodle không? | Nhật ký khóa |

**Không dùng** điểm thi, điểm học phần, điểm trung bình tích lũy. Đây là lựa chọn có chủ ý: điểm thi chỉ có khi đã muộn, còn tương tác trên Moodle có từ tuần đầu.

## 3.3. Hai đường đưa dữ liệu vào

```mermaid
flowchart TB
    subgraph A[Đường 1: giảng viên gửi file]
        A1[4 file tải từ Moodle] --> A2[Lệnh ghép<br/>npm run ghep]
    end
    subgraph B[Đường 2: đồng bộ thẳng]
        B1[Moodle của nhóm] --> B2[Trang Kết nối Moodle]
    end
    A2 --> C[Bộ dữ liệu 14 file<br/>cho mỗi lớp học phần]
    B2 --> C
    C --> D[Nhập vào hệ thống<br/>kiểm tra → xem trước → xác nhận]
    D --> E[(Cơ sở dữ liệu)]
```

Hai đường ra **cùng một kiểu dữ liệu**, vì dùng chung một bộ ghép. Test tự động so từng dòng của hai đường.

Vì sao cần cả hai? Nhóm không có quyền quản trị Moodle của trường, nên dữ liệu thật chỉ có thể lấy bằng **đường 1**. Đường 2 dùng cho Moodle do nhóm tự dựng, và để sau này trường muốn dùng thật thì đã có sẵn.

### Bốn file giảng viên tải

| File | Cho biết | Thiếu thì mất gì |
|---|---|---|
| Sao lưu khóa (`.mbz`, không kèm sinh viên) | Có những bài nào, hạn nào, lịch từng buổi, chia nhóm | Không biết hạn nộp |
| Điểm danh | Trạng thái từng em ở từng buổi, kèm MSSV | Không ghép được nhật ký với sinh viên |
| Sổ điểm | Điểm từng bài | Mất điểm bài |
| Nhật ký khóa | Mỗi thao tác: ai, lúc nào, làm gì | Không biết em nộp lúc nào, có học không |

Xem thử bốn file mẫu (mô phỏng) ở [`docs/du-lieu/HK2_2025/tep-giang-vien/010100089102`](../du-lieu/HK2_2025/tep-giang-vien/010100089102).

### Lệnh ghép làm gì

Mỗi file chỉ có một mảnh. Nhật ký biết "người dùng số 123 nộp bài lúc 20:12" nhưng không biết MSSV. File điểm danh có cả số 123 lẫn MSSV. File sao lưu biết hạn nộp. Lệnh ghép nối các mảnh lại, rồi:

- bỏ họ tên, email, địa chỉ IP, chỉ giữ MSSV;
- viết **báo cáo kiểm tra chéo**: số sinh viên, số buổi, số bài giữa các file có khớp nhau không.

Báo cáo mẫu: [`bao-cao-kiem-tra.md` của môn Hệ điều hành](../du-lieu/HK2_2025/bo-du-lieu/010100089102/bao-cao-kiem-tra.md).

### Mười bốn file sau khi ghép

| File | Mỗi dòng là |
|---|---|
| `lop-hoc-phan` | Thông tin chung của lớp học phần |
| `ghi-danh` | 1 sinh viên vào khóa lúc nào |
| `nhom` | 1 sinh viên thuộc nhóm nào (VD nhóm thực hành) |
| `buoi-hoc` | 1 buổi học |
| `ky-hieu-diem-danh` | 1 ký hiệu và nghĩa của nó |
| `diem-danh-buoi` | 1 sinh viên ở 1 buổi |
| `bai` | 1 bài, kèm hạn nộp |
| `han-rieng` | 1 hạn riêng cho nhóm hoặc cho 1 em |
| `luot-trac-nghiem` | 1 lượt làm trắc nghiệm |
| `nop-bai` | 1 bài đã nộp của 1 em |
| `diem-bai` | Điểm 1 bài của 1 em |
| `tai-lieu` | 1 tài liệu đăng trên khóa |
| `mo-tai-lieu` | Lần đầu 1 em mở 1 tài liệu |
| `truy-cap-ngay` | Số thao tác của 1 em trong 1 ngày |

Mở thử một file bằng Excel để xem, nhưng **đừng bấm Lưu**. Excel sẽ tự xóa số 0 ở đầu mã (`010100089102` thành `10100089102`) và đổi định dạng ngày, làm hỏng file. Lỡ lưu rồi thì chạy lệnh sau để lấy lại bản gốc:

```bash
git checkout -- docs/du-lieu
```

## 3.4. Nhập vào hệ thống: luôn có hai bước

1. **Tải lên và kiểm tra.** Hệ thống đọc từng dòng, đếm dòng đúng, dòng lỗi, rồi hiện bản xem trước. Lúc này **chưa có gì được ghi** vào dữ liệu học tập.
2. **Xác nhận.** Quản trị viên xem thấy ổn thì bấm xác nhận, dữ liệu mới vào thật.

Dòng lỗi không làm hỏng cả file. Chúng được tách riêng để tải về, sửa, rồi nhập lại. Nhập lại cùng dữ liệu không làm nhân đôi, chỉ cập nhật.

## 3.5. Dữ liệu nằm ở đâu trong cơ sở dữ liệu

Có khoảng 40 bảng. Người mới chỉ cần nhớ sơ đồ này:

```mermaid
erDiagram
    KHOA ||--o{ LOP_SINH_HOAT : "có"
    LOP_SINH_HOAT ||--o{ SINH_VIEN : "có"
    CO_VAN ||--o{ LOP_SINH_HOAT : "phụ trách"
    SINH_VIEN ||--o{ DANG_KY : "học"
    HOC_PHAN ||--o{ DANG_KY : ""
    HOC_KY ||--o{ DANG_KY : ""
    DANG_KY ||--o{ DIEM_DANH : ""
    DANG_KY ||--o{ BAI_LAM : ""
    DANG_KY ||--o{ TRUY_CAP : ""
    SINH_VIEN ||--o{ CANH_BAO : "tối đa 1 đang mở / học kỳ"
    CANH_BAO ||--o{ DAU_HIEU : "gộp"
    CANH_BAO ||--o{ CAN_THIEP : "có"
```

Bảng trung tâm là **Đăng ký** (`Enrollment`): một sinh viên học một môn trong một học kỳ. Mọi điểm danh, bài, truy cập đều gắn vào đó. Đặc tả từng cột ở [docs/rules/09](../rules/09-data-schema-identity.md) đến [12](../rules/12-data-schema-ops.md).

## 3.6. Khi dữ liệu thiếu hoặc sai

Dữ liệu thật không bao giờ đẹp. Giảng viên quên mở điểm danh, dời buổi, tạo bài rồi không dùng. Nguyên tắc của hệ thống: **không biết thì nói không biết, không đoán, không đổ lỗi cho sinh viên.**

| Tình huống | Hệ thống xử lý |
|---|---|
| Cả lớp không ai có mặt ở một buổi | Coi là **buổi nghi lỗi** (quên mở điểm danh), không tính vắng cho em nào. Buổi đó vẫn nằm trong tổng số buổi |
| Buổi đã qua hơn 48 giờ mà chưa điểm danh | Buổi **bỏ sót**, không tính vắng |
| Bài đến hạn mà không em nào nộp | **Bài nghi lỗi**, bỏ khỏi phép đếm |
| Hơn 30% số buổi bị sót hoặc nghi lỗi | Điểm danh của môn đó không đáng tin, tạm dừng các luật điểm danh |
| Mới có 0–1 bài đến hạn | "Chưa đủ dữ liệu", **không** ghi là an toàn |
| Sinh viên vào khóa muộn | Không tính buổi, bài, tài liệu trước ngày vào |
| Bài hoặc buổi của nhóm khác | Coi như không tồn tại với em đó |

Mỗi nhóm dữ liệu có một trạng thái: có dữ liệu / chưa có / không áp dụng / quá cũ / sai. Tổng hợp lại thành ba mức cho mỗi sinh viên: **Đủ dữ liệu**, **Thiếu một phần dữ liệu**, **Chưa đủ dữ liệu**. Em ở mức "Chưa đủ dữ liệu" không được hiểu là "không có rủi ro".

## 3.7. Bộ dữ liệu mô phỏng HK2_2025

Đây là dữ liệu bạn sẽ thấy sau khi cài đặt.

- Học kỳ 2, năm học 2025–2026: 05/01/2026 đến 17/05/2026, 19 tuần, có nghỉ Tết.
- 326 sinh viên giả của 5 lớp sinh hoạt, 335 lượt đăng ký.
- 5 lớp học phần, mỗi lớp có một kiểu rắc rối riêng để thử hệ thống:

| Môn | Sĩ số | Điểm đặc biệt |
|---|---:|---|
| Mạng máy tính | 75 | Chia 2 nhóm thực hành |
| Hệ điều hành | 70 | 1 buổi quên mở điểm danh, 1 buổi quên điểm danh |
| Phân tích và thiết kế hệ thống thông tin | 65 | Không có trắc nghiệm |
| Trí tuệ nhân tạo | 63 | Có em được gia hạn, có em vào muộn |
| Phân tích cơ sở dữ liệu lớn | 62 | Có em rút giữa kỳ |

**Dữ liệu này sinh ra thế nào?** Một chương trình dựng 5 khóa học trên Moodle của nhóm, rồi cho từng sinh viên giả thao tác (điểm danh, nộp bài, mở tài liệu) theo một trong 6 kiểu: đều, sát giờ, nước rút, thất thường, sa sút, bỏ môn. Vì chạy qua Moodle thật nên file xuất ra có định dạng giống hệt file giảng viên sẽ gửi.

**14 luật không được dùng khi sinh dữ liệu.** Nếu dùng thì dữ liệu sẽ "khớp sẵn" với luật, và mọi con số so sánh sau đó đều vô nghĩa.

**Được nói gì với bộ dữ liệu này?**

| Được nói | Không được nói |
|---|---|
| Quy trình chạy trọn từ Moodle đến cảnh báo | Hệ thống phát hiện đúng x% sinh viên |
| Hệ thống tính đúng theo luật đã viết | Luật này tốt hơn luật kia |
| Chỗ nào cần chỉnh khi có dữ liệu thật | Học máy chính xác y% |

Chi tiết: [README của bộ dữ liệu](../du-lieu/HK2_2025/README.md).

## 3.8. Dữ liệu thật sẽ xử lý thế nào

Khi có dữ liệu thật:

- chỉ đặt trong thư mục `du-lieu-that/` (Git đã được cài để bỏ qua thư mục này), **không bao giờ đưa lên GitHub**;
- không gửi qua nhóm chat chung;
- file xuất cho nghiên cứu chỉ có mã giả, bảng ghép mã thật và mã giả giữ riêng, ít người giữ.

Căn cứ là Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15. Chi tiết ở [docs/rules/04](../rules/04-legal-compliance.md).

[← Chương 2](02-kien-thuc-nen.md) · [Mục lục](README.md) · [Chương 4: Bộ 14 luật →](04-bo-luat.md)
