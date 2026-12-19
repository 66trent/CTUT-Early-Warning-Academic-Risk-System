# B2 — Sổ tay trích dẫn

> Lập 2026-12-16. Mỗi số liệu định đưa vào bài báo phải có ở đây, kèm **trang in trên bài** (không phải số trang PDF) và bảng/hình. Cột "Bản gốc": **Đã mở** = agent đã đọc toàn văn PDF và kiểm số; **Truy cập mở** = có bản miễn phí, chưa tải; **Bị khóa** = người dùng tải qua thư viện trường. Không trích số nào khi bản gốc chưa ở trạng thái "Đã mở".
> Thư mục bản gốc: `E:\ctuet\NCKH\tai lieu nghien cuu lien quan tham khao\`. Quy định trích dẫn: Vancouver, `[n]` theo thứ tự xuất hiện, mỗi nguồn 1 ngoặc, > 3 tác giả ghi 3 người + `et al.`, không trích trong Kết quả / Kết luận.

## 1. Sửa mục 4 của kế hoạch sau khi kiểm lại toàn văn

| Bài | Kết luận kiểm lại | Xử lý |
|---|---|---|
| A2 Jayaprakash | **Khớp.** 87,04% / 84,82% / 12,80% = hồi quy logistic, lấy mẫu lại 100%, Bảng 2 tr. 23 (accuracy / recall / FP rate; precision chỉ 32,96%). Báo động giả trường đối tác trung bình 26%, cao nhất 43% (tr. 35); recall NCAT kỳ thu 2012 45–56% (tr. 35) | Giữ. Nếu dùng 87,04% phải nêu kèm precision 32,96% (2/3 cảnh báo là báo động giả) |
| A5 Plak | **Khớp.** Hình 2 tr. 138: MAE ALM 17,6% · LM 18,4% · SVM 18,2% · RF 19,6% (dự báo bỏ học, mẫu kiểm định khóa 2014) | Giữ |
| B3 Liang | "Giảm 81% số luật" **không có** trong bài. MSE HBRB-I 5,8259 ; BPNN 4,4335 (bảng tr. 19); tác giả viết BPNN chính xác hơn (tr. 22) | Bỏ "81%"; dùng làm bằng chứng đánh đổi chính xác – giải thích |
| C1 Jokhan | "69% → 81%" **không có** trong bài. Có: số lần đăng nhập/tuần tăng ~21%, tỷ lệ hoàn thành hoạt động tăng ~12% sau khi đưa EWS vào tuần 4 (tr. 7, Bảng 1–2, so trước/sau, không có nhóm đối chứng); R² hiệu chỉnh 0,608 (Bảng 3, tr. 8) | Bỏ "69% → 81%". Bản đăng chính thức: *Stud High Educ* 2019; 44(11): 1900-1911 (bản trong thư mục là bản online 2018, trang 1–12) |
| C2 Akçapınar | **Khớp.** 24/27 SV rớt (89%) bằng kNN (tr. 12); tuần 3 dự báo đúng 74% (tóm tắt, tr. 1); rời rạc hóa tăng độ chính xác 9–14% (tr. 10) | Giữ |
| C4 Rohani | arXiv chưa bình duyệt; "leakage" là *target leakage* của mã hóa CatBoost (tr. 6–7); AUC 0,80 vs hồi quy logistic 0,69 trên tập kiểm định (tr. 10); không có so sánh ANN-LSTM | **Bỏ khỏi danh mục.** Lập luận rò rỉ theo thời gian dùng Kaufman 2012 (mục 3) |
| B5 Zhou | 361 → 36 luật (−90%), tham số 1.807 → 216 (Bảng 6, tr. 12–13). Tập 500 mẫu là **hồ sơ xin học sau đại học** (GRE, CGPA), không phải kết quả học phần; tập 2.392 mẫu chọn Study Time + **Absences** (tr. 13) | Ghi đúng loại dữ liệu; câu "không công trình nào dùng điểm danh" phải bỏ (W1) |

## 2. Tài liệu đã có — chi tiết dùng được

Ký hiệu cột "Dùng ở": ĐVĐ = Đặt vấn đề (tổng quan), PP = Phương pháp, TL = Thảo luận.

### A2 — Jayaprakash 2014 · Bản gốc: Đã mở · Bình duyệt
`Jayaprakash SM, Moody EW, Lauría EJM, et al. Early alert of academically at-risk students: An open source analytics initiative. J Learn Anal. 2014; 1(1): 6-47.`
- Dữ liệu: LMS (Sakai) + hệ thống quản lý sinh viên (nhân khẩu, điểm đầu vào, GPA tích lũy) của Marist College; 4 thuật toán (hồi quy logistic, SVM, Naïve Bayes, J48), Bảng 1 tr. 16.
- Lớp "rủi ro" chiếm ~7% (Bảng 2 tr. 23) → không lấy mẫu lại thì recall chỉ 31,1%.
- Triển khai thật ở 4 trường đối tác + can thiệp (Academic Alert Reports). Recall trung bình ~74,5% ở các báo cáo (tr. 34); báo động giả 26% / 43% (tr. 35).
- Dùng ở: ĐVĐ (hướng 1: mô hình dự báo + can thiệp), TL (báo động giả cao → cần giải thích để Cố vấn học tập tự lọc).

### A3 — Hu 2014 · Đã mở · Bình duyệt
`Hu YH, Lo CL, Shih SP. Developing early warning systems to predict students' online learning performance. Comput Human Behav. 2014; 36: 469-478.`
- 300 sinh viên 1 khóa trực tuyến, 284 đạt / **16 rớt** (5,3%) (tr. 471); lấy mẫu lại lớp "Fail" rồi kiểm định chéo 10 phần (tr. 473); AdaBoost + CART đạt 0,972 / 0,978 / 0,980 ở 3 tập (tr. 474).
- Dùng ở: TL — độ chính xác rất cao trên dữ liệu mất cân bằng, lấy mẫu lại trước khi chia tập → không so độ chính xác trực tiếp.

