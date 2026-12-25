# Hướng dẫn Moodle của nhóm

Moodle **4.1.22+ (Build: 20251212)** chạy bằng Docker ở máy, cùng phiên bản với Moodle của trường (elearning.ctuet.edu.vn, xác nhận 2026-12-25), giao diện mặc định tiếng Việt: tạo dữ liệu mô phỏng, thử xuất 4 file như giảng viên, thử đồng bộ sang EWARS. Thiết kế: `docs/tich-hop-moodle.md`. Dữ liệu: `docs/du-lieu/HK2_2025/README.md`.

## 1. Khởi động

Cần Docker Desktop và `.env` có `MOODLE_DB_PASSWORD`, `MOODLE_ADMIN_PASSWORD`, `MOODLE_DEMO_PASSWORD` (`npm run env:init` đã điền sẵn).

```bash
npm run moodle:up
```

Lần đầu mất khoảng 5 phút (dựng image + cài Moodle). Xong khi http://localhost:8080 hiện trang đăng nhập.

**Máy đã từng chạy Moodle 5.3 của nhóm (trước 25/12/2026):** Moodle không hạ phiên bản được, nên bản 4.1 dùng nơi lưu dữ liệu riêng và bắt đầu trống. Chạy lại đủ mục 1 và mục 2. Dữ liệu 5.3 cũ nằm trong hai volume `ewars_moodle_db_data` và `ewars_moodle_data`; chắc chắn không cần nữa thì xóa tay (máy chính của nhóm đã xóa 25/12/2026).

```bash
npm run moodle:setup
```

Lệnh này bật web service chỉ đọc, tạo tài khoản dịch vụ + token (ghi vào `.env`), cài khóa bí mật cho plugin `local_ewars`. Đổi token: thêm `-- --rotate-token`. Tắt Moodle (giữ dữ liệu): `npm run moodle:down`.

App chạy bằng Docker chỉ đọc `.env` lúc khởi tạo, nên sau `moodle:setup` phải chạy lại lệnh này để app nhận token mới:

```bash
docker compose --profile dev up -d
```

## 2. Dựng học kỳ mô phỏng

```bash
npm run moodle:hoc-ky
```

Dựng 5 khóa HK2 2025–2026, mô phỏng cả học kỳ, xuất 4 file mỗi khóa rồi ghép (khoảng 5 phút). Chỉ dựng: `-- --dung`. Chỉ xuất và ghép: `-- --xuat`. Một khóa: `-- --khoa=010100089102`. Khóa cũ cùng mã bị xóa rồi dựng lại; khóa khác trên Moodle không bị đụng.

- **Moodle mới cài:** lần đầu phải dựng đủ 5 khóa (không kèm `--khoa`), vì bước tạo tài khoản sinh viên và giảng viên chỉ chạy khi đó. Kèm `--khoa` ngay lần đầu sẽ báo `Can't find data record in database`.
- **Chỉ muốn có Moodle để dùng thử:** thêm `-- --dung`. Không có cờ này, lệnh ghi đè bộ dữ liệu chung ở `docs/du-lieu/HK2_2025/`.

Dựng lại xong phải tính lại kết quả mong đợi (`python docs/du-lieu/HK2_2025/tinh_ket_qua.py`) rồi chạy `npm test`.

**Thay bằng cấu trúc lớp thật:** sửa `integrations/moodle/cli/HK2_2025/` (`khoa-hoc.json`, `sinh-vien.csv`) — mọi lệnh đọc từ thư mục này.

## 3. Tài khoản

| Vai | Tên đăng nhập | Mật khẩu (trong `.env`) |
|---|---|---|
| Quản trị Moodle | `admin` | `MOODLE_ADMIN_PASSWORD` |
| Giảng viên | `ntphuong`, `pmhang`, `tqviet`, `lvthanh`, `dhson` | `MOODLE_DEMO_PASSWORD` |
| Sinh viên | MSSV viết thường, ví dụ `cntt2411901` | `MOODLE_DEMO_PASSWORD` |
| Dịch vụ EWARS | `ewars_sync` (chỉ dùng token) | — |

