# 7. Đề tài nghiên cứu

[← Chương 6](06-kien-truc.md) · [Mục lục](README.md) · [Chương 8 →](08-tien-do.md)

## 7.1. Tên đề tài và câu hỏi

> **So sánh và kết hợp hệ luật sinh với học máy trong cảnh báo sớm rủi ro học tập của sinh viên dựa trên dữ liệu tương tác thời gian thực trên Moodle**

Tách tên ra cho dễ hiểu:

| Cụm từ | Nghĩa là |
|---|---|
| Hệ luật sinh | Các câu "nếu … thì …" do con người viết, chính là 14 luật ở chương 4 |
| Học máy | Máy tự tìm quy luật từ nhiều ví dụ đã biết kết quả |
| Cảnh báo sớm | Báo khi còn kịp giúp, không phải cuối kỳ |
| Dữ liệu tương tác | Điểm danh, làm bài, mở tài liệu. Không dùng điểm thi |

Ba câu hỏi cần trả lời bằng số liệu:

1. Chỉ dựa vào hành vi trên Moodle thì báo sớm được tới mức nào?
2. Học máy đơn giản có hơn luật do người viết không?
3. Kết hợp cả hai có hơn từng cách riêng không?

**Kết quả nào cũng có giá trị.** Nếu học máy không hơn luật, đó vẫn là một kết luận khoa học. Không ai trong nhóm được chỉnh dữ liệu để ra kết quả "đẹp".

## 7.2. Toàn cảnh quy trình

```mermaid
flowchart TB
    A[Học kỳ 2, 2026–2027<br/>4–5 lớp học phần học bình thường<br/>CHỈ THU dữ liệu, không cảnh báo] --> B[Cuối kỳ mỗi giảng viên<br/>gửi 4 file]
    B --> C[Ghép thành bộ dữ liệu 14 file<br/>npm run ghep]
    C --> D[Chạy lại từng tuần<br/>npm run chay-lai]
    D --> E[Kết quả luật theo từng tuần]
    C --> F[Tính đáp án cuối kỳ]
    D --> G[Bảng dấu hiệu theo tuần]
    G --> H[Huấn luyện học máy]
    F --> H
    E --> I[Chấm và so sánh]
    H --> I
    F --> I
```

Dự kiến thu dữ liệu từ 4–5 lớp, mỗi lớp một môn khác nhau, khoảng 60–80 sinh viên một lớp.

**Vì sao trong kỳ không gửi cảnh báo?** Nếu cố vấn can thiệp và em đó khá lên, ta không còn biết "nếu không giúp thì em sẽ ra sao". Chỉ quan sát thì kết quả cuối kỳ là tự nhiên, so sánh mới công bằng.

**"Chạy lại từng tuần" là gì?** Cuối kỳ mới có dữ liệu, nhưng ta giả vờ như đang sống ở tuần 1, tuần 2, tuần 3… Ở mỗi tuần, hệ thống chỉ được thấy dữ liệu tới hết tuần đó rồi đưa ra cảnh báo. Giống tua lại bộ phim và dừng ở từng đoạn để đoán kết cục.

## 7.3. Đáp án: em nào thật sự gặp vấn đề

Muốn biết hệ thống báo đúng hay sai, phải có đáp án. Đáp án tính từ dữ liệu **cả học kỳ**, cho từng sinh viên ở từng môn. Em được coi là **không hoàn thành học phần** nếu có ít nhất một điều sau:

| Mã | Điều kiện | Tình trạng |
|---|---|---|
| Đ1 | Vắng trên 20% số buổi | Theo quy chế |
| Đ2 | Tổng điểm các bài trên Moodle dưới 50%, bài không nộp tính 0 | Ngưỡng chờ giảng viên hướng dẫn xác nhận |
| Đ3 | Bỏ ngang: không có hoạt động nào ở 3 tuần cuối | Cách hiểu "3 tuần cuối" chờ xác nhận |

**Câu hội đồng chắc chắn sẽ hỏi:** *"Đáp án Đ1 cũng là vắng trên 20%, luật `ATT-01` cũng là vắng trên 20%. Vậy là tự hỏi tự trả lời?"*

Trả lời: luật ở tuần 6 chỉ thấy dữ liệu tới tuần 6, đáp án dùng cả 19 tuần, nên đây vẫn là dự đoán tương lai. Nhưng nếu ở tuần 12 em **đã** vượt 20% rồi thì luật báo đúng là đương nhiên. Vì vậy nhóm luôn báo **hai con số**: (a) trên tất cả sinh viên; (b) bỏ các em đã vượt 20% tại thời điểm đó. Con số (b) mới nói lên khả năng "báo sớm".

