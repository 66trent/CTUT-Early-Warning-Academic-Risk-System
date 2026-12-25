# 07 — Thiết kế UX

Xem `00-project-context.md` cho glossary và vai trò người dùng.

## Nguyên tắc chung — hỗ trợ quyết định, không phán xét

- MUST: mọi ngôn ngữ trong UI/thông báo/email trung tính, hướng giải pháp. MUST NOT dùng từ mang tính đổ lỗi ("sinh viên yếu kém", "vi phạm") — dùng ngôn ngữ mô tả sự việc + gợi ý hành động ("có dấu hiệu cần hỗ trợ", "gợi ý: liên hệ trong 48 giờ").
- MUST: mọi cảnh báo hiển thị cho CVHT trả lời được trong 5 giây đọc lướt: Ai (tên, mã số) — Vì sao (lý do chính, không phải toàn bộ log kỹ thuật) — Cần làm gì (nút hành động rõ ràng).

## Cảm giác chung

- MUST: giao diện sáng, gọn, nhiều khoảng trắng, nhất quán theo `03-ui-design.md` (trắng + xanh dương). Mỗi màn hình có 1 hành động chính rõ ràng bằng nút xanh dương.
- MUST: lời văn thân thiện, lịch sự, xưng hô nhất quán ("bạn" với sinh viên, trang trọng với Cố vấn học tập/Admin).
- SHOULD: phản hồi thao tác bằng Toast ngắn gọn (VD: "Đã ghi nhận can thiệp"), MUST NOT dùng popup chặn cho thông báo thành công.

## CVHT — người dùng chính, tần suất cao

- MUST: màn hình chính của CVHT mặc định mở ra danh sách `Alert` cần hành động (`OPEN`/`ACKNOWLEDGED`) — MUST NOT mở màn hình thống kê tổng quan làm mặc định.
- MUST: luồng "Xác nhận → Ghi can thiệp" tối đa 2 lần click từ danh sách — dùng Sheet/Dialog hiển thị chi tiết + form can thiệp trên cùng màn hình, MUST NOT chuyển sang trang riêng. Phase 11: bấm cả dòng để mở (tên sinh viên là nút cho bàn phím); hành động chính + "Ghi can thiệp" ghim ở đáy Sheet, "Bỏ qua" và "Không còn hiệu lực" nằm trong menu "Khác"; tab "Cần xử lý" bỏ cột Trạng thái, chỉ gắn nhãn "Mở lại"; bộ lọc mức / nguồn / trạng thái thu vào nút "Bộ lọc", đang lọc thì hiện chip.
- MUST: khi 1 `Alert` có nhiều `RuleTrigger`, hiển thị tóm tắt trước (ví dụ "3 nguyên nhân: vắng học, giảm tương tác LMS, điểm giữa kỳ thấp"), cho mở rộng xem chi tiết — MUST NOT bắt đọc hết log ngay từ đầu.
- SHOULD: có chế độ "Đánh dấu đã xem tất cả" cho `Alert` mức `LOW` để giảm cảm giác quá tải.

## Sinh viên — cần trấn an, không gây hoảng loạn

- MUST: chỉ hiển thị cảnh báo đã được Cố vấn học tập xác nhận (xem `06`); mức hiển thị "Cần chú ý" khi có cảnh báo đã xác nhận mức ≥ `MEDIUM` chưa xử lý xong, ngược lại "Ổn định". Kèm số liệu từng học phần (tỷ lệ vắng, bài kiểm tra chưa làm, điểm quá trình) và gợi ý hành động.

- MUST NOT: dùng từ "cảnh báo"/"rủi ro" làm tiêu đề chính trên trang cá nhân sinh viên — dùng khung tích cực ("Tình hình học tập của bạn") kèm gợi ý cụ thể, dễ hành động.
- MUST NOT: hiển thị con số `RiskScoreLog.riskScoreValue` thô (0.0–1.0) cho role `STUDENT` — chỉ hiển thị mức đã diễn giải (VD: "Cần chú ý" / "Ổn định").
- MUST: có nút/link liên hệ CVHT trực tiếp ngay trên trang cảnh báo cá nhân.

## Admin — cấu hình an toàn