Dựng khóa (mục 2) tự đặt mật khẩu này. Không đăng nhập được, hoặc vừa đổi `MOODLE_DEMO_PASSWORD` trong `.env`: chạy lại `npm run moodle:up` rồi lệnh dưới đây. Lệnh chỉ đặt lại mật khẩu của giảng viên và sinh viên mô phỏng, không đụng khóa học.

```bash
npm run moodle:hoc-ky -- --mat-khau
```

## 4. Đồng bộ sang EWARS

Quy ước để EWARS nhận đúng: **Course ID number** = mã lớp học phần 12 số; **ID number** của sinh viên = MSSV đã có trong EWARS; ngày học và hạn nộp nằm trong học kỳ.

1. Admin → **Kết nối Moodle** → chọn học kỳ → mục **Nhận lớp tự động** → **Bật nhận lớp tự động** → chọn danh mục Moodle của học kỳ → lưu. Mọi khóa trong danh mục, có mã 12 chữ số và bắt đầu trong học kỳ sẽ tự đọc, tự nhập, tự đánh giá.
2. Gặp ký hiệu điểm danh lạ: mục **Cần xử lý** hỏi 1 lần cho cả trường (P / L / E / A đã có sẵn nghĩa thì không hỏi).
3. Muốn xem trước rồi mới nhập: ở bảng **Lớp học phần**, chọn các lớp → **Thủ công** → **Đồng bộ lại** → xác nhận ở mục Cần xử lý. Lớp Thủ công không tự đánh giá khi đang bật chế độ trình diễn; bấm **Chạy đánh giá**.
4. Bấm vào tên lớp để xem đối chiếu với Moodle và lịch sử thay đổi của lớp đó.

Sửa trên Moodle rồi đồng bộ lại: khóa không đổi thì không sinh đợt nhập mới.

## 5. Thử chế độ Tự động

Moodle gọi EWARS ở `MOODLE_EVENTS_BASE_URL`: app chạy Docker thì `http://app:3000`, app chạy ở máy thì `http://host.docker.internal:3000`. Đổi xong chạy lại `npm run moodle:setup`.

```bash
docker compose --profile moodle exec -u www-data moodle php /var/www/ewars-cli/ewars_simulate.php --course=010100089102 --absent=KTPM2411905 --status=A
```

Trong 1–2 phút EWARS tự nhập, tự đánh giá, báo chuông. Trả lại: `--status=P`. Thử hết hạn nộp: `--due-in=3 --assign="Bài tập 3"` (hạn + 5 phút thì tự đánh giá). Git Bash: thêm `MSYS_NO_PATHCONV=1` phía trước.

- Không thấy gì sau 2 phút: kiểm `MOODLE_EVENTS_BASE_URL`, app và worker đang chạy; hoặc bấm **Đồng bộ ngay**. Lịch dò 10 phút cũng tự bắt.
- Plugin bỏ sự kiện cũ hơn 30 phút (lúc EWARS tắt lâu); lịch dò và lịch đêm kéo bù.
- Điểm danh bằng app di động không phát sự kiện (plugin điểm danh ghi thẳng bảng), chỉ lịch dò bắt được.

## 6. Ghi lại dữ liệu cho test

```bash
npm run moodle:fixtures
```

Ghi câu trả lời thật của 3 hàm đọc vào `tests/fixtures/moodle/` (cần khóa đã dựng ở mục 2). Test không cần Moodle đang chạy.

## 7. Giới hạn

Chỉ để phát triển và trình bày: chạy http, không gửi email, Apache trong ảnh chính thức của MoodleHQ chạy tiến trình chính bằng root (ngoại lệ ở `docs/rules/06-security.md`). Đã đúng phiên bản Moodle và gói tiếng Việt của trường. Chưa giống ở 3 điểm: giao diện (trường dùng theme Fordson), bản plugin Điểm danh (chưa biết trường cài bản nào, nhóm dùng bản mới nhất cho 4.1), và cài đặt riêng của quản trị trường.

Moodle 4.1 đã hết hạn vá bảo mật từ tháng 12/2025: chỉ chạy ở máy, không mở ra ngoài.