## 7.4. Học máy, giải thích cho người mới

Cho máy xem rất nhiều dòng như sau:

| Tới tuần 6 | Tỷ lệ vắng | Bài bỏ | Buổi không học | Cuối kỳ |
|---|---:|---:|---:|---|
| Em A | 40% | 2/4 | 2 | Có vấn đề |
| Em B | 0% | 0/4 | 0 | Bình thường |
| Em C | 20% | 1/4 | 0 | Bình thường |
| … | | | | |

*(số bịa để minh họa)*

Máy tìm mối liên hệ giữa các cột giữa với cột cuối. Sau đó cho máy xem một em mới, chưa biết cuối kỳ ra sao, máy sẽ đoán.

Ba từ cần thuộc:

- **Dấu hiệu đầu vào** (feature): các cột giữa. Tính từ đúng dữ liệu mà luật dùng.
- **Nhãn** (label): cột cuối, tức đáp án Đ1–Đ3.
- **Học thuộc** (overfitting): máy nhớ từng em trong ví dụ thay vì hiểu quy luật, gặp em mới thì đoán sai. Giống học sinh học thuộc đáp án đề cũ.

### Hai mô hình nhóm chọn

| Mô hình | Cách nghĩ | Vì sao chọn |
|---|---|---|
| **Hồi quy logistic** | Mỗi dấu hiệu có một trọng số, cộng lại ra xác suất, ví dụ 72% | Giải thích được: "vắng học nặng gấp đôi bỏ bài". Trọng số có thể thay cho 0,4 / 0,4 / 0,2 ở chương 4 |
| **Cây quyết định** (tối đa 3 tầng) | Máy tự sinh ra luật "nếu vắng trên 18% và bỏ từ 2 bài thì có rủi ro" | So thẳng được "luật người viết" với "luật máy tự tìm" |

Không dùng mạng nơ-ron hay mô hình phức tạp: dữ liệu chỉ vài trăm dòng, mô hình phức tạp sẽ học thuộc, và cố vấn cũng không hiểu vì sao máy báo.

### Bốn cách được đem so

| Cách | Mô tả |
|---|---|
| L0 | 14 luật, ngưỡng mặc định |
| L1 | 14 luật, ngưỡng đã chỉnh theo dữ liệu huấn luyện |
| M1, M2 | Hồi quy logistic, cây quyết định |
| Lai | Báo khi luật báo **hoặc** xác suất của mô hình vượt ngưỡng |

### Kiểm tra công bằng: bỏ một môn

Huấn luyện trên 4 môn, thử trên môn thứ 5 mà máy chưa từng thấy, rồi xoay vòng. Cách này trả lời luôn câu hỏi thực tế: "môn mới mở, chưa có dữ liệu cũ thì có dùng được không?"

## 7.5. Chấm điểm một cách cảnh báo

Ví dụ lớp có 100 em, cuối kỳ 20 em có vấn đề. Hệ thống báo 30 em, trong đó 15 em đúng là có vấn đề *(số bịa để minh họa)*:

| | Cuối kỳ có vấn đề | Cuối kỳ bình thường |
|---|---:|---:|
| **Hệ thống có báo** | 15 ✔ | 15 (báo nhầm) |
| **Hệ thống không báo** | 5 (bỏ sót) | 65 ✔ |

| Chỉ số | Trả lời câu hỏi | Tính |
|---|---|---|
| **Độ nhạy** (recall) | Trong số em có vấn đề, bắt được bao nhiêu? | 15 / 20 = 75% |
| **Độ chính xác** (precision) | Trong số em bị báo, bao nhiêu em đúng? | 15 / 30 = 50% |
| **Báo trước mấy tuần** | Từ lúc báo tới lúc quá muộn là bao lâu? | |
| **Số cảnh báo mỗi lớp** | Cố vấn có xử lý nổi không? | 30 |

Hai chỉ số đầu kéo ngược nhau. Báo hết cả lớp thì độ nhạy 100% nhưng độ chính xác chỉ còn 20%, và chẳng ai đọc nữa. Báo dè dặt thì chính xác hơn nhưng bỏ sót.

**Không dùng "tỷ lệ đoán đúng" chung.** Trong ví dụ trên, một hệ thống không bao giờ báo ai cũng "đúng" 80%, dù hoàn toàn vô dụng.

