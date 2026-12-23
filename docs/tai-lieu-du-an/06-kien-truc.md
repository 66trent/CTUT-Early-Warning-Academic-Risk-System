# 6. Kiến trúc và code

[← Chương 5](05-chuc-nang.md) · [Mục lục](README.md) · [Chương 7 →](07-nghien-cuu.md)

Chương này dành cho người sẽ đọc hoặc sửa code. Nếu bạn chỉ làm phần nghiên cứu, đọc 6.1, 6.2 rồi sang chương 7.

## 6.1. Các khối của hệ thống

```mermaid
flowchart TB
    U[Trình duyệt] -->|bấm, xem| APP[app: Next.js<br/>cổng 3000]
    APP <--> DB[(postgres<br/>cơ sở dữ liệu)]
    APP -->|giao việc| Q[redis<br/>hàng đợi]
    Q --> W[worker<br/>chạy ngầm]
    W <--> DB
    APP -->|file gốc| M[(minio<br/>kho file)]
    M --> W
    W -->|email| MH[mailhog<br/>hộp thư giả]
    MO[moodle<br/>không bắt buộc] -.->|chỉ đọc| W
```

Mỗi khối là một container Docker. File [`docker-compose.yml`](../../docker-compose.yml) mô tả tất cả.

**Chuyện gì xảy ra khi quản trị viên bấm "Chạy đánh giá"?**

1. Trình duyệt gửi yêu cầu tới `app`.
2. `app` kiểm tra người này có quyền không, tạo một dòng "lần đánh giá", bỏ việc vào hàng đợi, trả lời ngay "đang chạy".
3. `worker` lấy việc ra, đọc dữ liệu từng nhóm 200 sinh viên, chạy 14 luật, ghi dấu hiệu, gộp cảnh báo.
4. `worker` gửi thông báo cho cố vấn liên quan.
5. Màn hình tự cập nhật tiến độ cho tới khi xong.

## 6.2. Thư mục trong repo

| Thư mục | Chứa gì |
|---|---|
| `src/app/` | Các trang web. Mỗi thư mục con là một đường dẫn: `src/app/admin/rules` là trang `/admin/rules` |
| `src/components/` | Mảnh giao diện dùng lại: bảng, nút, thẻ cảnh báo |
| `src/modules/` | **Logic nghiệp vụ**, chia 4 phần (xem bên dưới) |
| `src/db/` | Định nghĩa bảng (`entities`), thay đổi cấu trúc (`migrations`), dữ liệu ban đầu (`seeds`) |
| `src/lib/` | Tiện ích chung: đăng nhập, phân quyền, ngày giờ, gửi mail |
| `src/workers/` | Chương trình chạy ngầm |
| `scripts/` | Các lệnh `npm run …` |
| `tests/` | Kiểm thử tự động |
| `integrations/moodle/` | Moodle của nhóm: Docker, phần mở rộng `local_ewars`, chương trình sinh dữ liệu |
| `docs/` | Tài liệu |
| `public/templates/` | File mẫu để nhập dữ liệu |

Bốn phần trong `src/modules/`:

| Module | Lo việc gì | File nên mở đầu tiên |
|---|---|---|
| `data-import` | Nhập file, ghép 4 file, đồng bộ Moodle, chạy lại theo tuần | `teacher-files/merge.ts` |
| `rule-engine` | 14 luật, điểm ưu tiên, lần đánh giá | `evaluator/rules/att-01.ts` |
| `alerts` | Cảnh báo, can thiệp, thông báo, email | `services/alert-decision.ts` |
| `admin` | Tài khoản, lớp, học kỳ, nhật ký | `services/setup-steps.ts` |

## 6.3. Một luật trong code

Mỗi luật là một file trong `src/modules/rule-engine/evaluator/rules/`. Mở [`att-01.ts`](../../src/modules/rule-engine/evaluator/rules/att-01.ts), bạn sẽ thấy ba phần:

- `meta`: mã, tên, nhóm;
- `defaultCondition`: ngưỡng mặc định 10 / 15 / 20;
- `evaluate(...)`: nhận số liệu đã tính sẵn, trả về "có báo hay không, mức gì, câu lý do".

Hàm `evaluate` **không đọc cơ sở dữ liệu, không biết hôm nay là ngày mấy**. Cùng đầu vào thì luôn cùng đầu ra. Nhờ vậy viết test rất dễ và phép tính luôn lặp lại được, điều bắt buộc với nghiên cứu.

## 6.4. Quy tắc khi sửa code

