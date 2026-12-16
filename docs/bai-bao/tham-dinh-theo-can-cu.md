# B4 (thay thế) — Thẩm định theo căn cứ và đánh giá khả năng giải thích (RQ2, RQ3)

> Người dùng chốt 2026-12-16: **không khảo sát** (không có nhóm chuyên gia ≥ 3 người). Thay phiếu khảo sát (CVI + SUS) bằng 3 phần đo được, tái lập được, không cần người tham gia:
> **(A)** truy vết căn cứ của 12 luật (RQ2) · **(B)** phân tích khả năng giải thích theo khung XAI-ED của Khosravi và cs. [N4] (RQ3) · **(C)** kiểm tự động độ đầy đủ thành phần giải thích trên mọi dấu hiệu (RQ3).
> Tùy chọn: **(D)** rà soát nội bộ của giảng viên hướng dẫn (`gop-y-gvhd.md`) — là đồng tác giả nên KHÔNG phải đánh giá độc lập, chỉ dùng để chỉnh ngưỡng / lời văn trước khi nộp, không đưa vào Kết quả.
> Đo ngày 2026-12-16, nhánh `phase-12`. Dữ liệu giả lập.

## 1. Vì sao cách này phù hợp (viết vào mục 2.7 + Thảo luận)

- Bài theo hướng **khoa học thiết kế**: hiện vật (bộ luật + hệ thống) được đánh giá bằng nhiều phương pháp; khi chưa có người dùng thật, đánh giá **phân tích** (đối chiếu đặc tả với căn cứ, phân tích theo khung đã công bố) và **kiểm chứng** (đo trên dữ liệu chuẩn) là hợp lệ, miễn ghi rõ là chưa đánh giá thực địa.
- Ngưỡng có hai loại, tách bạch từ thiết kế (`docs/rules/08`): **ngưỡng quy chế** (ràng buộc từ văn bản, không cần chuyên gia "chấm") và **ngưỡng báo sớm** (tham số khởi đầu, cấu hình được, cần hiệu chỉnh bằng dữ liệu thật). Truy vết cho thấy rõ cái nào có căn cứ văn bản, cái nào là đề xuất — trung thực hơn một điểm CVI từ 1–2 người.
- Giới hạn phải ghi: chưa đo mức **hiểu** và **mức dễ dùng** từ người dùng thật; kiểm chứng (RQ1) do chính nhóm đặt kết quả mong đợi. Hướng phát triển: khảo sát cố vấn học tập + sinh viên khi triển khai thử.

## 2. (A) Truy vết căn cứ 12 luật — RQ2

Nguồn: Quy chế 336/QĐ-ĐHKTCN [N15] đã đọc bản gốc (điều khoản ở `so-tay-trich-dan.md` mục 3c); nghiên cứu chỉ ghi bài **đã mở bản gốc**. Q = ngưỡng quy chế · Đ = ngưỡng báo sớm do nhóm đề xuất (cấu hình được).