- MUST (Phase 11): trang Nhập dữ liệu chia 3 tab theo URL `?tab=new|needs|history` (link cũ có bộ lọc mở tab Lịch sử); đợt nhập chờ xác nhận luôn nhắc ở đầu trang. Trạng thái đợt nhập có màu theo việc cần làm: chờ xác nhận hổ phách, bị từ chối đỏ.
- MUST (Phase 11): lịch sử Chạy đánh giá theo học kỳ (mặc định hiện tại, cho đổi), khối "Lần chạy gần nhất" ở trên, cột Dấu hiệu là cụm số theo mức (`RC 3`, `C 6`).
- MUST (Phase 11): Nhật ký hệ thống hiện tên đối tượng và nhãn tiếng Việt; JSON, mã lỗi gấp vào "Thông tin kỹ thuật". Trang Bắt đầu gấp giai đoạn đã xong. Danh sách luật gom theo nhóm; trang sửa luật chỉ giữ 1 bảng ngưỡng (bảng chỉ đọc chỉ hiện khi có bản nháp để so sánh).

- MUST: màn hình cấu hình luật có chế độ xem trước tác động trước khi kích hoạt (ước tính số sinh viên bị ảnh hưởng nếu áp dụng ngưỡng mới).
- MUST: thao tác nguy hiểm (kích hoạt luật mới, hủy batch, đổi trọng số lớn) có bước xác nhận thứ hai (AlertDialog) — MUST NOT thực hiện ngay sau 1 lần click.
- MUST: có nút "Chạy đánh giá ngay" (chọn học kỳ, tùy chọn học phần) hiển thị tiến độ thật từ `EvaluationRun` (VD: "Đã xử lý 340/1200 sinh viên") và bản tóm tắt khi xong (số cảnh báo mới, số cập nhật, số sinh viên thiếu dữ liệu). Khi đã có lần chạy đang diễn ra, nút bị vô hiệu kèm lời giải thích.
- MUST: sau khi kích hoạt luật mới, hiển thị lời gợi ý "Chạy đánh giá trên dữ liệu hiện có" ngay trên màn hình xác nhận.
- SHOULD: trang tổng quan Admin hiển thị thống kê chất lượng nhập liệu (tỷ lệ dòng lỗi theo batch, số sinh viên `INSUFFICIENT`) ở vị trí dễ thấy.

- Trang **Kết nối Moodle** (`/admin/moodle`, thiết kế lại Phase 18b, người dùng duyệt 2026-12-23; thay bản 10b–10c). Từ trên xuống: (1) trạng thái kết nối + **luồng 5 bước** Moodle → Sự kiện → Kiểm tra → Đã nhập → Cảnh báo, mỗi bước 1 con số kèm lời nối đơn vị (VD "412 sự kiện gom thành 37 lần nhập"), khoảng thời gian ghi rõ (24 giờ / 7 ngày / cả học kỳ), thời gian phản ứng ĐO TỪ GIỜ THẬT — chưa có số đo thì không hiện, MUST NOT ghi cứng; dưới luồng: dải dữ liệu nào dùng cho luật nào (điểm danh 4 luật, bài 6, truy cập 3, kết hợp 1) và 1 dòng an toàn dữ liệu (chỉ đọc, không ghi gì vào Moodle, không lấy họ tên và địa chỉ IP); (2) **Vừa diễn ra**: mỗi dòng 1 lớp có thay đổi, tự hiện dòng mới, bấm vào thấy từng sinh viên: dữ liệu gì đổi (trước → sau) và dấu hiệu nào đổi mức; lần không có thay đổi không hiện; (3) **Nhận lớp tự động**: quy tắc bằng câu chữ, nút Sửa quy tắc / Tìm lớp mới; (4) **Cần xử lý**: chỉ ngoại lệ, mỗi dòng kèm nút việc cần làm, trống thì báo không có việc; (5) bảng **Lớp học phần**: lọc trạng thái / học phần / tìm mã, chọn nhiều lớp để thao tác 1 lần, 1 cột trạng thái (Tự động / Thủ công / Không đồng bộ), cột đối chiếu Moodle / hệ thống (sinh viên, buổi, bài) với nhãn Khớp / Thiếu / Dư.
- Trang chi tiết lớp (`/admin/moodle/[linkId]`): đối chiếu, lịch sử thay đổi của lớp, ký hiệu điểm danh đang dùng, sinh viên Moodle chưa có hồ sơ, sinh viên đã rời khóa, bài đã xóa trên Moodle, sửa mã / tên học phần.
- Phase 18 (cập nhật màn hình): 1 lần đồng bộ = 1 đợt nhập / khóa (không còn 3 lô); ký hiệu điểm danh mới → hỏi ở màn xem trước; khóa Moodle nằm ngoài học kỳ đang chọn gấp sau nút "Xem N khóa ngoài học kỳ này"; loại nhập hiển thị là **Dữ liệu lớp học phần**; cột độ mới của "Bài" chỉ ghi ngày, không gắn nhãn "chậm" (bài chỉ xuất hiện khi giảng viên giao). Hồ sơ sinh viên hiện số liệu theo buổi / bài / truy cập bằng chính phép tính của luật.

