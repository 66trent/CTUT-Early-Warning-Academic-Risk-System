# Tài liệu dự án CTUT-EWARS

Bộ tài liệu này dành cho **thành viên mới**. Bạn không cần biết trước gì về dự án, cũng không cần giỏi lập trình. Đọc theo thứ tự từ chương 1.

> Muốn cài hệ thống về máy để vừa đọc vừa bấm thử: xem [Hướng dẫn cài đặt](../huong-dan-cai-dat.md). Nên cài trước, vì đọc chương 4 và 5 với màn hình thật sẽ dễ hiểu hơn nhiều.

## Mục lục

| Chương | Trả lời câu hỏi | Cần biết lập trình? |
|---|---|---|
| [1. Tổng quan](01-tong-quan.md) | Dự án là gì, giúp ai, làm và không làm gì? | Không |
| [2. Kiến thức nền](02-kien-thuc-nen.md) | Các từ như "lớp học phần", "Moodle", "Docker", "dấu hiệu" nghĩa là gì? | Không |
| [3. Dữ liệu](03-du-lieu.md) | Dữ liệu từ đâu ra, đi qua những bước nào, lưu ở đâu? | Không |
| [4. Bộ 14 luật](04-bo-luat.md) | Hệ thống dựa vào đâu để cảnh báo một sinh viên? | Không |
| [5. Chức năng và màn hình](05-chuc-nang.md) | Từng vai trò thấy gì, bấm gì? | Không |
| [6. Kiến trúc và code](06-kien-truc.md) | Phần mềm gồm những khối nào, code nằm ở đâu, sửa thế nào cho đúng? | Có |
| [7. Đề tài nghiên cứu](07-nghien-cuu.md) | Nhóm nghiên cứu câu hỏi gì, làm thế nào, học máy dùng ra sao? | Không |
| [8. Tiến độ và việc còn lại](08-tien-do.md) | Đã làm gì, đang ở đâu, còn gì phải làm? | Không |
| [9. Hỏi đáp](09-hoi-dap.md) | Các câu hay bị hỏi, trả lời thế nào? | Không |

Ít thời gian thì đọc chương **1 → 4 → 7** trước. Ba chương đó đủ để tham gia họp nhóm.

## Ba điều phải nhớ trước khi đọc tiếp

1. **Dữ liệu trong hệ thống hiện nay là mô phỏng.** Không có sinh viên hay giảng viên thật nào. Khi trình bày cho bất kỳ ai, phải nói rõ điều này.
2. **Cảnh báo chỉ để tham khảo.** Hệ thống không cấm thi ai, không chấm rớt ai, không sửa hồ sơ chính thức của ai.
3. **Repo này đang công khai trên Internet.** Không đưa lên dữ liệu sinh viên thật, tên giảng viên tham gia nghiên cứu, mật khẩu hay file `.env`.

## Khi tài liệu này nói khác với chỗ khác

Tài liệu này viết cho dễ hiểu nên có lược bớt chi tiết. Đặc tả chính xác nằm ở [docs/rules](../rules/). Nếu hai bên khác nhau thì **`docs/rules` đúng**; báo nhóm để sửa lại tài liệu này.

Số liệu ví dụ trong các chương lấy từ bộ dữ liệu mô phỏng [HK2_2025](../du-lieu/HK2_2025/README.md), viết theo trạng thái dự án ngày 23/12/2026 (xong Phase 18).
