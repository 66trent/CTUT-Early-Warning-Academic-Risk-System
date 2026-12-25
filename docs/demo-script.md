# Kịch bản trình bày hệ thống

Chạy trên bộ dữ liệu mô phỏng HK2_2025 (5 lớp học phần, 326 sinh viên giả — `docs/du-lieu/HK2_2025/README.md`). **Mở đầu phải nói rõ: dữ liệu do nhóm mô phỏng trên Moodle, chưa phải sinh viên thật.** Con số khớp `docs/du-lieu/HK2_2025/KET_QUA_MONG_DOI.md` và có test tự động.

Kịch bản của Đồ án 3 (12 luật, nhập 9 đợt file) nằm ở tag `v1-do-an-3`, chỉ chạy được trên code của tag đó.

## Chuẩn bị (trước 30 phút)

```bash
docker compose --profile dev --profile moodle up -d --build
```

```bash
npm run demo:reset -- --yes --evaluate=3
```

- `demo:reset` tự sao lưu rồi **xóa toàn bộ dữ liệu**, nhập lại bộ HK2_2025 và đánh giá 3 mốc: hết tuần 6 (15/02), 10 (15/03), 15 (19/04). Không có `--evaluate` thì chưa có cảnh báo nào — dùng khi muốn bấm Chạy đánh giá trước mặt người xem.
- `.env`: `MOODLE_EVENTS_BASE_URL=http://app:3000` (app chạy Docker), rồi `npm run moodle:setup`.
- `docker ps` chỉ có 1 `ewars-app-1` và 1 `ewars-worker-1`; không chạy `npm run dev` cùng lúc.
- Mỗi vai 1 cửa sổ: Quản trị viên · Cố vấn GV001 (lớp KTPM2411) · Sinh viên KTPM2411903 · MailHog http://localhost:8025 · Moodle http://localhost:8080.

## Các bước (~12 phút)

| # | Cửa sổ → màn hình | Thao tác | Phải thấy / nói gì |
|---|---|---|---|
| 1 | Thư mục `docs/du-lieu/HK2_2025/tep-giang-vien/010100089102` | Chỉ 4 file: sao lưu khóa, điểm danh, sổ điểm, nhật ký | Đúng 4 file giảng viên xuất được từ Moodle. Dữ liệu mô phỏng, đúng định dạng thật |
| 2 | `bo-du-lieu/010100089102/bao-cao-kiem-tra.md` | Mở báo cáo kiểm tra chéo | Lệnh ghép tự đối chiếu giữa 4 file; kết quả không có họ tên, email, IP |
| 3 | Admin → **Nhập dữ liệu** → tab Lịch sử | Mở 1 đợt "Dữ liệu lớp học phần" | 14 file / lớp, số dòng từng file, 0 lỗi |
| 4 | Admin → **Tổng quan** | Xu hướng theo 3 lần đánh giá, bộ lọc Ngành | Cảnh báo tăng dần theo tuần; Admin chỉ giám sát |
| 5 | Admin → **Cấu hình luật** → ATT-01 | Xem ngưỡng, tạo bản nháp, **Chạy thử luật**, **Bỏ bản nháp** | 14 luật cấu hình được; sửa ngưỡng = phiên bản mới, bắt buộc chạy thử |
| 6 | GV001 → **Ma trận lớp** → `KTPM2411911` | Mở cảnh báo Rất cao | Vắng 4/15 buổi = 26,7%, vượt ngưỡng 20% của quy chế; bỏ 3/11 bài; mỗi lý do kèm việc nên làm |
| 7 | GV001 → `KTPM2411903` | **Xác nhận đã xem** (gửi email bật sẵn) → MailHog → **Ghi can thiệp** | Thư chỉ gửi khi Cố vấn bấm, không có điểm ưu tiên hay mức cảnh báo |
| 8 | Sinh viên KTPM2411903 | Tải lại trang | Chỉ thấy cảnh báo sau khi Cố vấn xác nhận |
| 9 | Admin → **Kết nối Moodle** → Học kỳ 2, 2025–2026 | Mục Nhận lớp tự động → **Bật nhận lớp tự động** → danh mục "Học kỳ 2, 2025–2026" đã chọn sẵn → lưu. Chờ khoảng 1 phút, không bấm gì thêm | 5 lớp tự vào, khoảng 32.000 dòng, 0 lỗi; cột Đối chiếu ghi Khớp. Đọc luồng 5 bước từ trái sang phải: Moodle → Sự kiện → Kiểm tra → Đã nhập → Cảnh báo |
| 10 ★ | Moodle hoặc terminal | Điểm danh vắng `KTPM2411905` ở buổi gần nhất (lệnh bên dưới) | Thường 1–2 phút sau: dòng "1 lượt điểm danh" tự hiện ở mục Vừa diễn ra, chuông ở Admin và GV001. Bấm vào dòng đó: 905 từ Có mặt sang Vắng không phép, 3/15 buổi vắng, mức Trung bình lên Cao (đúng 20%, chưa vượt ngưỡng cấm thi). Chỉ vào dòng "Từ lúc Moodle có thay đổi đến lúc đánh giá xong" |
| 11 | Admin → **Nhật ký hệ thống** | Lọc "Đồng bộ Moodle tự động" | Mọi thao tác ghi lại, không sửa / xóa |