## Trạng thái rỗng, lỗi, đang tải

- MUST: mọi danh sách có thể rỗng có empty state có ý nghĩa (không chỉ "Không có dữ liệu") — ví dụ danh sách `Alert` rỗng: "Chưa có sinh viên nào cần chú ý trong học kỳ này". Dùng `EmptyState` (biểu tượng + tiêu đề + 1 câu giải thích + nút việc làm tiếp) khi có việc cụ thể để làm.
- MUST (Phase 8b): mỗi khu vực vai trò có `loading.tsx` (khung chờ cùng bố cục trang), `error.tsx` (câu dễ hiểu + "Thử lại" + mã tra cứu `digest`, MUST NOT hiện nội dung lỗi kỹ thuật) và `not-found.tsx`.
- MUST (Phase 8b): tìm nhanh Ctrl+K / ⌘K (Admin, CVHT): sinh viên theo MSSV hoặc họ tên, gõ không dấu được (bỏ dấu cả 2 phía bằng `translate`, không cần extension), tối đa 8 kết quả, MSSV khớp đầu chuỗi lên trước; CVHT chỉ thấy sinh viên lớp mình (lọc ở server); 60 lần/phút/người; kèm mục "Đi tới trang". Không có index trigram — đo trên `ewars_perf` (ghi `PROGRESS.md`).
- MUST (Phase 8c): trang Bắt đầu là tài liệu hướng dẫn: 4 phần (Thiết lập ban đầu · Mỗi học kỳ · Hằng tuần · Cuối kỳ), mỗi bước có "Làm gì" / "Vì sao cần" / "Cần chuẩn bị" (file mẫu) + trạng thái thật + nút tới trang, thanh tiến độ, khối "Bước tiếp theo", mục lục (màn hình lớn), hỏi đáp. Nội dung ở `getting-started-content.ts`, KHÔNG ghi ngưỡng luật cụ thể (lệch khi Admin đổi luật). Không có câu lệnh kỹ thuật trên giao diện.
- MUST (Phase 8d, chốt 2026-10-19): 2 trang tổng quan (Admin `/admin`, Cố vấn học tập `/advisor`) dùng chung `dashboard.service.ts` (phạm vi học kỳ + khoa | lớp CVHT) và `components/dashboard/*`. Dải "Cần chú ý" chỉ hiện mục có số; mỗi khối bấm sang danh sách cảnh báo đã lọc (`?severity=&status=waiting|following|done|overdue&classId=`, chip "Đang lọc" + bỏ lọc). Xu hướng = các lần đánh giá cả học kỳ đã xong (trục mốc dữ liệu, mỗi ngày mốc 1 điểm). "Quá 7 ngày" tính giờ thật; "học phần chậm dữ liệu" so với ngày dữ liệu mới nhất của học kỳ. CVHT: menu Tổng quan · Cảnh báo cần xử lý · Sinh viên phụ trách.
- MUST (Phase 8e, chốt 2026-10-19): Cố vấn học tập có menu Tổng quan · Cảnh báo cần xử lý · Sinh viên phụ trách · Ma trận lớp · Thông báo. Danh sách cảnh báo (Admin, CVHT) phân trang ở server, cột "Vì sao" = câu lý do của dấu hiệu nặng nhất + "và N dấu hiệu khác", nhãn "Quá 7 ngày chưa xác nhận", lọc từ khóa / lớp / mức / nguồn / nhóm trạng thái, xuất `.xlsx` + CSV theo bộ lọc (không có nội dung can thiệp, chống chèn công thức). Ma trận = sinh viên × học phần của 1 lớp (+ cột "Cả học kỳ"), ô ghi chữ viết tắt mức kèm màu, bấm ô mở cảnh báo. Hồ sơ sinh viên: mức theo nguồn, biểu đồ tỷ lệ vắng + vạch ngưỡng ATT-01 đang áp dụng (KHÔNG ghi cứng 20%), ĐTB hệ 4 các học kỳ, dòng thời gian (cảnh báo, can thiệp chỉ ghi loại, ngày chốt điểm danh / công bố điểm). Trang sinh viên: thẻ từng học phần, không còn nhãn "Ổn định"; thẻ "Lần đầu dùng?" cho CVHT và sinh viên (nhớ đóng/mở trên trình duyệt).
- MUST (Phase 8b): trang chi tiết có breadcrumb thay nút "Quay lại"; trang Admin có nút "?" mở đúng bước trên trang Bắt đầu (`src/lib/help-links.ts`, neo `#buoc-<key>`).
- MUST: lỗi nhập file hiển thị có thể hành động — chỉ rõ dòng, cột, lý do, và nút "Tải file lỗi để sửa" ngay tại chỗ báo lỗi, MUST NOT chỉ báo "Lỗi" chung chung.
- MUST (Phase 8f): form nhập nhận kéo thả / chọn nhiều file cùng loại (≤ 50), liệt kê file đã chọn (tên, dung lượng, nút bỏ), báo ngay file sai đuôi / quá 20MB; tải lên hiện thanh "Đang tải lên x/N file". Lô nhiều file: màn xem trước có bảng từng file (học phần, số dòng, hợp lệ, lỗi); dòng lỗi và cảnh báo ghi "tên file · dòng N". Trang nhập có bảng "Học phần nào cần nạp dữ liệu" (cùng tiêu chí "Chậm" của tổng quan, mặc định chỉ hiện học phần cần nạp; LMS "chưa có" màu trung tính vì có thể không dùng LMS).
- SHOULD: loading state cho thao tác chạy lâu (nhập file lớn, tính RiskScore) hiển thị tiến độ có ý nghĩa (VD: "Đang xử lý 340/1200 sinh viên") thay vì spinner vô nghĩa, nếu API hỗ trợ trả tiến độ.

