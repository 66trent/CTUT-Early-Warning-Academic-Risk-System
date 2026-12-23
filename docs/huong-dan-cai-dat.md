# Hướng dẫn cài đặt CTUT-EWARS trên máy của bạn

Làm lần lượt từng bước, từ trên xuống. Bạn không cần biết lập trình: chỉ cần chép lệnh, dán vào cửa sổ lệnh, bấm Enter, rồi so kết quả với phần **"Thấy như thế này là đúng"**.

Kết quả đúng thì mới sang bước tiếp theo. Kết quả khác thì xem [Khi gặp lỗi](#khi-gặp-lỗi) ở cuối trang.

> Hướng dẫn viết cho **Windows 10 / 11** và đã thử trọn vẹn trên Windows 11. Máy Mac hoặc Linux dùng cùng các lệnh từ bước 2 trong ứng dụng Terminal, nhưng nhóm chưa thử.

## Trước khi bắt đầu

| Cần có | Tối thiểu |
|---|---|
| Bộ nhớ RAM | 8 GB |
| Ổ đĩa còn trống | 15 GB |
| Mạng | Ổn định. Lần đầu tải khoảng 2–3 GB |
| Quyền trên máy | Cài được phần mềm |

Việc cài đặt **không ảnh hưởng** tới ai khác. Hệ thống chỉ chạy trong máy bạn, người ngoài không vào được, dữ liệu bên trong đều là giả, và email không gửi ra ngoài.

Tám bước, chỉ phải làm một lần:

1. Cài 3 phần mềm
2. Tải mã nguồn
3. Cài thư viện
4. Tạo file cấu hình
5. Khởi động hệ thống
6. Nạp dữ liệu
7. Đăng nhập
8. Kiểm tra lần cuối

---

## Bước 1. Cài 3 phần mềm

### 1a. Git (để tải mã nguồn)

Vào https://git-scm.com/download/win, tải bản **64-bit**, mở file vừa tải. Cứ bấm **Next** cho tới hết, không cần đổi gì.

### 1b. Node.js 22 (để chạy các lệnh)

Vào https://nodejs.org/en/download, chọn phiên bản **v22** (LTS), tải bộ cài **Windows Installer (.msi)**, mở lên và bấm **Next** tới hết.

Chọn đúng số 22 vì nhóm đang dùng bản này.

### 1c. Docker Desktop (để chạy cơ sở dữ liệu và các phần còn lại)

1. Vào https://www.docker.com/products/docker-desktop/, tải bản cho Windows. Đa số máy chọn **AMD64**.
2. Mở file vừa tải, giữ nguyên ô **Use WSL 2**, bấm **OK**, chờ xong thì **khởi động lại máy**.
3. Mở **Docker Desktop** từ menu Start. Đọc và đồng ý điều khoản nếu được hỏi. Không cần tạo tài khoản, chọn **Skip** ở phần đăng nhập.
4. Chờ tới khi góc dưới bên trái hiện **Engine running** màu xanh.

### 1d. Kiểm tra cả ba

Mở cửa sổ lệnh **mới**: bấm phím **Windows**, gõ `cmd`, bấm Enter vào **Command Prompt**.

> Dùng **Command Prompt**, không dùng PowerShell. PowerShell trên nhiều máy mặc định chặn lệnh `npm`.

Chép từng lệnh sau, dán vào (bấm chuột phải để dán), bấm Enter:

```bat
git --version
```

```bat
node -v
```

```bat
docker --version
```

**Thấy như thế này là đúng** (số phía sau có thể khác):

```text
git version 2.51.0.windows.1
v22.23.1
Docker version 29.10.2, build 57d3ebd
```

Nếu báo `is not recognized` thì đóng cửa sổ lệnh, mở lại rồi thử lần nữa.

---

## Bước 2. Tải mã nguồn

Tạo một thư mục riêng cho dự án:

```bat
mkdir C:\duan
```

Đi vào thư mục đó:

```bat
cd /d C:\duan
```

Tải mã nguồn về thư mục tên `ewars`:

```bat
git clone https://github.com/66trent/CTUT-Early-Warning-Academic-Risk-System.git ewars
```

Đi vào thư mục vừa tải:

```bat
cd ewars
```

**Thấy như thế này là đúng:** đầu dòng lệnh hiện `C:\duan\ewars>`.

> **Từ đây về sau, mọi lệnh đều phải gõ khi đang ở trong thư mục `ewars`.** Mỗi lần mở cửa sổ lệnh mới, gõ `cd /d C:\duan\ewars` trước.

Muốn đặt ở chỗ khác cũng được, nhưng tránh thư mục có dấu tiếng Việt hoặc khoảng trắng trong tên, và tránh OneDrive, Google Drive (chúng sẽ đồng bộ hàng chục nghìn file nhỏ, làm máy rất chậm).

---

## Bước 3. Cài thư viện

```bat
npm ci
```

Mất khoảng 2–5 phút. Sẽ có nhiều dòng `npm warn deprecated…` và một thông báo `vulnerabilities`. **Đó là bình thường, bỏ qua.**

**Thấy như thế này là đúng:** có dòng `added … packages` và dấu nhắc lệnh hiện trở lại, không có chữ `npm error`.

> Màn hình có thể gợi ý chạy `npm audit fix --force`. **Đừng chạy.** Lệnh đó thay đổi phiên bản thư viện và làm hỏng dự án.

---

## Bước 4. Tạo file cấu hình

```bat
npm run env:init
```

Lệnh này tạo file tên `.env` trong thư mục `ewars`, chứa mật khẩu ngẫu nhiên của riêng máy bạn.

**Thấy như thế này là đúng:**

```text
Đã tạo file .env với mật khẩu ngẫu nhiên.
Tài khoản quản trị: xem 2 dòng ADMIN_SEED_EMAIL và ADMIN_SEED_PASSWORD trong file .env.
```

> **Không gửi file `.env` cho ai và không đưa lên GitHub.** Git đã được cài để tự bỏ qua file này.

---

## Bước 5. Khởi động hệ thống

Nhìn lại Docker Desktop, chắc chắn vẫn đang **Engine running**. Sau đó:

```bat
docker compose --profile dev up -d --build
```

Lần đầu mất khoảng 5–15 phút tùy mạng, vì phải tải và đóng gói các phần. Những lần sau chỉ vài giây.

Khi dấu nhắc lệnh hiện trở lại, kiểm tra:

```bat
docker compose ps
```

**Thấy như thế này là đúng:** đủ **6 dòng**, cột STATUS đều bắt đầu bằng `Up`. Bảng thật có thêm vài cột khác, bạn chỉ cần nhìn cột NAME và STATUS:

```text
ewars-app-1        Up 30 seconds (healthy)
ewars-mailhog-1    Up 36 seconds
ewars-minio-1      Up 36 seconds
ewars-postgres-1   Up 36 seconds (healthy)
ewars-redis-1      Up 36 seconds (healthy)
ewars-worker-1     Up 30 seconds
```

`ewars-app-1` ghi `health: starting` thì chờ nửa phút rồi gõ lại lệnh kiểm tra.

---

## Bước 6. Nạp dữ liệu

Hệ thống đã chạy nhưng còn trống. Lệnh sau tạo các bảng, nạp 326 sinh viên giả của 5 lớp và chạy sẵn 3 lần đánh giá:

```bat
npm run demo:reset -- --yes --evaluate=3
```

Mất khoảng 1–2 phút.

**Thấy như thế này là đúng** (phần cuối màn hình):

```text
▶ Chạy đánh giá 3 mốc chính thức
  Mốc 2026-02-15: xong, 81 cảnh báo mới
  Mốc 2026-03-15: xong, 73 cảnh báo mới
  Mốc 2026-04-19: xong, 66 cảnh báo mới

✔ Xong. …
```

Ba số **81, 73, 66** phải đúng y như trên. Đúng nghĩa là máy bạn tính ra kết quả giống máy của cả nhóm.

> Lệnh này **xóa sạch dữ liệu cũ** trong hệ thống trên máy bạn rồi nạp lại từ đầu. Sau này nghịch hỏng gì thì chạy lại lệnh này là về như mới.

---

## Bước 7. Đăng nhập

1. Mở trình duyệt, vào **http://localhost:3000**
2. Trang đăng nhập mở ở thẻ **Sinh viên** và báo "Đăng nhập bằng Google chưa được bật". Đây là bình thường.
3. Bấm sang thẻ **Cán bộ**.
4. Bấm dòng **Tài khoản trình diễn** ở phía dưới để mở danh sách.
5. Chọn vai muốn thử. Không cần nhập mật khẩu.

![Trang đăng nhập, thẻ Cán bộ, đã mở danh sách tài khoản trình diễn](tai-lieu-du-an/hinh/dang-nhap-can-bo.jpg)

| Bấm nút | Vào vai |
|---|---|
| **Quản trị viên** | Người vận hành: nhập dữ liệu, cấu hình luật, xem toàn bộ |
| **GV001** … **GV005** | Cố vấn học tập của lớp ghi cùng hàng |
| **Sinh viên** | Một sinh viên của lớp ghi cùng hàng |

Đổi vai: bấm tên mình ở góc trên bên phải → **Đăng xuất**, rồi làm lại từ mục 3.

---

## Bước 8. Kiểm tra lần cuối

Đăng nhập **Quản trị viên**, mở **Tổng quan**. Bạn phải thấy:

- [ ] **Cảnh báo đang mở: 220**
- [ ] Dải màu đỏ ghi **49 cảnh báo mức rất cao chưa được xác nhận**
- [ ] http://localhost:8025 mở được và có thư trong hộp

![Trang Tổng quan sau khi cài đúng: 220 cảnh báo đang mở, 49 mức rất cao](screenshots/light-desktop-03-tong-quan.jpg)

Đủ ba mục là **cài đặt thành công**. Tiếp theo, làm [bài thực hành 15 phút](tai-lieu-du-an/05-chuc-nang.md#54-bài-thực-hành-15-phút) để làm quen, rồi đọc [tài liệu dự án](tai-lieu-du-an/README.md).

---

## Dùng hằng ngày

Mở cửa sổ lệnh và vào thư mục dự án trước: `cd /d C:\duan\ewars`

### Bật lên

Mở Docker Desktop, chờ **Engine running**, rồi:

```bat
docker compose --profile dev up -d
```

Vào http://localhost:3000.

### Tắt đi

```bat
docker compose --profile dev stop
```

Dữ liệu vẫn còn, lần sau bật lên dùng tiếp. Nếu không tắt, hệ thống sẽ tự chạy lại mỗi khi mở Docker Desktop.

### Lấy bản mới khi nhóm vừa cập nhật

Chạy lần lượt bốn lệnh:

```bat
git pull
```

```bat
npm ci
```

```bat
docker compose --profile dev up -d --build
```

```bat
npm run demo:reset -- --yes --evaluate=3
```

Lệnh cuối nạp lại dữ liệu từ đầu. Nếu muốn **giữ** dữ liệu đang có thì thay lệnh cuối bằng `npm run migration:run`.

### Các địa chỉ

| Địa chỉ | Là gì |
|---|---|
| http://localhost:3000 | Hệ thống chính |
| http://localhost:8025 | Hộp thư giả: xem email hệ thống "gửi" |
| http://localhost:9001 | Kho file gốc (ít dùng). Tên và mật khẩu là 2 dòng `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` trong `.env` |

---

## Khi gặp lỗi

Tìm dòng chữ giống với thông báo trên máy bạn.

| Thông báo hoặc hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `running scripts is disabled on this system` | Đang dùng PowerShell | Đóng lại, mở **Command Prompt** (bước 1d) |
| `'git'` / `'node'` / `'npm'` `is not recognized` | Cửa sổ lệnh mở từ trước khi cài | Đóng cửa sổ, mở lại. Vẫn lỗi thì khởi động lại máy |
| `Missing script` hoặc `no configuration file provided` | Đang đứng sai thư mục | Gõ `cd /d C:\duan\ewars` rồi thử lại |
| `dockerDesktopLinuxEngine` … `cannot find the file specified` | Docker Desktop chưa mở | Mở Docker Desktop, chờ **Engine running** |
| Docker Desktop báo lỗi **WSL** | Thành phần WSL của Windows cũ | Gõ `wsl --update`, xong khởi động lại máy |
| Docker Desktop báo **Virtualization** chưa bật | Máy tắt tính năng ảo hóa | Vào BIOS bật *Intel VT-x* hoặc *AMD SVM*. Tìm trên mạng "bật ảo hóa" kèm tên máy của bạn |
| `port is already allocated` hoặc `ports are not available` kèm một số cổng | Phần mềm khác đang dùng cổng đó | Xem [Trùng cổng](#trùng-cổng) |
| `password authentication failed for user "ewars"` | Máy đã cài PostgreSQL riêng, hoặc file `.env` bị tạo lại sau bước 5 | Xem [Sai mật khẩu cơ sở dữ liệu](#sai-mật-khẩu-cơ-sở-dữ-liệu) |
| `npm error` có chữ `ECONNRESET`, `ETIMEDOUT`, `network` | Mạng chập chờn | Chạy lại `npm ci` |
| Bước 5 đứng yên rất lâu ở `npm ci` | Mạng chập chờn khi tải | Bấm `Ctrl + C`, chạy lại lệnh |
| Bước 6 dừng lâu ở "Nhập danh sách sinh viên" | `worker` chưa chạy | Gõ `docker compose ps` xem `ewars-worker-1` có `Up` không. Không có thì làm lại bước 5 |
| Không mở được http://localhost:3000 | Hệ thống chưa khởi động xong | Chờ 1 phút. Vẫn không được thì gõ `docker compose logs app --tail 50` và gửi kết quả cho nhóm |
| Đăng nhập báo thử lại sau | Đăng nhập quá nhiều lần liên tiếp | Chờ 1 phút |
| Mở bằng điện thoại hoặc máy khác không được | Hệ thống chỉ cho chính máy bạn vào | Đúng thiết kế, không phải lỗi |

### Trùng cổng

Hệ thống cần các cổng **3000, 5432, 6379, 9000, 9001, 1025, 8025**. Tìm xem chương trình nào đang chiếm, ví dụ cổng 5432:

```bat
netstat -ano | findstr :5432
```

Số ở cuối dòng là mã chương trình (PID). Mở **Task Manager** → thẻ **Details**, tìm đúng số đó để biết tên.

- **Cổng 5432** thường do PostgreSQL cài từ môn học khác. Bấm phím Windows, gõ `services.msc`, tìm dòng bắt đầu bằng `postgresql`, chuột phải → **Stop**. Khi cần lại thì chọn **Start**.
- **Cổng 3000** thường do một dự án web khác đang chạy. Tắt cửa sổ lệnh của dự án đó.

Xong thì làm lại bước 5.

### Sai mật khẩu cơ sở dữ liệu

Trước hết kiểm tra máy có PostgreSQL riêng đang chạy không, theo cách ở mục trên, và tắt nó đi.

Nếu không phải, có thể file `.env` đã bị xóa rồi tạo lại nên mật khẩu không còn khớp. Lệnh sau **xóa toàn bộ dữ liệu của hệ thống trên máy bạn** để làm lại với mật khẩu mới:

```bat
docker compose --profile dev down -v
```

Rồi làm lại từ bước 5.

### Vẫn không được

Gửi cho nhóm đủ ba thứ:

1. Bạn đang ở **bước mấy**.
2. **Lệnh** vừa gõ.
3. **Ảnh chụp toàn bộ** thông báo lỗi, không cắt bớt.

Đừng gửi file `.env`.

---

## Phần thêm: chạy Moodle của nhóm

Chỉ cần khi bạn làm việc với phần đồng bộ Moodle hoặc muốn tự tay tải thử 4 file như giảng viên. Phần này nặng, cần thêm khoảng 5 GB ổ đĩa.

```bat
npm run moodle:up
```

Lần đầu mất khoảng 5–15 phút. Lệnh chạy xong thì Moodle còn tự cài thêm 1–2 phút nữa. Khi http://localhost:8080 hiện trang đăng nhập thì chạy tiếp:

```bat
npm run moodle:setup
```

**Thấy như thế này là đúng:** dòng cuối bắt đầu bằng `✔ Xong. Moodle: http://localhost:8080`.

Khởi động lại hệ thống để nhận kết nối vừa tạo:

```bat
docker compose --profile dev up -d
```

Moodle lúc này chưa có khóa học nào. Dựng 5 khóa mô phỏng (khoảng 5 phút):

```bat
npm run moodle:hoc-ky -- --dung
```

> Nhớ gõ đủ phần `-- --dung`. Thiếu phần đó, lệnh sẽ ghi đè bộ dữ liệu chung của nhóm.

**Thấy như thế này là đúng:** năm dòng kết thúc bằng `đã dựng`.

Cách đăng nhập Moodle và đồng bộ sang hệ thống: [Hướng dẫn Moodle](huong-dan-moodle.md), từ mục 3.

## Gỡ khỏi máy

Lệnh sau xóa mọi dữ liệu và phần đã đóng gói của dự án này trên máy bạn. Các dự án Docker khác không bị ảnh hưởng.

```bat
docker compose --profile dev --profile moodle down -v --rmi local
```

Sau đó xóa thư mục `C:\duan\ewars` bằng File Explorer.