### A4 — Howard 2018 · Đã mở · Bình duyệt
`Howard E, Meehan M, Parnell A. Contrasting prediction methods for early warning systems at undergraduate level. Internet High Educ. 2018; 37: 66-75.`
- 8 phương pháp, 1 học phần thống kê; BART dự báo điểm cuối kỳ ở tuần 6/12 với MAE ~6,5 **điểm phần trăm** (tóm tắt, tr. 66); tuần 5–6 là thời điểm tối ưu.
- Dùng ở: ĐVĐ (thời điểm cảnh báo giữa kỳ), TL (mốc dữ liệu giữa kỳ của hệ thống).

### A5 — Plak 2022 · Đã mở · Bình duyệt
`Plak S, Cornelisz I, Meeter M, et al. Early warning systems for more effective student counselling in higher education: Evidence from a Dutch field experiment. High Educ Q. 2022; 76(1): 131-152.`
- Thực nghiệm ngẫu nhiên 758 sinh viên năm nhất (49% của 1.577, tr. 134–135); mô hình ALM dự báo bỏ học MAE 17,6% (Hình 2, tr. 138); tư vấn có EWS **không giảm bỏ học, không cải thiện kết quả** (tóm tắt tr. 131); tác giả đề xuất cần phản hồi có thể hành động và quy trình tư vấn khuyến nghị.
- Dùng ở: ĐVĐ (dự báo đúng chưa đủ), TL (lý do thiết kế cảnh báo kèm lý do + quy trình can thiệp). **Trích dẫn quan trọng nhất.**

### B2 — Liu 2024 (Auto-BRB) · Đã mở · Bình duyệt
`Liu M, He W, Zhou G, et al. A new student performance prediction method based on belief rule base with automated construction. Mathematics. 2024; 12(15): 2418.`
- Dữ liệu UCI Student Performance (học sinh **trung học** Bồ Đào Nha, tr. 12); MSE 1,8505, R² 0,8198 (tr. 15–16); tập thứ hai MSE 4,1293 (tr. 20).
- Dùng ở: ĐVĐ (hướng 2: luật giải thích được), TL (thử trên dữ liệu công khai nhỏ, chưa triển khai).

### B3 — Liang 2024 (HBRB-I) · Đã mở · Bình duyệt
`Liang M, Zhou G, He W, et al. A student performance prediction model based on hierarchical belief rule base with interpretability. Mathematics. 2024; 12(14): 2296.`
- Kiểm tên bài đầy đủ khi viết (trang 1 bản PDF). Dữ liệu Kaggle "student performance – multiple linear regression" (tr. 24). MSE HBRB-I 5,8259; BPNN 4,4335 (tr. 19); "BPNN chính xác hơn HBRB-I" (tr. 22).
- Dùng ở: TL — đánh đổi chính xác – giải thích, có bằng chứng của chính nhóm BRB.

### B4 — Zhang 2024 · Đã mở · Bình duyệt (dự phòng — cùng nhóm tác giả B2, B3)
`Zhang Z, Deng Q, He W, et al. A new method based on belief rule base with balanced accuracy and interpretability for student achievement prediction. Mathematics. 2024; 12(20): 3283.`
- Cùng bộ Kaggle với B3 (tr. 12, 20); MSE 0,0246 (tr. 14); tăng 51,67% so với BRB-Bai (tr. 17).

### B5 — Zhou 2025 (IBRB-C) · Đã mở · Bình duyệt
`Zhou W, Li Y, Li J, et al. A student academic performance prediction model based on the interval belief rule base. Sci Rep. 2025; 15: 30607.`
- Xem mục 1. MSE 0,0024 (hồ sơ sau đại học) và 0,1014 (GPA, 2.392 mẫu) (tóm tắt tr. 1).
- Dùng ở: ĐVĐ — có dùng số buổi vắng làm thuộc tính đầu vào.