## Khả năng tiếp cận

- MUST NOT: dùng màu làm phương tiện truyền tải thông tin duy nhất — Severity luôn có label chữ đi kèm màu.
- MUST: giữ nguyên thuộc tính ARIA mặc định của Radix UI (nền tảng shadcn/ui) — MUST NOT ghi đè làm mất ARIA.
- MUST: kích thước vùng chạm tối thiểu 44×44px trên giao diện mobile cho nút hành động quan trọng (Xác nhận, Gọi điện).

## Lời văn hiển thị cho người dùng

- MUST NOT: hiển thị cho người dùng cuối số hiệu file rules (`00`, `10`, `12`), tên entity/bảng (`ImportErrorRow`, `Enrollment`), mã lỗi kỹ thuật (`STUDENT_NOT_FOUND`) hay tên thuật toán (SHA-256). Dùng câu nghiệp vụ, VD: "Chỉ nhận dữ liệu của sinh viên đã có trong danh sách. Hệ thống tự phát hiện file đã nhập trước đó. Dòng lỗi được tách riêng để bạn tải về sửa." Mã lỗi kỹ thuật chỉ nằm trong file lỗi tải về, kèm cột diễn giải tiếng Việt.
- MUST: header Admin hiển thị học kỳ hiện tại; mọi danh sách theo học kỳ mặc định lọc học kỳ hiện tại, cho đổi sang học kỳ khác.
- MUST: trang "Bắt đầu" của Admin là checklist theo đúng thứ tự "Quy trình vận hành" trong `00-project-context.md`, tự đánh dấu bước đã có dữ liệu và chặn/gợi ý bước kế tiếp (VD: chưa có sinh viên thì nút nhập điểm danh hiển thị lý do).
- MUST: tài khoản `PENDING_APPROVAL` đăng nhập thấy trang "Đang chờ duyệt" thay vì lỗi; sinh viên chưa có hồ sơ thấy trang "Chưa có hồ sơ, liên hệ phòng Đào tạo".

