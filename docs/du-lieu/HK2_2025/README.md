# Dữ liệu HK2_2025 — 5 lớp học phần

> **Dữ liệu mô phỏng.** Họ tên, MSSV, điểm danh, bài làm, truy cập đều do chương trình sinh ra trên Moodle của nhóm; không có sinh viên hay giảng viên thật. Dùng để kiểm chứng quy trình (Moodle, ghép file, luật, học máy) trước khi có dữ liệu thật ở HK2 2026–2027. Kết quả trên bộ này **không** nói được độ chính xác của luật hay của mô hình học máy với sinh viên thật. Khi báo cáo phải nêu rõ điều này.

## Quy mô

Học kỳ 2, 2025–2026: 05/01/2026 → 17/05/2026, 19 tuần, nghỉ Tết 09–22/02. 326 sinh viên của 5 lớp sinh hoạt (MSSV từ `…901` để không trùng sinh viên thật), 335 lượt đăng ký, mỗi khóa 15 buổi (Mạng máy tính chia 2 nhóm thực hành nên mỗi em 22 buổi).

| Mã lớp học phần | Học phần | Lớp chính | Sinh viên | Điểm riêng |
|---|---|---|---:|---|
| `010100089202` | Mạng máy tính | CNTT2411 | 75 | 2 nhóm thực hành, bài theo nhóm |
| `010100089102` | Hệ điều hành | KTPM2411 | 70 | nhiều trắc nghiệm; 1 buổi quên mở điểm danh, 1 buổi quên điểm danh |
| `010100090201` | Phân tích và thiết kế hệ thống thông tin | HTTT2411 | 65 | chỉ có bài nộp, không trắc nghiệm |
| `010100089601` | Trí tuệ nhân tạo | KHMT2411 | 63 | 3 em gia hạn riêng, 5 em đăng ký muộn |
| `010100229901` | Phân tích cơ sở dữ liệu lớn | KHDL2411 | 62 | 2 em rút giữa kỳ |

Lớp nào cũng có thêm vài sinh viên lớp khác đăng ký học lại và vài em vào khóa muộn.

## Dữ liệu sinh ra thế nào

`integrations/moodle/cli/ewars_hoc_ky.php` dựng khóa trên Moodle rồi thực hiện từng thao tác (mở tài liệu, tự điểm danh, nộp bài, làm trắc nghiệm, chấm điểm) qua đúng mã của Moodle, sau đó lùi thời gian. Nhật ký, sổ điểm, file điểm danh vì vậy có đúng dạng của khóa thật.

Mỗi sinh viên có đặc điểm riêng (chăm chỉ, năng lực, thói quen nộp bài) với nhiễu ngẫu nhiên, theo 1 trong 6 kiểu diễn biến: đều, sát giờ, nước rút, thất thường, sa sút, bỏ môn. **Luật cảnh báo không được dùng khi sinh dữ liệu**, nên cảnh báo và nhãn cuối kỳ không bị khớp sẵn với nhau. Chạy lại cùng hạt giống ra cùng hành vi, kể cả khi đổi phiên bản Moodle (từ 25/12/2026 dựng trên Moodle 4.1.22+, cùng bản với trường; bộ dữ liệu trùng khớp bản dựng trên 5.3).

## Các file

| Đường dẫn | Nội dung |
|---|---|
| `sinh-vien.csv` | danh sách sinh viên, nhập ở trang Nhập dữ liệu |
| `tep-giang-vien/<mã>/` | 4 file như giảng viên gửi (giao diện tiếng Việt): sao lưu khóa (không kèm sinh viên), điểm danh, sổ điểm, nhật ký |
| `bo-du-lieu/<mã>/` | 14 file CSV do `npm run ghep` ghép ra + `bao-cao-kiem-tra.md` (kiểm tra chéo) |
| `tinh_ket_qua.py` | tính độc lập kết quả 14 luật từ `bo-du-lieu` |
| `ket-qua-mong-doi.json`, `bang-doi-chieu.csv`, `KET_QUA_MONG_DOI.md` | kết quả mong đợi theo tuần |

`bo-du-lieu` không chứa họ tên, email, địa chỉ IP. `tep-giang-vien` giữ nguyên dạng Moodle xuất ra nên có họ tên và IP (đều là giả).

## Lệnh

```bash
npm run moodle:up                                   # bật Moodle
npm run moodle:hoc-ky                               # dựng lại 5 khóa, xuất 4 file, ghép (khoảng 5 phút)
python docs/du-lieu/HK2_2025/tinh_ket_qua.py        # tính lại kết quả mong đợi
npm run demo:reset -- --yes --evaluate=3            # nạp vào EWARS, đánh giá 3 mốc
npm run chay-lai -- --help                          # chạy lại theo từng tuần
```

Dựng lại xong phải tính lại kết quả mong đợi rồi chạy `npm test`.

## Dùng cho học máy

Nhãn "có nguy cơ" lấy từ số liệu cả kỳ, không lấy từ cảnh báo của hệ thống: vắng trên 20% số buổi, hoặc điểm trung bình các bài dưới 50% (bài không nộp tính 0), hoặc bỏ ngang 3 tuần cuối. Riêng điều kiện vắng trùng với mức Rất cao của `ATT-01`, nên khi chấm phải tách các em đã vượt 20% tại mốc (`docs/rules/08`, mục "Chấm hiệu quả").

Tỷ lệ nhãn tùy cách hiểu "bỏ ngang 3 tuần cuối", **chờ giảng viên hướng dẫn chốt** (335 lượt đăng ký):

| Cách hiểu | Tỷ lệ |
|---|---:|
| Không có hoạt động học ở 3 tuần có dạy cuối cùng (tuần 15–17) | 29,9% |
| Không có sự kiện nào trong nhật ký ở 3 tuần lịch cuối (tuần 17–19, theo `08`) | 30,7% |
| Không có hoạt động học ở 3 tuần lịch cuối (tuần 17–19) | 34,9% |

Phase 19 cài công cụ tính nhãn, học máy và chỉ số có script chạy lại được.