### C1 — Jokhan 2019 · Đã mở (bản online 2018) · Bình duyệt
`Jokhan A, Sharma B, Singh S. Early warning system as a predictor for student performance in higher education blended courses. Stud High Educ. 2019; 44(11): 1900-1911.`
- EWS là plug-in **Moodle** tự phát triển, học phần năm nhất UU100, Đại học Nam Thái Bình Dương; 1.403 sinh viên sau làm sạch (tr. 7); đưa vào tuần 4; hồi quy 2 biến (đăng nhập/tuần, tỷ lệ hoàn thành), R² hiệu chỉnh 0,608 (tr. 8).
- Dùng ở: ĐVĐ (EWS dựa Moodle, chỉ số đơn giản, sinh viên tự thấy tiến độ).

### C2 — Akçapınar 2019 · Đã mở · Bình duyệt
`Akçapınar G, Altun A, Aşkar P. Using learning analytics to develop early-warning system for at-risk students. Int J Educ Technol High Educ. 2019; 16: 40.`
- 76 sinh viên năm 2, 1 học phần; dữ liệu tương tác trực tuyến tuần 3, 6, 9, 12, 14; kNN dự báo đúng 89% sinh viên rớt (24/27) cuối kỳ (tr. 12); tuần 3: 74% (tr. 1).
- Dùng ở: ĐVĐ (cảnh báo càng sớm càng kém chính xác).

### Đặng Văn Em 2026 · Đã mở · Bình duyệt (tạp chí trong nước) — bản ở `E:\do_an_3\`
`Đặng Văn Em, Võ Ngọc Minh, Nguyễn Thị Hảo. Mô hình cảnh báo sớm trong quản lý rủi ro học tập của sinh viên tại các cơ sở giáo dục đại học. Tạp chí Khoa học Quản lý Giáo dục. 2026; Số đặc biệt (tháng 5): 223-230.`
- Thiết kế phát triển mô hình + nghiên cứu trường hợp 1 trường công lập kỹ thuật – CNTT, 8.000–10.500 sinh viên, dữ liệu 2020–2025 (tr. 223, 225); mô hình 5 thành phần (dữ liệu, cảnh báo, bảng điều khiển, can thiệp, phản hồi cải tiến); dữ liệu đầu vào 4 nhóm gồm cả vắng học/thi, tương tác trực tuyến, học phí (tr. 226); 3 mức rủi ro (tr. 226); **"không đi sâu vào kỹ thuật bên trong hệ thống"** (tr. 225). Kết quả mô tả: tỷ lệ buộc thôi học trong nhóm được cảnh báo 54,18% → 13,10%; trên tổng số sinh viên 3,33% → 1,81% (tr. 223, Bảng 1 tr. 227); tác giả nói rõ không khẳng định nhân quả (tr. 225).
- Phân biệt với bài của nhóm: họ = mô hình **quản lý**, dữ liệu thật, không mô tả kỹ thuật; nhóm = **kỹ thuật bộ luật** tái lập được (ngưỡng, thiếu dữ liệu, mốc dữ liệu), dữ liệu giả lập + thẩm định chuyên gia. Hai bài bổ sung cho nhau.
- Dùng ở: ĐVĐ (bối cảnh Việt Nam), TL.

## 3. Tài liệu mới đề xuất (tra cứu 2026-12-16)

**Cách tìm (ghi vào mục 1 bài báo):** công cụ tìm kiếm web học thuật, Google Scholar, ScienceDirect, SpringerLink, MDPI, cổng Tạp chí Khoa học Trường ĐH Cần Thơ; từ khóa *early warning system, at-risk students, learning analytics, Moodle, belief rule base, interpretable, data leakage, content validity index, System Usability Scale*, tiếng Việt *cảnh báo sớm, cảnh báo học vụ, dự báo kết quả học tập*; ưu tiên 2019–2026 và bài kinh điển về phương pháp; tiêu chí chọn: bình duyệt, giáo dục đại học, có dữ liệu thực nghiệm hoặc là chuẩn phương pháp được dùng trong bài.

Thông tin thư mục dưới đây đã đối chiếu qua trang nhà xuất bản / PubMed / DBLP; **số liệu chỉ trích sau khi mở bản gốc**.