| Luật | Dấu hiệu | Ngưỡng → mức | Căn cứ quy chế (QĐ 336) | Căn cứ nghiên cứu cho nguồn dữ liệu | Loại |
|---|---|---|---|---|---|
| ATT-01 | Vắng gần ngưỡng cấm thi | ≥ 10% → TB; ≥ 15% → Cao; > 20% → Rất cao | Đ7.2.d: dự lớp ≥ 80% giờ học phần lý thuyết, thiếu → cấm thi, F | Số buổi vắng là thuộc tính quan trọng [B5]; vắng học là dữ liệu đầu vào của mô hình cảnh báo trong nước [Đặng Văn Em] | 1 Q (20%), 2 Đ; tính cả vắng có phép như Đ7.2.d |
| ATT-02 | Vắng tăng nhanh | tăng ≥ 10% số tiết trong 14 ngày → Cao | Gián tiếp (cùng Đ7.2.d — tốc độ tiến tới ngưỡng) | Dữ liệu cắt theo tuần cho phép cảnh báo giữa kỳ [A4, C2] | 2 Đ |
| LMS-01 | Bỏ bài trắc nghiệm | 1 bài → TB; ≥ 2 → Cao | — | Tỷ lệ hoàn thành hoạt động Moodle là biến dự báo [C1]; dữ liệu LMS [A2, C2] | 2 Đ |
| LMS-02 | Điểm trắc nghiệm thấp | 2 bài gần nhất < 50% → TB | — (mức đạt học phần là D ≥ 4,0, Đ8.3; 50% là mốc báo sớm cao hơn) | Điểm bài đánh giá liên tục là nguồn cảnh báo sớm [N2]; bài kiểm tra giữa kỳ [A4] | 2 Đ |
| LMS-03 | Không nộp bài thực hành | 1 bài → TB; ≥ 2 → Cao | — | Hoàn thành hoạt động [C1]; dữ liệu LMS [A2] | 2 Đ |
| LMS-04 | Nộp trễ nhiều | ≥ 2 bài trễ → Thấp (chỉ trong ứng dụng) | — | — (tín hiệu yếu, mức thấp nhất) | 1 Đ |
| ACA-01 | Không đạt học phần | điểm F → Cao | Đ8.3 (F < 4,0 không đạt); Đ7.2.d (cấm thi → F) | Kết quả học tập là nhóm dự báo chính [N1, A5] | Sự kiện Q, không có tham số số |
| ACA-02 | Tín chỉ không đạt | ≥ 25% → Cao; > 50% → Rất cao | Đ10.1.a: TC không đạt > 50% TC đăng ký → cảnh báo học tập | [N1] | 1 Q, 1 Đ |
| ACA-03 | ĐTB học kỳ thấp | < 2,0 → Cao; < 1,0 (học kỳ đầu khóa < 0,8) → Rất cao | Đ10.1.b; quy đổi hệ 4 A = 3,8 (Đ9.2) | [N1] | 2 Q, 1 Đ, 1 điều kiện dữ liệu (≥ 1 tín chỉ) |
| ACA-04 | Sa sút qua học kỳ | ĐTB giảm ≥ 1,0 → TB; 2 học kỳ liên tiếp chạm ngưỡng quy chế → Rất cao | Đ10.2: cảnh báo 3 lần liên tiếp → buộc thôi học | — | 1 Đ (giảm 1,0) + điều kiện theo mức Q |
| COMB-01 | Nhiều nguồn cùng xấu | ≥ 2/3 nguồn (điểm danh, trắc nghiệm, thực hành) ≥ TB → Rất cao | — | Mô hình kết hợp LMS + hồ sơ học tập [A2]; nhiều nhóm dữ liệu đầu vào [Đặng Văn Em] | 1 Đ (2 nguồn) |
| COMB-02 | Học lại vẫn sa sút | lần học ≥ 2 + dấu hiệu ≥ TB → tăng 1 bậc | — (lần học tự đếm từ kết quả F đã nạp) | — | 1 Đ (+1 bậc), 1 định nghĩa (lần học ≥ 2) |

**Tổng hợp (số trong bài):**
- 12/12 luật dùng dữ liệu có sẵn ở trường (điểm danh theo tiết, Moodle, kết quả học phần) — khớp hệ thống thật theo đối soát ảnh màn hình (`docs/doi-soat-du-lieu-truong.md`).
- **5/12 luật** có ít nhất một mức gắn trực tiếp điều khoản quy chế (ATT-01, ACA-01 đến ACA-04); **4/12** có mức Rất cao đúng bằng ngưỡng quy chế (ATT-01, ACA-02, ACA-03, ACA-04).
- **22 tham số số** trong `condition` của 12 luật (đếm từ phiên bản đang áp dụng, 2026-12-16): **4 lấy trực tiếp từ quy chế** (vắng > 20%, tín chỉ không đạt > 50%, ĐTB < 1,0, học kỳ đầu khóa < 0,8), **2 là định nghĩa / điều kiện dữ liệu** (lần học ≥ 2, ≥ 1 tín chỉ có điểm), **16 là ngưỡng báo sớm do nhóm đề xuất**. Tất cả lưu trong phiên bản luật, Admin sửa được, chạy thử trước khi áp dụng.
- 9/12 luật có căn cứ nghiên cứu cho **nguồn dữ liệu** (không phải cho con số ngưỡng); không bài nào đã đọc cung cấp ngưỡng định lượng thay thế được → đây là khoảng trống bài báo nêu ở Thảo luận.
- Sai lệch đã biết so với quy chế, nêu thẳng: (i) ATT-01 dùng 20% cho mọi học phần, quy chế đòi 100% với học phần thực hành (Đ7.2.d); (ii) chưa xét ĐTB tích lũy và nợ đọng > 24 TC (Đ10.1.a, c); (iii) chưa xét không đăng ký học phần (Đ10.1.d).