Bước 9–10 làm cuối: lần đánh giá tự động tính đến ngày kết thúc học kỳ (17/05/2026) nên số cảnh báo khác mốc tuần 15 — 220 cảnh báo đang mở thành 245 (25 cảnh báo mới).

Lệnh bước 10 (thay cho thao tác trên giao diện Moodle; đổi `A` thành `P` để trả lại):

```bash
docker compose --profile moodle exec -u www-data moodle php /var/www/ewars-cli/ewars_simulate.php --course=010100089102 --absent=KTPM2411905 --status=A
```

Chuông chậm quá 2 phút: Admin → Kết nối Moodle → **Đồng bộ ngay**.

## Chạy lại theo tuần (dùng cho NCKH)

```bash
npm run chay-lai -- docs/du-lieu/HK2_2025/bo-du-lieu --hoc-ky CL2_2025 --tao --bat-dau 2026-01-05 --ket-thuc 2026-05-17 --tuan 6
```

```bash
npm run chay-lai -- --hoc-ky CL2_2025 --tuan-ke-tiep
```

Lệnh in số em mới bị báo mỗi tuần; số dấu hiệu từng tuần đúng bảng trong `KET_QUA_MONG_DOI.md`. Vào giao diện, chọn học kỳ "Học kỳ 2, 2025–2026 (chạy lại)".

## Câu hỏi thường gặp

| Câu hỏi | Trả lời / mở gì |
|---|---|
| Dữ liệu có thật không? | Không, mô phỏng trên Moodle của nhóm. Dữ liệu thật thu ở HK2 2026–2027 |
| Vậy kết quả có chứng minh luật đúng không? | Không. Chỉ chứng minh hệ thống tính đúng theo luật và quy trình chạy trọn. Độ đúng của luật chờ dữ liệu thật |
| Sao nhiều em bị báo vậy? | Tuần 15 có 208/326 em (64%) mang dấu hiệu, nhãn "có nguy cơ" khoảng 30–35% tùy định nghĩa (chờ giảng viên hướng dẫn chốt). Ngưỡng mặc định báo rộng; chỉnh ngưỡng ở Phase 19 bằng dữ liệu thật |
| Ai kiểm tra kết quả đúng? | `tinh_ket_qua.py` viết riêng từ lời đặc tả, không dùng code hệ thống; test so từng dấu hiệu, khớp 100%. `bang-doi-chieu.csv` có số trung gian để tự kiểm tay |
| Luật có biết trước tương lai không? | Mỗi mốc chỉ dùng dữ liệu tới hết mốc đó; test thêm dữ liệu tương lai, kết quả không đổi |
| Cả lớp nghỉ, giảng viên quên điểm danh? | Khóa Hệ điều hành có 1 buổi quên mở và 1 buổi quên điểm danh: không tính là vắng cho em nào, nhưng vẫn nằm trong tổng 15 buổi nên không đẩy ai qua ngưỡng cấm thi (VD `KTPM2411901` vắng 3/15 = đúng 20%: mức Cao, không phải Rất cao); báo ở mục chất lượng dữ liệu |
| Bài theo nhóm? | Khóa Mạng máy tính chia 2 nhóm: em nhóm này không bị tính bài và buổi của nhóm kia |
| Moodle chết hay EWARS chết? | Moodle không trả lời: chuông báo Admin, dữ liệu đã nhập vẫn dùng bình thường, có lại kết nối thì tự đọc bù. EWARS tắt: Moodle tự gửi lại, lịch 10 phút và lịch mỗi đêm kéo bù. Lỗi 1 lớp không chặn lớp khác |
| Cả khoa vài trăm lớp thì bấm đến bao giờ? | Không bấm từng lớp: đặt quy tắc theo danh mục Moodle 1 lần mỗi học kỳ, lớp mới tự vào. Admin chỉ xử lý lớp nhiều lỗi hoặc có ký hiệu điểm danh lạ |
| Hệ thống có sửa gì trên Moodle không? | Không, chỉ gọi 4 hàm đọc. Không lấy họ tên, địa chỉ IP |
| Hiệu năng, sao lưu, bảo mật? | `docs/bao-cao/02-hieu-nang.md`, `03-sao-luu-khoi-phuc.md`, `01-ra-soat-bao-mat.md` |

## Sau buổi trình bày

```bash
npm run demo:reset -- --yes --evaluate=3
```