| Mã | Vancouver | Dùng ở / để nói gì | Bản gốc |
|---|---|---|---|
| N1 | `Alyahyan E, Düştegör D. Predicting academic success in higher education: literature review and best practices. Int J Educ Technol High Educ. 2020; 17: 3.` | ĐVĐ: tổng quan dự báo thành công học tập, phân cấp dự báo (bằng cấp / năm / học phần / bài thi) | **Đã tải** `N1 Alyahyan 2020.pdf` (SpringerOpen) |
| N2 | `Bañeres D, Rodríguez ME, Guerrero-Roldán AE, et al. An early warning system to detect at-risk students in online higher education. Appl Sci. 2020; 10(13): 4427.` | ĐVĐ: EWS triển khai thật (UOC), chỉ dùng điểm, có bảng điều khiển + giảng viên gửi phản hồi sớm | **Đã tải** `N2 Baneres 2020.pdf` (MDPI) |
| N3 | `Ifenthaler D, Yau JYK. Utilising learning analytics to support study success in higher education: a systematic review. Educ Technol Res Dev. 2020; 68(4): 1961-1990.` | ĐVĐ/TL: bằng chứng phân tích học tập hỗ trợ thành công học tập còn hạn chế | **Đã tải** `N3 Ifenthaler 2020.pdf` (Springer) |
| N4 | `Khosravi H, Shum SB, Chen G, et al. Explainable artificial intelligence in education. Comput Educ Artif Intell. 2022; 3: 100074.` | ĐVĐ/TL: khả năng giải thích là điều kiện tin tưởng trong giáo dục | **Đã tải** `N4 Khosravi 2022.pdf` (kho UTS, 12,7 MB) |
| N5 | `Rudin C. Stop explaining black box machine learning models for high stakes decisions and use interpretable models instead. Nat Mach Intell. 2019; 1(5): 206-215.` | PP/TL: quyết định ảnh hưởng lớn nên dùng mô hình tự giải thích được → lý do chọn luật | **Đã tải 2026-12-16** `N5 Rudin 2019 arXiv.pdf` (bản arXiv v3 của tác giả, 22/9/2019). Dùng: lập luận "dùng mô hình tự giải thích được thay vì giải thích hậu kiểm hộp đen" (tóm tắt) |
| N6 | `Credé M, Roch SG, Kieszczynka UM. Class attendance in college: A meta-analytic review of the relationship of class attendance with grades and student characteristics. Rev Educ Res. 2010; 80(2): 272-295.` | PP: căn cứ trọng số điểm danh lớn nhất (W3) — tương quan đi học với điểm học phần, GPA | **Đã tải 2026-12-16** `N6 Crede 2010.pdf` (bản nhà xuất bản do ĐH Arkansas đăng, lấy qua Internet Archive). Đã kiểm: tóm tắt tr. 272 và Bảng 1 tr. 279 — tương quan đi học với điểm học phần r = 0,44 (k = 69, N = 21.195), với GPA r = 0,41 (k = 33, N = 9.243); dự báo tốt hơn SAT, GPA phổ thông; giải thích phần phương sai riêng lớn (tr. 272) |
| N7 | `Conijn R, Snijders C, Kleingeld A, et al. Predicting student performance from LMS data: A comparison of 17 blended courses using Moodle LMS. IEEE Trans Learn Technol. 2017; 10(1): 17-29.` | ĐVĐ/TL: dữ liệu Moodle khó chuyển giữa học phần, ít giá trị thêm khi đã có điểm giữa kỳ → lý do kết hợp nhiều nguồn + luật theo quy chế | **Đã tải 2026-12-16** `N7 Conijn 2017.pdf` (bản thảo đã sửa của tác giả, kho Tilburg `pure.uvt.nl` — số trang theo bản in IEEE, trích theo mục). Đã kiểm (tóm tắt): 17 học phần, 4.989 SV, 1 trường, Moodle; khả năng chuyển mô hình giữa học phần thấp; dữ liệu LMS ít giá trị thêm khi cần can thiệp sớm hoặc đã có điểm bài đánh giá giữa chừng |
| N8 | `Kaufman S, Rosset S, Perlich C, et al. Leakage in data mining: Formulation, detection, and avoidance. ACM Trans Knowl Discov Data. 2012; 6(4): 15.` | PP: định nghĩa rò rỉ dữ liệu, nguyên tắc tách "học – dự báo" theo thời điểm → mốc dữ liệu `asOf` | **Đã tải 2026-12-16** `N8 Kaufman 2011.pdf` = **bản hội nghị KDD 2011** (bản tác giả, 8 trang, chưa có bản TKDD 2012). → **Trích bản KDD 2011**: `Kaufman S, Rosset S, Perlich C. Leakage in data mining: Formulation, detection, and avoidance. In: Proceedings of the 17th ACM SIGKDD International Conference on Knowledge Discovery and Data Mining. San Diego: ACM; 2011. p. 556-563.` Đã kiểm: định nghĩa rò rỉ (tóm tắt tr. 556), tách "học – dự báo" theo thời điểm (learn-predict separation, mục 5, tr. 560–562) |
| N9 | `Hevner AR, March ST, Park J, et al. Design science in information systems research. MIS Q. 2004; 28(1): 75-105.` | PP 2.1: khung nghiên cứu khoa học thiết kế (xây dựng + đánh giá hiện vật) | **Đã tải 2026-12-16** `N9 Hevner 2004.pdf` (toàn văn tr. 75–105, bản đăng trên trang seminar ĐH Temple). Đã kiểm: 7 nguyên tắc nghiên cứu khoa học thiết kế, Bảng 1 tr. 83 (thiết kế là hiện vật, đánh giá thiết kế, đóng góp…); phương pháp đánh giá thiết kế (tr. 85–87) |
| ~~N10~~ (bỏ 2026-12-16 — không khảo sát) | `Polit DF, Beck CT, Owen SV. Is the CVI an acceptable indicator of content validity? Appraisal and recommendations. Res Nurs Health. 2007; 30(4): 459-467.` | PP 2.7: I-CVI ≥ 0,78, S-CVI/Ave ≥ 0,90 | Bị khóa (Wiley) |
| ~~N11~~ (bỏ 2026-12-16 — không khảo sát) | `Brooke J. SUS: A "quick and dirty" usability scale. In: Jordan PW, Thomas B, Weerdmeester BA, et al., editors. Usability evaluation in industry. London: Taylor & Francis; 1996. p. 189-194.` | PP 2.7: thang SUS 10 câu, cách tính điểm 0–100 | Bị khóa (chương sách) |
| ~~N12~~ (bỏ 2026-12-16 — không khảo sát) | `Bangor A, Kortum PT, Miller JT. An empirical evaluation of the System Usability Scale. Int J Hum Comput Interact. 2008; 24(6): 574-594.` | PP/KQ: diễn giải điểm SUS (mốc ~68) | Bị khóa (Taylor & Francis) |
| N13 | `Lưu Hoài Sang, Trần Thanh Điện, Nguyễn Thanh Hải, Nguyễn Thái Nghe. Dự báo kết quả học tập bằng kỹ thuật học sâu với mạng nơ-ron đa tầng. Tạp chí Khoa học Trường Đại học Cần Thơ. 2020; 56(3A): 20-28.` | ĐVĐ: nghiên cứu Việt Nam theo hướng dự báo bằng học máy | **Đã tải** `N13 Luu Hoai Sang 2020.pdf` (ctujsvn). Đã sửa theo trang 1 bản gốc: số **3A**, thứ tự tác giả Sang – Điện – Hải – Nghe; DOI 10.22144/ctu.jvn.2020.049 |
| N14 | `Bộ Giáo dục và Đào tạo. Thông tư số 08/2021/TT-BGDĐT ngày 18/3/2021 ban hành Quy chế đào tạo trình độ đại học. Hà Nội; 2021.` | PP 2.3: căn cứ cảnh báo kết quả học tập (Điều 11), cấm thi khi vắng quá 20% | **Đã tải** `N14 Thong tu 08-2021-TT-BGDDT.pdf` — bản quét văn bản gốc có chữ ký, 22 trang (vbpl.vn chặn tải tự động; lấy bản trường SPNTTW đăng lại). Ảnh quét, không trích được chữ → đọc bằng mắt khi viết mục 2.3 |
| N15 | `Trường Đại học Kỹ thuật – Công nghệ Cần Thơ. Quyết định số 336/QĐ-ĐHKTCN ngày 03/4/2025 về việc ban hành Quy chế đào tạo trình độ đại học. Cần Thơ; 2025.` — **đã xác nhận** qua Sổ tay sinh viên 2026 (tr. 16) và trang 1 bản gốc (Google Drive của trường, 21 trang). Điều 2: thay QĐ 400/QĐ-ĐHKTCN ngày 01/9/2021 | PP 2.3: thang quy đổi (A = 3,8), ngưỡng Điều 11 | **Đã tải** `N15 QD 336-QD-DHKTCN 2025 Quy che dao tao.pdf` (bản quét 21 trang, Google Drive của trường; chỉ trang 1 có lớp chữ — đọc bằng ảnh) |
| N17 | `Trường Đại học Kỹ thuật – Công nghệ Cần Thơ. Quyết định số 422/QĐ-ĐHKTCN ngày 12/5/2025 ban hành Quy định tổ chức thi, kiểm tra đánh giá học phần. Cần Thơ; 2025.` | Nơi nhiều khả năng có điều kiện dự thi (vắng > 20%) — **chưa có bản gốc** | Sổ tay 2026 chỉ ghi số hiệu, không có đường dẫn |
| N16 | `Trường Đại học Kỹ thuật – Công nghệ Cần Thơ. Sổ tay sinh viên. Cần Thơ: Trường Đại học Kỹ thuật – Công nghệ Cần Thơ; [năm — cần xác nhận].` (không ghi năm in; văn bản mới nhất bên trong ngày 01/12/2021) | Dự phòng — chỉ dùng nếu không trích được bản gốc Quy chế 336; xem mục 3b | `E:\do_an_3\So-tay-sinh-vien.pdf` (người dùng cung cấp 2026-12-16) |