Cách đếm (theo `condition`, không tính nhãn mức): ATT-01 3 · ATT-02 2 (10%, 14 ngày) · LMS-01 2 · LMS-02 2 (50%, 2 bài) · LMS-03 2 · LMS-04 1 · ACA-01 0 · ACA-02 2 · ACA-03 4 (2,0; 1,0; 0,8; ≥ 1 tín chỉ) · ACA-04 1 · COMB-01 1 · COMB-02 2 (+1 bậc, lần học ≥ 2) = 22.

## 3. (B) Phân tích theo khung XAI-ED [N4] — RQ3

Khosravi và cs. đề xuất khung XAI-ED gồm 6 khía cạnh để nghiên cứu, thiết kế công cụ giáo dục có giải thích (tr. 1–2, Hình 2 tr. 4) và minh họa bằng cách áp khung lên 4 công cụ có sẵn (mục 4) — bài làm tương tự cho CTUT-EWARS.

| Khía cạnh XAI-ED | CTUT-EWARS | Bằng chứng trong hệ thống | Còn thiếu |
|---|---|---|---|
| Bên liên quan và lợi ích | Cố vấn học tập (ưu tiên, lý do để liên hệ), sinh viên (biết dấu hiệu của mình, lời khuyên), Admin/Khoa (giám sát, cấu hình ngưỡng) | 3 vai trò, phân quyền theo lớp; sinh viên chỉ thấy cảnh báo đã được cố vấn xác nhận | Chưa có phụ huynh, lãnh đạo khoa ngoài vai trò Admin |
| Cách trình bày giải thích | Lời giải thích bằng ngôn ngữ tự nhiên kèm số liệu ("Vắng 5/30 tiết (16,7%)"), mức, ngày dữ liệu, mở rộng xem số liệu gốc (Hình 3) | Kiểm (C): G1–G5 đạt 100% | Chưa có biểu đồ xu hướng theo từng dấu hiệu trong chi tiết cảnh báo |
| Lớp mô hình | Luật tường minh: hệ thống luật giải thích được toàn bộ chuỗi suy luận [N4, tr. 7] — không cần giải thích hậu kiểm | 12 luật hàm thuần, mỗi dấu hiệu lưu số liệu + phiên bản ngưỡng (G3, G6) | Không học từ dữ liệu → độ chính xác phụ thuộc ngưỡng |
| Thiết kế lấy người dùng làm trung tâm | Nhãn bằng lời, cố vấn không thấy mã luật; điểm rủi ro gọi là "Điểm ưu tiên"; gộp 1 cảnh báo / sinh viên / học kỳ | `docs/rules/07`, bộ đếm luật ≤ 12 tránh "càng nhiều luật càng khó hiểu" [N4, tr. 7] | **Chưa đồng thiết kế / thử với người dùng thật** — giới hạn chính |
| Rủi ro của giải thích | Giải thích sai: lời giải thích sinh từ chính số liệu đã so ngưỡng, không diễn giải lại [N4, tr. 8]; báo động giả: cố vấn bỏ qua kèm lý do; ngôn ngữ thận trọng "tham khảo, không phải quyết định học vụ" | G7, G8 đạt 100%; vòng đời có "Đã bỏ qua", "Không còn hiệu lực" | Chưa đo tỷ lệ báo động giả trên dữ liệu thật |
| Giải thích dẫn tới hành động [N4, tr. 18] | Cố vấn: xác nhận, ghi can thiệp, gửi email; sinh viên: lời khuyên theo từng luật | G9: 12/12 luật có lời khuyên; can thiệp bắt buộc trước khi "Đã giải quyết" | Chưa đo hiệu quả can thiệp (Plak và cs. [A5]: tư vấn có EWS chưa chắc giảm bỏ học) |