Dữ liệu ít nên mọi con số phải kèm **khoảng tin cậy** (ví dụ "75%, khoảng 53–89%"), không được viết như thể chắc chắn.

## 7.6. Đã có gì, còn thiếu gì

| Bước | Tình trạng |
|---|---|
| Bộ 14 luật và phần mềm chạy luật | ✔ Xong |
| Lệnh ghép 4 file | ✔ Xong, mới thử trên file mô phỏng, **chưa thử file thật** |
| Lệnh chạy lại theo tuần | ✔ Xong |
| Dữ liệu mô phỏng để tập | ✔ Xong |
| Xuất bảng dấu hiệu và đáp án cho học máy | ✘ Phase 19 |
| Bảng chỉ số để chấm | ✘ Phase 19 |
| Sổ tay Python mẫu | ✘ Phase 19 |
| Dữ liệu thật | ✘ Chờ học kỳ 2, 2026–2027 |
| Huấn luyện, so sánh, viết báo cáo | ✘ Sau khi có dữ liệu thật |

## 7.7. Tự chạy thử quy trình nghiên cứu

Cần đã cài hệ thống và nạp dữ liệu. Lệnh thứ nhất ghép 4 file của một lớp:

```bash
npm run ghep -- docs/du-lieu/HK2_2025/tep-giang-vien/010100089102 --ra du-lieu-that/thu
```

Mở `du-lieu-that/thu/bao-cao-kiem-tra.md` để đọc báo cáo. Nếu đặt nhầm file của lớp khác, lệnh dừng lại, nêu file nghi nhầm và không ghi dữ liệu. Lệnh thứ hai tạo học kỳ chạy lại và chạy tới tuần 6:

```bash
npm run chay-lai -- docs/du-lieu/HK2_2025/bo-du-lieu --hoc-ky CL2_2025 --tao --bat-dau 2026-01-05 --ket-thuc 2026-05-17 --tuan 6
```

Từ đó mỗi lần chạy lệnh sau là đi thêm một tuần:

```bash
npm run chay-lai -- --hoc-ky CL2_2025 --tuan-ke-tiep
```

Đăng nhập cố vấn GV001, ở trang Cảnh báo cần xử lý chọn học kỳ có chữ "(chạy lại)", rồi xem cảnh báo hiện dần theo tuần.

Muốn tự đối chiếu, so dòng "Dấu hiệu theo luật" mà lệnh in ra với bảng "Theo luật" trong [KET_QUA_MONG_DOI.md](../du-lieu/HK2_2025/KET_QUA_MONG_DOI.md). Hai điều dễ làm bạn tưởng là lỗi:

- Có luật lệch 1. Bảng đếm theo **lượt đăng ký**, lệnh đếm theo **số em**. Ví dụ tuần 6, `ATT-01` là 47 trong bảng và 46 ở lệnh, vì em `KTPM2411944` học hai môn và bị báo ở cả hai.
- "Cảnh báo đang mở" lớn hơn số em đang có dấu hiệu, vì cảnh báo không tự đóng (chương 4, mục 4.7).

## 7.8. Quy tắc trung thực của nhóm

1. Kết quả trên dữ liệu mô phỏng **chỉ chứng minh quy trình chạy được**, không chứng minh độ chính xác.
2. Không chỉnh luật sau khi đã nhìn đáp án của phần dữ liệu dùng để thử.
3. Không dùng dữ liệu tương lai (chương 4, mục 4.8).
4. Ghi rõ căn cứ: ngưỡng nào từ quy chế, ngưỡng nào nhóm tự đề xuất.
5. Tài liệu tham khảo phải là tài liệu có thật và đã đọc.
6. File cho học máy chỉ có mã giả, không có MSSV hay họ tên.

## 7.9. Học học máy từ đầu

| Thứ tự | Học gì | Ở đâu |
|---|---|---|
| 1 | Python và bảng dữ liệu với pandas | Kaggle Learn: *Python*, *Pandas* (miễn phí) |
| 2 | Khái niệm học máy, học thuộc, tập huấn luyện và tập thử | Kaggle Learn: *Intro to Machine Learning* |
| 3 | Hồi quy logistic, cây quyết định | Tài liệu User Guide của scikit-learn |
| 4 | Độ nhạy, độ chính xác, kiểm tra chéo | Tài liệu User Guide của scikit-learn |

[← Chương 6](06-kien-truc.md) · [Mục lục](README.md) · [Chương 8: Tiến độ và việc còn lại →](08-tien-do.md)