Dự phòng (thêm nếu còn chỗ, không bắt buộc): `Baker RS, Hawn A. Algorithmic bias in education. Int J Artif Intell Educ. 2022; 32(4): 1052-1092.` (TL — thiên lệch thuật toán) · `Wong BTM, Li KC. A review of learning analytics intervention in higher education (2011–2018). J Comput Educ. 2020; 7(1): 7-28.` (kiểm tên tác giả qua DOI 10.1007/s40692-019-00143-7) · `Lynn MR. Determination and quantification of content validity. Nurs Res. 1986; 35(6): 382-385.` (gốc của ngưỡng CVI theo số chuyên gia).

### 3b. Sổ tay sinh viên (N16) — đối chiếu với quy chế dự án dùng

Sổ tay (bản PDF cũ) trích **Quy chế đào tạo trình độ đại học ban hành kèm Quyết định 400/QĐ-ĐHKTCN ngày 01/9/2021** (tr. 5–25 của sổ tay), KHÔNG phải Quy chế 336/QĐ-ĐHKTCN (03/4/2025) mà dự án và `docs/rules/08` đang dẫn. **Cập nhật 2026-12-16:** Sổ tay sinh viên 2026 (Canva, người dùng gửi) chỉ liệt kê số hiệu văn bản; xác nhận QĐ 336 (03/4/2025) là quy chế đào tạo hiện hành và **thay QĐ 400/2021** (Điều 2 QĐ 336) → bảng dưới chỉ còn giá trị tham khảo; số liệu bài báo lấy từ bản gốc QĐ 336. Đối chiếu với QĐ 400:

| Nội dung | QĐ 400/2021 (sổ tay) | Dự án (theo Quy chế 336/2025) | Kết luận |
|---|---|---|---|
| Thang điểm chữ (Điều 9.3) | A+ 9,5–10 … D 4,0–4,9; F < 4,0 | Như nhau | Khớp |
| Quy đổi hệ 4 (Điều 10.2) | A+ 4,0 · **A 3,8** · B+ 3,5 · B 3,0 · C+ 2,5 · C 2,0 · D+ 1,5 · D 1,0 · F 0 | Như nhau | Khớp |
| Cảnh báo học tập (Điều 11.1) | a) TC không đạt > 50% TC đăng ký trong HK, hoặc nợ đọng > 24 TC; b) ĐTB HK < 0,8 (HK đầu khóa) / < 1,0; c) ĐTB tích lũy < 1,2 / 1,4 / 1,6 / 1,8 theo trình độ năm; d) không đăng ký học | ACA-02 (> 50%), ACA-03 (< 0,8 / < 1,0); không làm nợ đọng, ĐTB tích lũy | Khớp phần đã làm; c) và nợ đọng là giới hạn đã ghi |
| Buộc thôi học (Điều 11.2) | Cảnh báo 2 lần liên tiếp | Không xét (ngoài phạm vi) | — |
| Học kỳ (Điều 7.1) | **2 học kỳ chính** × 15 tuần + kỳ phụ | **3 học kỳ chính**, không hè | **Lệch** — cần người dùng xác nhận Quy chế 336 thay QĐ 400 |
| Tiết học | 1 tiết = 50 phút (Bảng 2) | 1 tiết = 50 phút (Moodle, Phase 10) | Khớp — có thể trích làm căn cứ quy đổi phút → tiết |
| Vắng > 20% bị cấm thi | **Không có** trong phần sổ tay trích | ATT-01 ghi "căn cứ quy chế" | **Chưa có nguồn** — cần chỉ ra điều khoản (Quy chế 336? đề cương học phần?) |

Việc cho bài báo: mục 2.3 dẫn bản gốc Quy chế 336 (N15); chỉ dùng N16 nếu không có bản 336, và khi đó phải sửa "3 học kỳ" cho khớp. Câu "vắng > 20% bị cấm thi" chưa được ghi vào bài cho tới khi có điều khoản.

### 3c. Quy chế 336/2025 (N15) — các điều dùng cho bài báo (đọc bản gốc 2026-12-16)

Số trang = số in ở đầu trang văn bản (trang 1 của tệp là quyết định ban hành, chưa đánh số).