## 4. (C) Kiểm tự động độ đầy đủ thành phần giải thích — RQ3

Script `scripts/explanation-audit.ts` (`npm run explanation-audit`, chỉ đọc DB). Kết quả thô: `du-lieu/kiem-giai-thich-{v4,perf}.json`.

| Tiêu chí (mỗi dấu hiệu) | Bộ chuẩn v4, 3 mốc | Dữ liệu 5.000 SV (2 lần chạy) |
|---|---|---|
| Số dấu hiệu | 138 (52 + 44 + 42), đủ 12 luật | 50.950 (25.475 × 2), 8 luật |
| G1 Tên dấu hiệu bằng lời | 138/138 | 50.950/50.950 |
| G2 Lời giải thích có số liệu cụ thể | 138/138 | 50.950/50.950 |
| G3 Số liệu gốc lưu kèm | 138/138 | 50.950/50.950 |
| G4 Phạm vi rõ (học phần / sinh viên) | 138/138 | 50.950/50.950 |
| G5 Mốc dữ liệu truy được | 138/138 (49 có thêm ngày dữ liệu riêng) | 50.950/50.950 |
| G6 Truy vết phiên bản ngưỡng | 138/138 | 50.950/50.950 |
| G7 Mức chạm quy chế ghi rõ "quy chế"/"cấm thi" | 13/13 | 3.622/3.622 |
| G8 Cảnh báo đánh dấu "tham khảo" | 138/138 | 50.950/50.950 |
| G9 Có lời khuyên hành động theo luật | 138/138 | 50.950/50.950 |

Cách nói trong bài: đây là **kiểm tra đầy đủ** (thiết kế bảo đảm mọi dấu hiệu mang đủ thành phần giải thích, kể cả ở quy mô 5.000 sinh viên), **không** phải đo mức hiểu của người dùng.

## 5. Ảnh hưởng tới bài báo

- RQ2 → *Bộ luật có căn cứ quy chế và căn cứ nghiên cứu đến mức nào, ngưỡng nào còn là đề xuất?* — trả lời bằng mục 2 (Bảng 2 thêm cột "Căn cứ" + "Loại ngưỡng").
- RQ3 → *Cảnh báo có mang đủ thông tin để giải thích và dẫn tới hành động không?* — trả lời bằng mục 3 (đoạn văn) + mục 4 (Bảng 4).
- Bảng 4 cũ (CVI, Likert, SUS) → Bảng 4 mới = mục 4 (thu gọn 2 cột số). Bảng 2 gánh truy vết. Tổng vẫn 5 bảng + 4 hình.
- Tài liệu: bỏ N10 (CVI), N11, N12 (SUS) → danh mục 22 tài liệu; bình duyệt 20/22 (91%), từ 2020: 12/22 (55%). Khosravi [N4] chuyển lên vai trò chính (khung phân tích).
- Tóm tắt, phần đóng góp: bỏ "thẩm định chuyên gia"; thay bằng "truy vết căn cứ quy chế và phân tích khả năng giải thích theo khung XAI-ED".

## 6. Việc còn lại

1. Mở bản gốc N2 (Bañeres) để xác nhận câu "điểm bài đánh giá liên tục" trước khi trích ở LMS-02.
2. (Tùy chọn) Gửi `gop-y-gvhd.md` cho giảng viên hướng dẫn; góp ý làm sửa ngưỡng → cập nhật `docs/rules/08`, bộ chuẩn, đo lại B1/B5/(C).
