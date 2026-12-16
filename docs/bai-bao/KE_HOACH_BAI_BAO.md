# Phân tích mẫu và kế hoạch viết bài báo khoa học — CTUT-EWARS

> Bản 2 — 2026-12-16. Nguồn đã đọc: `E:\do_an_3\` (2 tệp zip LaTeX, quy định trình bày bài báo, Phụ lục 4 quy định trích dẫn, báo cáo đồ án `18_19_…_Hệ thống cảnh báo sớm.docx`, bài đã đăng `29-Dang-Van-Em-…pdf`) và **toàn văn 11 bài tham khảo** ở `E:\ctuet\NCKH\tai lieu nghien cuu lien quan tham khao\`.
> Bản 2 thêm: đối chiếu từng con số với bài gốc (mục 4), tự phản biện kế hoạch bản 1 (mục 5), tiêu chí "xuất sắc" đo được (mục 6), thực nghiệm bổ sung cụ thể (mục 8).

## 1. Đã chốt

| Hạng mục | Quyết định |
|---|---|
| Tạp chí | *Tạp chí Khoa học và Công nghệ Cần Thơ* — tiếng Việt, khối tiêu đề + tóm tắt + từ khóa tiếng Anh |
| Công cụ | Microsoft Word, dựng trên chính tệp mẫu của tạp chí. Hai tệp zip LaTeX là CÙNG một mẫu **đồ án tốt nghiệp** (chỉ khác 1 dòng `\printbibliography`) → để dành cho đồ án tốt nghiệp |
| Thực nghiệm | Kiểm chứng sẵn có + **thẩm định theo căn cứ** (truy vết quy chế, khung XAI-ED, kiểm đầy đủ giải thích) + độ nhạy + hiệu năng. **KHÔNG khảo sát** (người dùng chốt 2026-12-16: chỉ quen 1 GVHD, không đủ ≥ 3 chuyên gia) |
| Tác giả | Trương Minh Thuấn, Nguyễn Tuấn Vũ (Sinh viên Khoa Công nghệ thông tin), ThS. Phạm Thị Thùy Linh |
| Tác giả liên hệ | **Trương Minh Thuấn** — `tmthuanktpm2311019@student.ctuet.edu.vn` (người dùng xác nhận 2026-12-16; thay cho phương án giảng viên liên hệ) |

| Tài trợ / đề tài NCKH | Không (giảng viên không đề cập — người dùng chốt 2026-12-16). Lời cảm ơn chỉ gồm cảm ơn Khoa Công nghệ thông tin (nếu cần) + cam kết không xung đột lợi ích (không có khảo sát — chốt 2026-12-16) |
| Khai báo dùng AI | Tạm thời không (giảng viên không yêu cầu). Kiểm lại hướng dẫn tác giả của tạp chí lúc nộp |

## 0. Bắt đầu phiên làm việc mới

Câu mở đầu cho phiên mới: **"Đọc docs/bai-bao/KE_HOACH_BAI_BAO.md rồi thực hiện B7."** (B1–B6 xong 2026-12-16; B4 đã đổi thành thẩm định theo căn cứ — không chờ phiếu.)

Kết quả B1–B3 (2026-12-16):
- **B1** → `so-lieu-do-lai.md`: 501/501 ca kiểm thử (83 ca mang mã luật), độ phủ evaluator 100% dòng, rule-engine 92,5%, toàn dự án 86,0%; nghiệm thu v4 theo 3 mốc (32 / 40 / 50 cảnh báo, đủ 12/12 luật); hiệu năng 5.000 SV: lần đầu 29,2 s, chạy lại 16,4 s, 1 học phần 2,8 s (trung vị 3 lần). Đo trên commit `665bf6f`. `perf:seed` thêm bài thực hành (LMS-03/04 nay có trong đo hiệu năng); `demo:reset` thêm `--evaluate=1` (chuẩn bị buổi dùng thử).
- **B2** → `so-tay-trich-dan.md`: kiểm đủ số liệu 11 bài (sửa mục 4), bỏ C4, B4 thành dự phòng; đề xuất 15 tài liệu mới N1–N15 (danh mục chính 25, 88% bình duyệt); Bảng 1 nháp.
- **B5** → `do-nhay-trong-so.md` + script `scripts/weight-sensitivity.ts` (`npm run sensitivity`, chỉ đọc DB): 7 phương án trọng số × 3 tập (bộ chuẩn v4 mốc 10/10 và 20/11 ở DB riêng `ewars_sens`; 5.000 SV `ewars_perf`). τ-b thứ hạng theo điểm 0,900–0,988; thứ tự ưu tiên thật (mức rồi điểm) 0,953–0,996; giữ nhóm 10% đầu 81,8–100%; 0 SV đổi mức đủ dữ liệu. Phát hiện: trọng số chỉ quan trọng khi so SV có tập nhóm dữ liệu khác nhau (SV năm nhất chỉ có điểm danh).
- **B6** → `hinh/` (PNG + TIFF ≥ 600 dpi, chú thích đề xuất ở `hinh/README.md`): Hình 1 kiến trúc (17 cm), Hình 2 trình tự đánh giá + vòng đời (17 cm), Hình 3 ảnh chụp chi tiết cảnh báo (8,5 cm, 688 dpi), Hình 4 độ nhạy (8,4 cm). Nguồn SVG + script xuất ở `hinh/nguon/`.
- **B3** → phiếu khảo sát + kịch bản dùng thử — **ĐÃ BỎ 2026-12-16**, chuyển vào `_khong-dung/`.
- **B4 (mới)** → `tham-dinh-theo-can-cu.md` + script `scripts/explanation-audit.ts` (`npm run explanation-audit`, chỉ đọc DB): (A) truy vết 12 luật — 5/12 luật gắn điều khoản QĐ 336, 22 tham số số = 4 quy chế + 2 định nghĩa + 16 báo sớm đề xuất; (B) phân tích theo khung XAI-ED 6 khía cạnh [N4]; (C) 9 tiêu chí giải thích G1–G9 đạt 100% trên 138 dấu hiệu bộ chuẩn (đủ 12 luật, 3 mốc) và 50.950 dấu hiệu dữ liệu 5.000 SV. Tùy chọn: `gop-y-gvhd.md` (rà soát nội bộ, GVHD là đồng tác giả — không phải đánh giá độc lập).


Agent cần biết:
- Tài liệu gốc: quy định tạp chí + mẫu Word ở `E:\do_an_3\` (`Quy định trình bày Bài báo tạp chí Khoa học và Công nghệ Cần Thơ.docx`, `Quy định Trích dẫn tài liệu tham khảo.docx`), báo cáo đồ án `E:\do_an_3\18_19_…_Hệ thống cảnh báo sớm.docx`, bài gần nhất `E:\do_an_3\29-Dang-Van-Em-Vo-Ngoc-Minh-Nguyen-Thi-Hao.pdf` (*Tạp chí Khoa học Quản lý Giáo dục*, số đặc biệt 05/2026), 11 bài tham khảo ở `E:\ctuet\NCKH\tai lieu nghien cuu lien quan tham khao\` (tên tệp B3 ghi nhầm "Liu", đúng là Liang).
- Đọc tệp: `.docx` bằng `python-docx`, PDF bằng `pdftotext -enc UTF-8` (Git Bash; tệp tên có ký tự đặc biệt thì sao chép ra scratchpad trước). Chạy Python với `PYTHONIOENCODING=utf-8`.
- B1 cần Docker (`postgres`) và DB `ewars_perf` (5.000 SV giả) cho hiệu năng + độ nhạy; độ nhạy chỉ ĐỌC DB.
- Sản phẩm để trong `docs/bai-bao/` (chưa commit; nhánh hiện tại `phase-12` — hỏi người dùng trước khi commit). Các tệp `insert_class_diagram.py`, `update_doc.py` ở gốc repo là của người dùng, không đụng.

Câu hỏi còn lại cho người dùng (hỏi đúng lúc, không chặn B1–B2):
1. ~~Khảo sát chuyên gia, dùng thử~~ — **bỏ** (người dùng chốt 2026-12-16), thay bằng thẩm định theo căn cứ.
3. **Tài liệu bị khóa** (B2): bài nào agent không tải được thì người dùng tải qua thư viện trường vào thư mục tham khảo.
4. ~~Tiêu đề~~ — chọn **A** (2026-12-16).
6. **Văn bản pháp quy** (B2): ~~QĐ 336~~ đã đọc bản gốc (`so-tay-trich-dan.md` mục 3c): 3 học kỳ/năm (Điều 5), dự lớp ≥ 80% lý thuyết / 100% thực hành (Điều 7.2.d), cảnh báo học tập ở **Điều 10.1** (dự án ghi nhầm "Điều 11"). Còn: kiểm Thông tư 56/2026/TT-BGDĐT.
7. **Tải PDF** (B2): ~~N1–N4, N13, N14~~ đã tải 2026-12-16; người dùng tải bài bị khóa N5–N12 (danh sách ở `so-tay-trich-dan.md` mục 4).
5. ~~Công bố mã nguồn + dữ liệu giả lập~~ — **ĐƯỢC** công khai repo GitHub (người dùng chốt 2026-12-16) — repo **đã public** (kiểm 2026-12-16; chỉ `.env.example` không có giá trị bí mật). Thư mục `docs/bao-cao/` KHÔNG push thay đổi mới (người dùng chốt); bản cũ đã có trên GitHub từ trước. Bài báo được commit ở nhánh `bai-bao` → bài có câu "Tính sẵn có của dữ liệu" trỏ tới repo + `docs/demo-data/`. Trước khi công khai: rà `.env`, `backups/`, tên thật trong tài liệu (agent nhắc người dùng; việc đổi chế độ repo do người dùng tự làm).

Ghi chú: toàn văn 11 bài tham khảo đã đọc đủ bằng `pdftotext` ở phiên 2026-12-16 (kết quả ở mục 4); các số "kiểm tay" (A2, A5, C1, C2) đã kiểm xong ở B2.

## 2. Quy định trình bày (tóm tắt để kiểm tra)

| Hạng mục | Yêu cầu |
|---|---|
| Khổ giấy, lề | A4; trên/trái/phải 2 cm, dưới 3 cm (đo từ tệp mẫu) |
| Độ dài | 5–10 trang A4, **gồm cả** bảng, hình, tài liệu tham khảo, phụ lục |
| Bố cục trang | Phần đầu 1 cột; **thân bài 2 cột** (mỗi cột ~8,5 cm → hình chụp màn hình phải cắt vùng hoặc đặt khung 1 cột); cuối bài khối tiếng Anh |
| Chữ thân bài | Times New Roman 12, Single, trước/sau đoạn 3 pt, thụt đầu dòng 0,5 cm, canh đều |
| Tiêu đề | IN HOA ĐẬM, cỡ 15, canh giữa, **≤ 20 từ, không viết tắt** (đếm theo âm tiết cho chắc) |
| Tác giả | Tên in đậm + số đơn vị; đơn vị cỡ 11; sinh viên ghi "Sinh viên Khoa…, Trường…"; "Tác giả liên hệ: email" |
| Hộp thông tin | Ngày nhận / sửa / duyệt để trống; **từ khóa 3–5, in nghiêng, xếp ABC** |
| Tóm tắt | In nghiêng, TNR 11, **150–200 từ**: mục đích, phương pháp, kết quả chính, kết luận – ý nghĩa; không trích dẫn; viết tắt chỉ khi lặp ≥ 2 lần |
| Mục 3 cấp | `1. VIẾT HOA ĐẬM` / `1.1. Hoa chữ đầu, đậm` / `1.1.1. Hoa chữ đầu, nghiêng` |
| Bốn phần | 1. Đặt vấn đề · 2. Cơ sở lý thuyết/Mô hình/Phương pháp · 3. Kết quả/Thảo luận · 4. Kết luận/Đề xuất; Lời cảm ơn + cam kết không xung đột lợi ích; Tài liệu tham khảo; Phụ lục A, B… |
| Bảng / Hình | Canh giữa, ngay sau đoạn nhắc tới; tiêu đề bảng **trên**, hình **dưới**, đậm; Shape phải chuyển thành Picture; nộp kèm **.tiff > 500 dpi**; **tổng bảng + hình ≤ 10** |
| Công thức | Equation/MathType, đánh số (1), (2)… và được dẫn chiếu |
| Trích dẫn | **Vancouver**, số trong ngoặc vuông theo thứ tự xuất hiện, nhiều nguồn ghi `[19], [25], [41]`; **≥ 10 tài liệu**; **không trích dẫn trong Kết quả và Kết luận** (chỉ ở Đặt vấn đề, Phương pháp, **Thảo luận**); không ghi học hàm học vị; giữ nguyên văn tiếng nước ngoài; hạn chế luận văn, website |

Mẫu Vancouver (bài nước ngoài, > 3 tác giả ghi 3 người + `et al.`):
`Plak S, Cornelisz I, Meeter M, et al. Early warning systems for more effective student counselling in higher education: Evidence from a Dutch field experiment. High Educ Q. 2022; 76(1): 131-152.`

## 3. Đánh giá tổng thể

| Tiêu chí phản biện (theo quy định tạp chí) | Hiện trạng nội dung | Mức |
|---|---|---|
| Tính mới, độc đáo | Có: luật bám quy chế trên 4 nguồn tổng hợp, điểm rủi ro chia lại trọng số theo dữ liệu có, đánh giá theo mốc dữ liệu chống rò rỉ, vòng đời cảnh báo. Nhưng lời khẳng định tính mới đang **quá mức** và có chỗ **tự mâu thuẫn** (mục 5, W1) | Trung bình – khá |
| Chất lượng khoa học, tin cậy | Kiểm chứng kỹ nhưng **vòng tròn**: chính nhóm đặt luật và tự tính kết quả mong đợi → chỉ chứng minh cài đặt đúng đặc tả, chưa chứng minh luật hợp lý | Yếu nếu giữ nguyên |
| Chiều sâu | Tổng quan chỉ 11 bài, 3 bài cùng một nhóm tác giả (Harbin Normal University), chưa có phương pháp tìm tài liệu; trọng số 0,4/0,3/0,3 chưa phân tích độ nhạy | Trung bình |
| Khả thi, thực tiễn | Mạnh: hệ thống chạy được, 5.000 sinh viên/27 giây, tích hợp Moodle, quy trình Cố vấn học tập | Tốt |
| Trung thực với kết quả | Báo cáo đồ án đã ghi rõ "chưa đánh giá trên dữ liệu thật" — giữ tinh thần này; nhưng có **mô tả sai bài tham khảo** (mục 4) | Phải sửa |

## 4. Đối chiếu báo cáo đồ án với toàn văn 11 bài gốc

| Bài | Báo cáo đồ án ghi | Bài gốc | Việc cần làm |
|---|---|---|---|
| A2 Jayaprakash 2014 | Báo động giả trường đối tác tới 43% | Đúng: trung bình 26%, cao nhất 43%; recall tại NCAT kỳ thu 2012 chỉ 45–56% | Giữ. **Đã kiểm (B2)**: 87,04 / 84,82 / 12,80 = hồi quy logistic, lấy mẫu lại 100%, Bảng 2 tr. 23 — precision chỉ 32,96%, nếu dùng phải nêu kèm |
| A3 Hu 2014 | AdaBoost + CART 97,2–98,0% | Đúng số (0,972 / 0,978 / 0,980). Nhưng: **300 SV chỉ 16 SV rớt (5,3%)** và tác giả **lấy mẫu lại (oversampling lớp Rớt) trước khi chia kiểm định chéo 10 phần** | Đưa vào Thảo luận: độ chính xác cao trên dữ liệu mất cân bằng + lấy mẫu lại trước khi chia có thể làm kết quả lạc quan → lý do không so độ chính xác trực tiếp |
| A4 Howard 2018 | BART, sai số 6,5% tuần 6 | Đúng: MAE ≈ 6,5 điểm % ở tuần 6/12 | Ghi "điểm phần trăm", không ghi "%" |
| A5 Plak 2022 | 758 SV, MAE 17,6%, tư vấn không giảm bỏ học | Đúng. Mô hình tốt nhất là **ALM**; các số LM 18,4 / SVM 18,2 / RF 19,6 chỉ có trên hình | **Đã kiểm (B2)**: Hình 2 tr. 138 khớp. Trích dẫn quan trọng nhất cho lập luận "giải thích + quy trình can thiệp" |
| B2 Liu 2024 (Auto-BRB) | UCI Student Performance, MSE 1,8505, R² 0,8198 | Đúng; dữ liệu là học sinh **trung học** Bồ Đào Nha (môn tiếng Bồ, môn Toán) | Ghi rõ dữ liệu phổ thông, không phải đại học |
| B3 **Liang** 2024 (HBRB-I) | MSE 5,8259; tốt hơn RF, SVM; giảm 81% số luật | MSE đúng; nhưng **BPNN chính xác hơn (MSE 4,4335)** — tác giả thừa nhận đổi độ chính xác lấy khả năng giải thích. **Không tìm thấy "giảm 81% số luật"**. Tên tệp ghi nhầm "Liu", tác giả đúng là Liang | **Đã kiểm (B2)**: "81%" không có trong bài → **bỏ**. MSE bảng tr. 19, nhận xét BPNN tr. 22. Dùng cho lập luận "đánh đổi chính xác – giải thích" |
| B4 Zhang 2024 | Kaggle, MSE 0,0246, +51,67% | Đúng; **cùng bộ Kaggle với B3** (bộ "student performance – multiple linear regression") | Chuyển thành **dự phòng** (cùng nhóm tác giả B2, B3) — danh mục chính không dùng |
| B5 Zhou 2025 | Giảm 90% số luật; "thời gian học", "số buổi vắng" quan trọng | Đúng (361 → 36 luật, Bảng 6 tr. 12–13; tập 2.392 mẫu chọn Study Time, **Absences**, tr. 13). Lưu ý: tập 500 mẫu là **hồ sơ xin học sau đại học** (GRE, CGPA), không phải kết quả học phần | Xem W1: bài này **có dùng số buổi vắng**; ghi đúng loại dữ liệu |
| C1 Jokhan 2018 | R² hiệu chỉnh 0,608; tỷ lệ hoàn thành 69% → 81% | R² đúng (tóm tắt bài gọi nhầm là "accuracy 60,8%"); EWS đưa vào tuần 4. **Không thấy số 69% → 81% trong văn bản** | **Đã kiểm (B2)**: "69% → 81%" không có → **bỏ**; có số đăng nhập/tuần +~21%, tỷ lệ hoàn thành hoạt động +~12% (tr. 7, so trước/sau, không nhóm đối chứng). Bản chính thức: *Stud High Educ* 2019; 44(11): 1900-1911 |
| C2 Akçapınar 2019 | kNN 89% SV rớt, tuần 3 74% | Đúng (24/27 SV rớt; 76 SV). "Rời rạc hóa tăng 9–14%" chưa kiểm được | **Đã kiểm (B2)**: 9–14% ở tr. 10 — khớp, giữ |
| C4 Rohani 2024 | "Xử lý rò rỉ thông tin theo thời gian"; hơn hồi quy logistic 11 điểm, hơn ANN-LSTM 29 điểm | **SAI**: "leakage" trong bài là *target leakage* khi mã hóa biến phân loại của CatBoost, không phải rò rỉ theo thời gian. ClickTree AUC 0,80 vs hồi quy logistic 0,69 (đúng 11 điểm) nhưng **không có so sánh với ANN-LSTM** (chỉ là tài liệu bài trích). Bài là **bản arXiv chưa bình duyệt**, dự đoán đúng/sai từng câu hỏi Toán, không phải cảnh báo sinh viên | **Đã chốt (B2): bỏ C4**; lập luận rò rỉ theo thời gian dùng Kaufman 2012 (N8 trong sổ tay) |

Kết luận mục 4: mọi con số đưa vào bài báo phải lấy từ bài gốc, ghi kèm trang/bảng trong sổ tay trích dẫn (B2 ở mục 9). **Đã kiểm đủ ở B2 (2026-12-16)** — chi tiết trang/bảng: `so-tay-trich-dan.md` mục 1–2.

## 5. Điểm yếu cần điều chỉnh

### Nội dung khoa học
| # | Điểm yếu | Điều chỉnh |
|---|---|---|
| W1 | Báo cáo đồ án viết "không công trình nào trong 11 công trình sử dụng dữ liệu điểm danh" — **mâu thuẫn** với chính Bảng 2.1 (B5 dùng số buổi vắng); bài của Đặng Văn Em và cs. 2026 cũng xử lý cảnh báo học vụ trên dữ liệu thật | Viết lại khoảng trống: *chưa có hệ thống vận hành nào kết hợp điểm danh theo tiết + hoạt động LMS + kết quả học phần, xử lý tường minh dữ liệu thiếu và đánh giá theo mốc dữ liệu, bám quy chế đào tạo tín chỉ Việt Nam*. Tránh "đầu tiên", "duy nhất" |
| W2 | Kiểm chứng vòng tròn (nhóm tự đặt luật, tự tính kết quả mong đợi) | Gọi đúng tên là *kiểm chứng* (verification); bổ sung **truy vết căn cứ bên ngoài** (QĐ 336, nghiên cứu đã công bố) tách ngưỡng quy chế / ngưỡng đề xuất; ghi giới hạn "chưa đánh giá với người dùng thật" (không khảo sát — chốt 2026-12-16) |
| W3 | Trọng số 0,4/0,3/0,3 và ngưỡng báo sớm là giá trị tự đề xuất | Phân tích độ nhạy trọng số (mục 8); trích dẫn nghiên cứu về vai trò của việc đi học đầy đủ; ghi rõ là tham số khởi đầu |
| W4 | Không có câu hỏi nghiên cứu tường minh | Đặt RQ1–RQ4 (mục 7), mỗi RQ có một tiểu mục kết quả trả lời |
| W5 | Tổng quan hẹp: 11 bài, 3 bài cùng nhóm tác giả, 1 bài chưa bình duyệt, thiếu công trình kinh điển và bài Việt Nam; không có phương pháp tìm tài liệu | Mở rộng 20–25 tài liệu, nêu cách tìm (cơ sở dữ liệu, từ khóa, năm, tiêu chí chọn); bảng so sánh theo **tiêu chí** chứ không theo con số |
| W6 | So sánh độ chính xác giữa các bài là khập khiễng (đầu ra khác nhau: rớt/đậu, điểm, MSE trên dữ liệu khác nhau) | Bỏ bảng "hiệu suất" dạng số; thay bằng bảng tiêu chí: nguồn dữ liệu, giải thích được, xử lý thiếu dữ liệu, chống rò rỉ thời gian, quy trình can thiệp, triển khai thực tế |
| W7 | Nhiều chi tiết kỹ thuật phần mềm (use case, bảo mật, truy vết yêu cầu) không phải đóng góp khoa học | Chỉ giữ kiến trúc 1 hình + 1 đoạn |
| W8 | Câu khẳng định không có nguồn ("phát hiện trung bình 3–4 tháng", Civitas/EAB/Starfish) | Bỏ hoặc có nguồn |
| W9 | Số liệu cũ (484 ca kiểm thử, độ phủ đo 24/10 — trước Phase 10–12) | Đo lại trên code hiện tại, ghi ngày đo |
| W10 | Bộ dữ liệu kiểm chứng chỉ 2–4 học phần/lớp, học phần 4 ngành mượn từ KTPM | Nêu ở giới hạn; ghi "dữ liệu giả lập", không có dữ liệu cá nhân thật |

### Tự phản biện kế hoạch bản 1
| # | Thiếu sót bản 1 | Sửa ở bản 2 |
|---|---|---|
| P1 | Chưa kiểm số liệu với bài gốc | Mục 4 |
| P2 | Khảo sát chuyên gia chỉ đo "dễ dùng" (SUS), chưa thẩm định chính bộ luật | ~~CVI~~ → truy vết căn cứ 12 luật (không đủ chuyên gia — chốt 2026-12-16) |
| P3 | Chưa có phân tích độ nhạy, chưa có RQ | Mục 7, 8 |
| P4 | Ngân sách 10 bảng/hình đã đầy trước khi thêm kết quả mới | Phân bổ lại (mục 7) |
| P5 | Đề xuất trích dẫn đặc điểm "Credé 2010" nhưng chưa có bản PDF | Mọi tài liệu mới phải tải được bản gốc vào thư mục tham khảo trước khi trích |
| P6 | Chưa tính đến khổ cột 8,5 cm — ảnh màn hình đầy đủ sẽ không đọc được | Cắt vùng chi tiết cảnh báo; sơ đồ vẽ lại tối giản |
| P7 | Chưa có kế hoạch kiểm trùng lặp với báo cáo đồ án và bước góp ý nội bộ | Bước B8, B9 (mục 9) |

## 6. Thế nào là bài báo "xuất sắc" — tiêu chí đo được

| Nhóm | Đạt yêu cầu | **Xuất sắc** |
|---|---|---|
| Vấn đề, tính mới | Có khoảng trống, có mục tiêu | 3 đóng góp phát biểu được kiểm chứng, mỗi đóng góp có bằng chứng ở mục Kết quả; không có lời khẳng định quá mức |
| Câu hỏi nghiên cứu | Ngầm hiểu | 4 RQ tường minh, mỗi RQ một tiểu mục trả lời |
| Tổng quan | ≥ 10 tài liệu | 20–25 tài liệu, ≥ 80% bình duyệt, ≥ 50% từ 2020; có phương pháp tìm; bảng so sánh theo tiêu chí; trích dẫn và phân biệt rõ với Đặng Văn Em và cs. 2026 |
| Phương pháp | Mô tả luật, công thức | Tái lập được: đủ ngưỡng 12 luật, công thức (1)–(3), quy tắc gộp, mốc dữ liệu; công bố dữ liệu giả lập + kết quả mong đợi (kho mã nguồn) — có câu "Tính sẵn có của dữ liệu" |
| Kiểm chứng | Khớp bộ dữ liệu chuẩn | Khớp 100% + ca biên đúng ngưỡng + kiểm thử rò rỉ + đo lại hiệu năng |
| Thẩm định | — | 12/12 luật có bảng truy vết căn cứ; mọi tham số được phân loại quy chế / định nghĩa / đề xuất; sai lệch so với quy chế nêu thẳng (`tham-dinh-theo-can-cu.md`) |
| Khả năng giải thích | — | Phân tích đủ 6 khía cạnh XAI-ED kèm bằng chứng + chỗ còn thiếu; 9 tiêu chí giải thích đạt 100% trên toàn bộ dấu hiệu, đo bằng script tái lập được; không tuyên bố "người dùng hiểu" khi chưa đo |
| Độ nhạy | — | Thứ hạng ưu tiên ổn định khi trọng số thay đổi ±0,1 (Kendall τ, trùng lặp nhóm 10% đầu) — báo cáo trung thực dù kết quả thế nào |
| Thảo luận | Có so sánh | Giải thích vì sao không so độ chính xác trực tiếp; nêu đánh đổi chính xác – giải thích bằng bằng chứng (B3); giới hạn đầy đủ; ý nghĩa thực tiễn cho trường |
| Hình thức | Đúng mẫu | 100% bảng kiểm mục 10; 8–9 trang; hình TIFF 600 dpi đọc rõ ở khổ cột |
| Văn phong | Rõ ràng | Học thuật, nhất quán thuật ngữ (thuật ngữ tiếng Anh trong ngoặc lần đầu), không quảng cáo ("vượt trội", "hoàn hảo") |
| Liêm chính | Không đạo văn | Không chép nguyên văn báo cáo đồ án; số liệu truy được nguồn; khai báo dữ liệu giả lập, dùng AI (nếu tạp chí yêu cầu), không xung đột lợi ích |
| Duyệt trước khi nộp | GVHD đọc | GVHD + 1 giảng viên khác đọc như phản biện; sửa theo góp ý |

## 7. Dàn ý bài báo (bản 2)

**Tiêu đề (≤ 20 âm tiết, không viết tắt):**
- A. *Cảnh báo sớm rủi ro học tập có giải thích dựa trên luật nghiệp vụ và dữ liệu đa nguồn* — **ĐÃ CHỌN (người dùng chốt 2026-12-16)**
- B. *Thiết kế và thẩm định hệ thống cảnh báo sớm rủi ro học tập có khả năng giải thích*

**Từ khóa (ABC):** *cảnh báo sớm, dữ liệu thiếu, luật nghiệp vụ, phân tích học tập, rủi ro học tập*

**Câu hỏi nghiên cứu:**
- RQ1. Bộ luật và điểm rủi ro có cho kết quả đúng đặc tả và không dùng dữ liệu tương lai không? (kiểm chứng)
- RQ2. Bộ luật có căn cứ quy chế và căn cứ nghiên cứu đến mức nào, ngưỡng nào còn là đề xuất? (truy vết căn cứ)
- RQ3. Mỗi cảnh báo có mang đủ thông tin để giải thích và dẫn tới hành động không? (khung XAI-ED + kiểm đầy đủ G1–G9)
- RQ4. Thứ hạng ưu tiên nhạy thế nào với trọng số, và hệ thống chạy được ở quy mô toàn trường không? (độ nhạy + hiệu năng)

| Mục | Nội dung chính | Số từ |
|---|---|---|
| Tóm tắt | Mục đích → phương pháp (12 luật, 4 nguồn, điểm rủi ro chia lại trọng số, mốc dữ liệu, truy vết căn cứ quy chế, phân tích khả năng giải thích) → kết quả (số liệu RQ1–RQ4) → ý nghĩa | 180 |
| **1. Đặt vấn đề** | Bối cảnh; tổng quan theo 3 hướng + cách tìm tài liệu; khoảng trống (viết lại theo W1); mục tiêu; RQ; 3 đóng góp | 900 |
| **2. Phương pháp** | 2.1 Thiết kế nghiên cứu (khoa học thiết kế) và bối cảnh · 2.2 Dữ liệu, đơn vị phân tích, định nghĩa rủi ro · 2.3 Bộ luật · 2.4 Điểm rủi ro (1)–(3), mức đủ dữ liệu · 2.5 Đánh giá theo mốc dữ liệu, gộp cảnh báo · 2.6 Kiến trúc · 2.7 Phương pháp đánh giá RQ1–RQ4 (bộ chuẩn, truy vết căn cứ, khung XAI-ED + kiểm đầy đủ giải thích, độ nhạy, hiệu năng; nêu rõ chưa có đánh giá người dùng) | 2.000 |
| **3. Kết quả và thảo luận** | 3.1 RQ1 · 3.2 RQ2 · 3.3 RQ3 (kèm hình cảnh báo minh họa) · 3.4 RQ4 · 3.5 Thảo luận (so sánh, đánh đổi, giới hạn, ý nghĩa) | 1.400 |
| **4. Kết luận** | Ý nghĩa, hướng phát triển; không lặp số liệu, không trích dẫn | 250 |

**Ngân sách bảng + hình (9/10, chừa 1):**
| # | Nội dung |
|---|---|
| Bảng 1 | So sánh công trình liên quan theo tiêu chí (W6) |
| Bảng 2 | Bộ 12 luật rút gọn + truy vết (điều kiện, mức, căn cứ quy chế / nghiên cứu, loại ngưỡng) — trả lời RQ2 |
| Bảng 3 | Kết quả kiểm chứng RQ1 (theo mốc + nhóm ca biên) |
| Bảng 4 | Kiểm đầy đủ thành phần giải thích G1–G9 (bộ chuẩn, 5.000 SV) — RQ3; phân tích XAI-ED viết thành đoạn văn |
| Bảng 5 | Hiệu năng 5.000 sinh viên |
| Hình 1 | Kiến trúc + luồng dữ liệu (nạp tệp / Moodle → đánh giá → cảnh báo → Cố vấn học tập) |
| Hình 2 | Trình tự một lần đánh giá theo mốc dữ liệu + vòng đời cảnh báo |
| Hình 3 | Vùng chi tiết một cảnh báo (luật, số liệu, ngày dữ liệu, phiên bản ngưỡng) |
| Hình 4 | Độ nhạy thứ hạng theo trọng số |

Bảng nguồn dữ liệu và thành phần điểm rủi ro viết thành đoạn văn + công thức.

## 8. Thực nghiệm bổ sung

### 8.1 Thẩm định theo căn cứ (RQ2, RQ3) — thay khảo sát, chốt 2026-12-16
- **Lý do:** nhóm chỉ liên hệ được 1 giảng viên (đồng tác giả) → không đủ ≥ 3 chuyên gia độc lập cho CVI; không khảo sát sinh viên.
- **(A) Truy vết căn cứ** 12 luật: điều khoản QĐ 336 (đã đọc bản gốc), nghiên cứu đã mở bản gốc, phân loại từng tham số (quy chế / định nghĩa / đề xuất), nêu sai lệch với quy chế.
- **(B) Phân tích theo khung XAI-ED** (Khosravi và cs. 2022 [N4], 6 khía cạnh, cách bài gốc tự áp khung lên 4 công cụ) — bằng chứng + chỗ còn thiếu.
- **(C) Kiểm đầy đủ giải thích** G1–G9 bằng script trên mọi dấu hiệu (bộ chuẩn + 5.000 SV).
- **(D, tùy chọn)** rà soát nội bộ của GVHD (`gop-y-gvhd.md`) — không đưa vào Kết quả.
- Kết quả: `tham-dinh-theo-can-cu.md`. Giới hạn ghi trong bài: chưa đo mức hiểu và mức dễ dùng với người dùng thật → hướng phát triển.

### 8.2 Phân tích độ nhạy trọng số (RQ4) — chạy trên DB `ewars_perf` 5.000 sinh viên
- Đổi (w₁, w₂, w₃) quanh (0,4; 0,3; 0,3) theo lưới ±0,1 (giữ tổng = 1) và phương án trọng số bằng nhau.
- Đo: Kendall τ giữa thứ hạng mới và gốc; tỷ lệ trùng nhóm 10% điểm cao nhất; số sinh viên đổi mức đủ dữ liệu (phải bằng 0).
- Viết script đọc, không ghi DB; kết quả → Hình 4.
- Bổ sung 2026-12-16 (rà trước khi làm B5):
  - Trọng số chỉ đổi **thứ tự ưu tiên**, không đổi mức cảnh báo (mức = mức cao nhất của các luật) và không đổi mức đủ dữ liệu → nêu là tính chất thiết kế, chỉ đo để xác nhận (kỳ vọng 0 thay đổi), không coi là kết quả.
  - Dữ liệu `ewars_perf` do chính nhóm sinh ngẫu nhiên → độ nhạy phản ánh bộ sinh dữ liệu. Chạy thêm trên bộ demo v4 (110 SV, mốc 20/11/2025 có đủ 3 nhóm) và ghi giới hạn.
  - Đo thêm: số SV vào/ra nhóm 10% và 20% đầu; với SV mức `PARTIAL` tách riêng (trọng số chia lại).
  - Lưu script ở `scripts/` (ví dụ `weight-sensitivity.ts`), kết quả ở `docs/bai-bao/do-nhay-trong-so.md` + dữ liệu vẽ Hình 4.

### 8.3 Đo lại (RQ1, RQ4)
Số ca kiểm thử, độ phủ, nghiệm thu bộ v4 theo luật và theo mốc, hiệu năng — trên code hiện tại.

## 9. Kế hoạch thực hiện (~4–5 tuần)

| Bước | Việc | Sản phẩm | Ai | Tuần |
|---|---|---|---|---|
| B0 | ~~Xác nhận email + tác giả liên hệ~~ (xong); hỏi GVHD về khai báo AI, tài trợ | Mục 1 | Người dùng | 1 |
| B1 | ~~Đo lại số liệu (8.3)~~ **xong 2026-12-16** | `so-lieu-do-lai.md` | Agent | 1 |
| B2 | ~~Sổ tay trích dẫn: mỗi tài liệu ghi số liệu dùng + trang/bảng; sửa mục 4; tìm thêm 10–14 tài liệu bình duyệt~~ **xong 2026-12-16**; còn tải PDF vào thư mục tham khảo (chờ người dùng, câu hỏi 7 mục 0) | `so-tay-trich-dan.md` + danh sách Vancouver | Agent tìm, người dùng tải bài bị khóa | 1–2 |
| B3 | ~~Soạn phiếu khảo sát + kịch bản dùng thử~~ **bỏ 2026-12-16** (lưu `_khong-dung/`) | — | — | — |
| B4 | ~~Thẩm định theo căn cứ (thay khảo sát)~~ **xong 2026-12-16** | `tham-dinh-theo-can-cu.md`, Bảng 2, Bảng 4 | Agent | 2 |
| B5 | ~~Phân tích độ nhạy (8.2)~~ **xong 2026-12-16** | Hình 4, `do-nhay-trong-so.md` | Agent | 2 |
| B6 | ~~Vẽ Hình 1–3 (SVG → TIFF 600 dpi)~~ **xong 2026-12-16** | `docs/bai-bao/hinh/` | Agent | 2 |
| B7 | Viết bản thảo Word trên tệp mẫu tạp chí | `docs/bai-bao/Bai-bao-CTUT-EWARS.docx` | Agent | 3 |
| B8 | Tự phản biện theo mục 6 + bảng kiểm mục 10; kiểm trùng lặp với báo cáo đồ án | Bản v2 | Agent | 3–4 |
| B9 | GVHD + 1 giảng viên khác đọc; sửa | Bản v3 | Người dùng | 4 |
| B10 | Hiệu đính khối tiếng Anh, xuất TIFF, nộp | Hồ sơ nộp | Người dùng | 5 |

## 10. Bảng kiểm trước khi nộp

- [ ] Tiêu đề ≤ 20 âm tiết, không viết tắt; tóm tắt 150–200 từ, không trích dẫn; từ khóa 3–5 xếp ABC
- [ ] Đủ 4 mục bắt buộc đúng tên, định dạng 3 cấp; có RQ1–RQ4 và tiểu mục trả lời từng RQ
- [ ] Thân bài 2 cột, TNR 12, Single, 3 pt/3 pt, thụt 0,5 cm, lề 2/2/2/3 cm; 5–10 trang
- [ ] Bảng + hình ≤ 10, được nhắc trong văn bản trước khi xuất hiện; tiêu đề bảng trên, hình dưới, đậm, canh giữa; hình là Picture; có TIFF > 500 dpi; chữ trong hình đọc được ở khổ cột
- [ ] Công thức đánh số và được dẫn chiếu
- [ ] ≥ 20 tài liệu Vancouver, mỗi tài liệu đã mở bản gốc; số liệu trích có trong sổ tay trích dẫn; không trích dẫn trong Kết quả/Kết luận; `[1], [2]` từng ngoặc
- [ ] Không còn mô tả sai ở mục 4 (đặc biệt C4, B3, câu "không công trình nào dùng điểm danh")
- [ ] Mọi số liệu khớp lần đo mới nhất, có ngày đo
- [ ] Ghi rõ dữ liệu giả lập; nêu giới hạn "chưa đánh giá với người dùng thật"; không nêu MSSV thật
- [ ] Khối tiếng Anh: Title (hoa chữ đầu, nghiêng), Abstract, Keywords
- [ ] Lời cảm ơn + cam kết không xung đột lợi ích (+ khai báo AI nếu cần)
- [ ] GVHD và 1 giảng viên khác đã đọc