| Nội dung | Điều khoản (trang) | So với dự án |
|---|---|---|
| 1 giờ trên lớp = 50 phút | Điều 3 (tr. 4) | Khớp quy đổi phút → tiết của Moodle (Phase 10) |
| 1 năm học có **3 học kỳ**, mỗi học kỳ 16 tuần | Điều 5 khoản 1 điểm b (tr. 5) | Khớp (`doi-soat` mục 5) |
| Học kỳ đầu khóa đăng ký 13 TC; sau đó 8–16 TC (khóa ≤ 2024), 12–18 TC (khóa ≥ 2025) | Điều 6 khoản 1 điểm d (tr. 6) | Thông tin nền, không dùng trong luật |
| **Dự lớp:** tối thiểu **80% số giờ** học phần lý thuyết; **100%** học phần thực hành, thí nghiệm, thực tập ngoài trường; thiếu → **cấm thi, điểm F** (trừ lý do chính đáng được GV, lãnh đạo khoa, BGH đồng ý) | **Điều 7 khoản 2 điểm d** (tr. 7) | ATT-01 dùng > 20% cho MỌI học phần → **khớp lý thuyết, LỆCH học phần thực hành** (quy chế: vắng 1 giờ đã có thể bị cấm thi) |
| Thang điểm chữ A+ … D, P, F < 4,0; I, X, R | Điều 8 khoản 3 (tr. 8–9) | Khớp |
| Quy đổi hệ 4: A+ 4,0 · **A 3,8** · … · F 0 | Điều 9 khoản 2 (tr. 10) | Khớp |
| Xếp loại học lực, trình độ năm (N, M) | Điều 9 khoản 4–5 (tr. 10) | — |
| **Cảnh báo học tập** cuối mỗi học kỳ: a) TC không đạt > 50% TC đăng ký, hoặc nợ đọng > 24 TC; b) ĐTB HK < 0,8 (HK đầu khóa) / < 1,0; c) ĐTB tích lũy < 1,2/1,4/1,6/1,8; d) không đăng ký học phần | **Điều 10 khoản 1** (tr. 10–11) | Ngưỡng khớp ACA-02, ACA-03. **Số điều sai**: dự án ghi "Điều 11a/11b" — đúng là **Điều 10 khoản 1 điểm a/b** (Điều 11 là công nhận, chuyển đổi tín chỉ) |
| Buộc thôi học: cảnh báo **03 lần** liên tiếp | Điều 10 khoản 2 (tr. 11) | Ngoài phạm vi (QĐ 400 cũ là 2 lần) |
| Tổ chức thi giao Phòng Khảo thí theo quy định riêng | Điều 8 khoản 5 (tr. 9) | Quy định thi = QĐ 422/2025 (N17) — không cần cho bài nếu đã dẫn Điều 7 |

Hệ quả:
1. Câu "vắng > 20% bị cấm thi" có căn cứ: **QĐ 336 Điều 7.2.d** — nhưng chỉ đúng với học phần lý thuyết. Bài báo phải ghi đúng và nêu giới hạn (ATT-01 chưa phân biệt lý thuyết / thực hành).
2. ~~Chỗ ghi "Điều 11a/11b" phải sửa thành "Điều 10.1a/10.1b"~~ — **đã sửa 2026-12-16** (người dùng đồng ý): `src/modules/rule-engine/labels.ts` (dòng 47, 49 — hiện cho người dùng), comment `aca-02.ts`, `aca-03.ts`, `docs/rules/08`, `doi-soat-du-lieu-truong.md`, test `lms-academic-rules.test.ts`, migration Phase 4 (chuỗi đã áp dụng — không sửa tay).

### Thống kê danh mục đề xuất (chính, không tính dự phòng)

**Cập nhật 2026-12-16 (bỏ khảo sát):** bỏ N10, N11, N12 → **22 tài liệu**; bình duyệt 20/22 (91%) — trừ N14, N15 (văn bản); từ 2020: 12/22 (55%) → đạt tiêu chí ≥ 50% không cần thêm Wong & Li. Khosravi 2022 [N4] thành tài liệu phương pháp chính (khung XAI-ED, tr. 1–2, 4, 7, 8, 18 — xem `tham-dinh-theo-can-cu.md`). Số liệu cũ bên dưới giữ để đối chiếu.

Đề xuất **25 tài liệu**: 9 bài cũ (A2, A3, A4, A5, B2, B3, B5, C1, C2 — bỏ B4 vì trùng nhóm tác giả và trùng bộ dữ liệu với B3, bỏ C4) + Đặng Văn Em 2026 + N1–N15 (13 bài/chương sách + 2 văn bản quy phạm).
- Bình duyệt: 22/25 (88%) — trừ N11 (chương sách), N14, N15 (văn bản).
- Từ 2020: 12/25 (48%) — A5, B2, B3, B5, Đặng Văn Em, N1, N2, N3, N4, N13, N14, N15. Muốn đạt ≥ 50% (tiêu chí "xuất sắc" mục 6 kế hoạch): thêm Wong & Li 2020 từ danh sách dự phòng → 26 tài liệu, 13/26 = 50%; hoặc thay Hu 2014 bằng Wong & Li.
- Cùng nhóm Harbin Normal University: B2, B3 → nêu một lần như một hướng nghiên cứu, không tính như nhiều bằng chứng độc lập.

## 4. Việc người dùng cần làm