## Hiển thị bằng chứng theo nguồn

- MUST: chi tiết cảnh báo cho CVHT nhóm lý do theo 3 nguồn (Điểm danh / Bài trên Moodle / Truy cập khóa học), mỗi lý do kèm số liệu cụ thể và ngày dữ liệu (VD: "Vắng 3/15 buổi (20%), tính đến 19/04/2026"; "Bỏ 2 bài liên tiếp: Bài tập 3, Trắc nghiệm 2").

## Nhất quán thuật ngữ

- MUST (người dùng chốt 2026-11-08): chữ hiển thị dùng **Nhập** (không "Nạp"), **đợt nhập** (không "lô"), **Thủ công** (không "Chạy tay"), **Tính đến ngày / tính đến** (không "Mốc dữ liệu"), **Điểm ưu tiên** (không "Điểm rủi ro" — tên kỹ thuật `RiskScore` trong code và tài liệu giữ nguyên). Chữ "demo" không hiện trên giao diện, dùng "trình diễn".
- MUST (người dùng chốt 2026-11-08): Cố vấn học tập không thấy mã luật (`ATT-01`…): câu lý do viết bằng tên nguồn + mức, chi tiết cảnh báo ghi tên luật; Admin vẫn thấy mã. Không dùng tên hàm, tên biến môi trường, câu lệnh trong lời nhắn giao diện.
- MUST: dùng đúng 1 tên gọi xuyên suốt app/email/tài liệu cho mỗi vai trò/khái niệm (tên hệ thống trên giao diện, email và báo cáo MUST giống nhau; "Cố vấn học tập" — không đổi thành "CVHT"/"Giảng viên chủ nhiệm"/"Advisor" tùy màn hình; "Cảnh báo sớm" — không đổi tên khác ở nơi khác).
- MUST: bộ lọc Khoa (suy ra qua lớp sinh hoạt) ở Tổng quan Admin, danh sách cảnh báo Admin và ô chọn học phần khi chạy đánh giá — người dùng chốt 2026-10-15.
- MUST (Phase 9a, chốt 2026-10-22): bộ lọc **Ngành** (ngành của lớp sinh hoạt, gom mọi khóa) cạnh bộ lọc Khoa ở Tổng quan Admin, Cảnh báo sớm (Admin, kể cả xuất file), Sinh viên, Khoa và lớp (bảng có cột Ngành); danh sách ngành theo khoa đang chọn, đổi khoa thì bỏ lọc ngành; khoa chưa có danh mục ngành thì ẩn ô lọc. Form tạo / sửa lớp chọn ngành của khoa đã chọn.
- MUST: trang Nhật ký kiểm toán (Admin, chỉ đọc, phân trang) lọc theo khoảng thời gian, loại hành động, người thực hiện (mã/email), đối tượng (MSSV, mã lô…) — người dùng chốt 2026-10-13.

## Chuông thông báo (Phase 10c, người dùng chốt 2026-11-08)

- Admin và Cố vấn học tập đều có chuông ở thanh trên. CVHT: thông báo cảnh báo (như cũ) + "đánh giá đã cập nhật"; Admin: "đánh giá đã cập nhật". Danh sách gộp, mới nhất trước (20 dòng), dòng chưa đọc tô nền; dòng cập nhật có biểu tượng làm mới, tiêu đề theo nguồn + số đếm; bấm → trang lần đánh giá (Admin) / Cảnh báo (CVHT). "Đánh dấu tất cả đã đọc".
- Chuông tự tải lại mỗi 15 giây + khi quay lại tab. Có thông báo mới khi đang mở trang → toast kèm nút "Tải lại" (làm mới dữ liệu trang, không tải lại cả trang).
- MUST (Phase 11 đợt 4, chốt 2026-11-08): khổ điện thoại, thẻ cảnh báo gồm mức + tên 1 hàng, lý do 1 dòng, cả thẻ bấm được (`meta.mobile` của `DataTable`: `lead`, `plain`). Sinh viên phụ trách: mức cao lên đầu, tìm theo mã hoặc họ tên, gõ không dấu được. Danh sách Sinh viên của Admin có cột mức cảnh báo học kỳ hiện tại. Ô trống dùng `EmptyState` (1 câu vì sao trống, kèm việc nên làm khi có).