| Muốn sửa | Phải làm |
|---|---|
| Ngưỡng của luật | Không sửa code. Đổi trên màn hình Cấu hình luật |
| Cách tính của luật | Sửa `docs/rules/08` **trước**, rồi `tinh_ket_qua.py`, rồi mới sửa code và test |
| Cấu trúc bảng | Sửa file trong `src/db/entities`, sinh migration mới. **Không sửa migration cũ** |
| Dữ liệu hoặc kết quả mong đợi | Không bao giờ sửa chỉ để test xanh |
| Chữ trên giao diện | Dùng đúng từ đã thống nhất ở [docs/rules/07](../rules/07-ux-design.md) |

Vì sao sửa tài liệu trước? Vì `tinh_ket_qua.py` là chương trình **độc lập**, tính 14 luật chỉ theo lời văn, không dùng code của hệ thống. Hai bên ra cùng kết quả mới tin được. Nếu sửa cả hai theo nhau cho khớp thì mất tác dụng kiểm tra.

## 6.5. Chạy để phát triển

Chạy bằng Docker như hướng dẫn cài đặt thì mỗi lần sửa code phải dựng lại. Khi lập trình, dùng cách này để sửa là thấy ngay:

```bash
docker compose stop app worker
```

```bash
docker compose up -d postgres redis minio mailhog
```

Mở **hai** cửa sổ lệnh, mỗi cửa sổ chạy một lệnh:

```bash
npm run dev
```

```bash
npm run worker:dev
```

Mở http://localhost:3000 như thường. Làm xong thì bấm `Ctrl + C` ở cả hai cửa sổ, rồi quay lại bản Docker:

```bash
docker compose --profile dev up -d --build
```

`npm run dev` tự sinh thêm file `AGENTS.md` ở thư mục gốc. File này của Next.js, không phải của nhóm: để yên, không đưa vào commit.

> Không chạy hai cách cùng lúc. Cổng 3000 sẽ bị tranh nhau, và hai worker sẽ giành việc của nhau.

## 6.6. Kiểm tra trước khi gửi code

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm run format:check
```

```bash
npm test
```

| Lệnh | Bắt lỗi gì |
|---|---|
| `typecheck` | Dùng sai kiểu dữ liệu |
| `lint` | Viết không theo quy tắc, dễ sinh lỗi |
| `format:check` | Trình bày code không thống nhất (sửa bằng `npm run format`) |
| `npm test` | Tính sai. Cần Docker đang chạy, mất vài phút |

Khi đẩy code lên, GitHub chạy lại toàn bộ các bước này (gọi là **CI**). Dấu ✔ xanh mới được gộp.

## 6.7. Làm việc chung bằng Git

Không ai đẩy thẳng lên nhánh `main`. Mỗi việc một nhánh:

```bash
git checkout main
```

```bash
git pull
```

```bash
git checkout -b ten-viec-cua-ban
```

Sửa xong thì lưu và đẩy lên:

```bash
git add .
```

```bash
git status
```

Đọc kỹ danh sách file. **Không được có** `.env`, `du-lieu-that/`, hay file có thông tin người thật. Ổn rồi mới tiếp:

```bash
git commit -m "Mô tả ngắn việc đã làm"
```

```bash
git push -u origin ten-viec-cua-ban
```

Vào trang GitHub của repo, bấm **Compare & pull request**, mô tả việc đã làm, nhờ một người khác xem rồi mới gộp. Muốn đẩy code lên, bạn phải được chủ repo thêm vào mục Collaborators.

## 6.8. Đọc sâu hơn

| Muốn biết | Đọc |
|---|---|
| Toàn bộ quy tắc kỹ thuật | [docs/rules/00](../rules/00-project-context.md) đến [12](../rules/12-data-schema-ops.md) |
| Lịch sử quyết định, lỗi đã gặp | [docs/HANDOFF.md](../HANDOFF.md) (viết cho người đã quen dự án, khá dày) |
| Từng phase đã làm gì | [PROGRESS.md](../../PROGRESS.md), [docs/implement.md](../implement.md) |
| Tích hợp Moodle | [docs/tich-hop-moodle.md](../tich-hop-moodle.md), [docs/huong-dan-moodle.md](../huong-dan-moodle.md) |
| Kiểm thử, hiệu năng, bảo mật | [docs/bao-cao](../bao-cao/) |

[← Chương 5](05-chuc-nang.md) · [Mục lục](README.md) · [Chương 7: Đề tài nghiên cứu →](07-nghien-cuu.md)