1. **Tải bài bị khóa**: ~~N6, N7, N8, N9~~ agent đã tải 2026-12-16 (bản tác giả / bản trường đăng; N8 là bản KDD 2011). N5 Rudin: đã tải bản arXiv. N10–N12 đã bỏ.
2. ~~**Bài truy cập mở** (N1, N2, N3, N4, N13, N14)~~ — **đã tải 2026-12-16** vào thư mục tham khảo.
3. ~~Xác nhận tên Quy chế 336, quan hệ với QĐ 400, điều vắng 20%~~ — **xong 2026-12-16** (mục 3c). ATT-01 KHÔNG tách học phần thực hành (người dùng chốt 2026-12-16) → bài báo nêu là giới hạn.
4. **Văn bản mới cần kiểm:** tra cứu cho thấy Bộ GD&ĐT đã ban hành **Thông tư 56/2026/TT-BGDĐT** (07/7/2026) thay Thông tư 08/2021, áp dụng cho sinh viên trúng tuyển từ năm học 2026–2027 (nguồn thứ cấp, chưa đọc toàn văn). Khóa 2024, 2025 của bộ demo vẫn theo quy chế cũ; bài báo nên có 1 câu ở Thảo luận: ngưỡng là tham số cấu hình được, cần rà lại theo Thông tư 56/2026 khi trường ban hành quy chế mới. Agent đọc toàn văn khi viết mục 2.3.

## 5. Bảng 1 (nháp) — so sánh theo tiêu chí (W6)

✔ có · ✖ không · ◐ một phần · ? cần kiểm lại khi viết. Dựa trên toàn văn đã mở (mục 2); cột của N2 theo trang nhà xuất bản, cần mở bản gốc.

| Công trình | Nguồn dữ liệu | Giải thích được | Xử lý thiếu dữ liệu tường minh | Chống rò rỉ theo thời gian | Quy trình can thiệp | Triển khai thực tế |
|---|---|---|---|---|---|---|
| Jayaprakash 2014 [A2] | LMS + hồ sơ sinh viên | ◐ (hệ số hồi quy) | ? | ◐ (huấn luyện kỳ trước, thử kỳ sau) | ✔ | ✔ 4 trường |
| Hu 2014 [A3] | LMS | ◐ (cây quyết định) | ✖ | ✖ | ✖ | ✖ |
| Howard 2018 [A4] | LMS + bài kiểm tra + hồ sơ | ✖ | ? | ◐ (cắt dữ liệu theo tuần) | ✖ | ✖ |
| Plak 2022 [A5] | Hồ sơ + kết quả học tập | ◐ | ? | ✔ (khóa trước → khóa sau) | ✔ (thực nghiệm ngẫu nhiên) | ✔ |
| Nhóm BRB [B2, B3, B5] | Bộ dữ liệu công khai (gồm số buổi vắng ở B5) | ✔ | ✖ | ✖ | ✖ | ✖ |
| Jokhan 2019 [C1] | Moodle (đăng nhập, hoàn thành) | ✔ (2 chỉ số) | ✖ | ✖ | ◐ (sinh viên tự xem) | ✔ 1 học phần |
| Akçapınar 2019 [C2] | Tương tác trực tuyến | ◐ | ✖ | ◐ (theo tuần) | ✖ | ✖ |
| Bañeres 2020 [N2] | Điểm bài đánh giá | ? | ? | ? | ✔ | ✔ |
| Đặng Văn Em 2026 | Học tập, vắng, trực tuyến, học phí | ? (không mô tả kỹ thuật) | ✖ (không nêu) | ✖ (không nêu) | ✔ | ✔ ~10.000 SV |
| **CTUT-EWARS** | Điểm danh theo tiết + trắc nghiệm + thực hành (tệp hoặc Moodle) + kết quả học phần | ✔ (luật, số liệu, phiên bản ngưỡng) | ✔ (4 trạng thái, chia lại trọng số, "chưa đủ dữ liệu") | ✔ (mốc dữ liệu + ca kiểm thử) | ✔ (vòng đời 7 trạng thái, can thiệp, email) | ✖ (dữ liệu giả lập; thẩm định chuyên gia) |

Dòng cuối phải nói thẳng điểm yếu "chưa triển khai thật" — không giấu.

## B8 — Đối chiếu thêm (2026-12-16)

- **Bảng 1 của bài**: đọc lại bản gốc, sửa 11 ô — chi tiết từng ô và chỗ trong bài gốc ở `tu-phan-bien-b8.md` mục 2.
- **Credé [N6]**: bài từng ghi "68 nghiên cứu" (lấy k = 68 ở Bảng 1) — tóm tắt tr. 272 ghi k = 69 cho điểm học phần, k = 33 cho GPA → bài v2 ghi "69 mẫu / 33 mẫu".
- **Rudin [N5]**: bản trong thư mục là arXiv:1811.10154v3 (22/9/2019, bản tác giả); trích bản *Nat Mach Intell* 2019; 1(5): 206-215. Ý dùng có ở tóm tắt và mục 1 → giữ.
- **Kaufman [N8]**: bản KDD 2011 tr. 556-563 — đúng bản trích; "learn-predict separation" theo thời gian ở mục 4, Hình 1c.
- **Ifenthaler [N3]**: chỉ nói hiệu quả của phân tích học tập "chưa được chứng minh có hệ thống, bằng chứng còn hạn chế" (mục 1) — không dùng để nói "không cải thiện".
