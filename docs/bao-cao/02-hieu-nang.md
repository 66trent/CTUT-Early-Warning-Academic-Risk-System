# Đo hiệu năng (đo lại Phase 18, 2026-12-22)

> Phase 18 (2026-12-22): tạo lại `ewars_perf` theo cấu trúc mới (14 luật, dữ liệu theo buổi / bài / ngày) và đo lại toàn bộ. Số đo của Đồ án 3 xem file này ở tag `v1-do-an-3`.

Đối chiếu `docs/rules/05-performance.md`. Dữ liệu GIẢ trên DB riêng `ewars_perf` (không đụng DB demo).

**Cách chạy lại**

```bash
# 1 lần: tạo DB + schema (thay ewars bằng tên DB của bạn)
docker compose exec postgres psql -U ewars -d ewars -c "CREATE DATABASE ewars_perf"
DATABASE_URL=postgresql://ewars:<mật khẩu>@localhost:5432/ewars_perf npm run db:init
DATABASE_URL=… npm run migration:run && DATABASE_URL=… npm run seed
DATABASE_URL=… npm run perf:seed      # sinh dữ liệu (~20 giây)
DATABASE_URL=… npm run perf:measure   # in các bảng dưới đây
```

**Quy mô dữ liệu** (`scripts/perf-config.ts`, ngẫu nhiên có hạt giống cố định): 5.000 sinh viên · 100 lớp sinh hoạt (5 khoa) · 50 Cố vấn học tập · 500 lớp học phần · 25.000 lượt đăng ký · 7.500 buổi, 200.000 dòng điểm danh · 3.000 bài, 46.065 lượt nộp, 90.572 lượt trắc nghiệm · 422.610 dòng truy cập ngày · 147.105 lượt mở tài liệu.

**Máy đo**: AMD Ryzen 7 8745H, RAM 15 GB, Windows 11; PostgreSQL 16 trong Docker; Node 22 chạy ngoài Docker (giống worker).

## Chạy đánh giá 1 học kỳ

| Lần chạy | Sinh viên | Dấu hiệu | Cảnh báo mới / cập nhật | Thời gian | Bộ nhớ heap cao nhất |
|---|---|---|---|---|---|
| Cả học kỳ — lần đầu (tạo cảnh báo) | 5000 | 13250 | 2197 / 0 | 16.1 giây | 577 MB |
| Cả học kỳ — chạy lại (cập nhật) | 5000 | 13250 | 0 / 2197 | 11.5 giây | 758 MB |
| Theo 1 học phần | 650 | 367 | 0 / 146 | 1.0 giây | 477 MB |

## Truy vấn màn hình (trung vị 5 lần, sau 1 lần làm nóng)

| Màn hình / truy vấn | Thời gian |
|---|---|
| Danh sách cảnh báo Admin (trang 1, 20 dòng) | 17 ms |
| Danh sách cảnh báo Admin, lọc 1 khoa | 14 ms |
| Cảnh báo cần xử lý của 1 Cố vấn học tập | 12 ms |
| Chi tiết 1 cảnh báo | 14 ms |
| Hồ sơ học tập 1 sinh viên | 75 ms |
| Tổng quan Admin (toàn trường) | 103 ms |
| Tổng quan Admin (1 khoa) | 41 ms |
| Tổng quan Cố vấn học tập (số liệu chung) | 28 ms |
| Tổng quan Cố vấn học tập (lớp, sinh viên cần chú ý, hẹn, hoạt động) | 3 ms |
| Trang "Bắt đầu" (đếm dữ liệu) | 10 ms |
| Form chạy đánh giá (học phần theo khoa) | 26 ms |
| Tìm sinh viên (trang 1) | 9 ms |
| Tìm nhanh Ctrl+K theo họ tên không dấu (Admin) | 20 ms |
| Tìm nhanh Ctrl+K (Cố vấn học tập, 1 lớp) | 2 ms |
| Nhật ký hệ thống (trang 1, không lọc) | 3 ms |

## EXPLAIN ANALYZE — danh sách cảnh báo của 1 Cố vấn học tập

```
Nested Loop  (cost=0.56..71.02 rows=63 width=272) (actual time=0.038..0.245 rows=57 loops=1)
  Buffers: shared hit=402
  ->  Nested Loop  (cost=0.28..22.56 rows=100 width=8) (actual time=0.024..0.052 rows=100 loops=1)
        Buffers: shared hit=8
        ->  Seq Scan on administrative_classes c  (cost=0.00..3.25 rows=2 width=9) (actual time=0.006..0.011 rows=2 loops=1)
              Filter: ((advisor_id)::text = 'PGV001'::text)
              Rows Removed by Filter: 98
              Buffers: shared hit=2
        ->  Index Scan using "IDX_de6ad4ae6936dce474e2823984" on students s  (cost=0.28..9.16 rows=50 width=17) (actual time=0.009..0.017 rows=50 loops=2)
              Index Cond: ((class_id)::text = (c.class_id)::text)
              Buffers: shared hit=6
  ->  Index Scan using "IDX_32d95b6b7b8f2ef210d908de0f" on alerts a  (cost=0.28..0.47 rows=1 width=272) (actual time=0.001..0.002 rows=1 loops=100)
        Index Cond: (((student_id)::text = (s.student_id)::text) AND ((term_id)::text = 'PHK1_2026'::text))
        Filter: (status = ANY ('{OPEN,ACKNOWLEDGED,IN_PROGRESS,REOPENED}'::alert_status[]))
        Buffers: shared hit=394
Planning:
  Buffers: shared hit=42
Planning Time: 0.528 ms
Execution Time: 0.294 ms
```

## EXPLAIN ANALYZE — danh sách cảnh báo Admin

```
Hash Join  (cost=158.75..403.08 rows=3153 width=272) (actual time=0.915..2.146 rows=2197 loops=1)
  Hash Cond: ((s.class_id)::text = (c.class_id)::text)
  Buffers: shared hit=232
  ->  Hash Join  (cost=154.50..390.20 rows=3153 width=281) (actual time=0.876..1.824 rows=2197 loops=1)
        Hash Cond: ((a.student_id)::text = (s.student_id)::text)
        Buffers: shared hit=230
        ->  Seq Scan on alerts a  (cost=0.00..227.41 rows=3153 width=272) (actual time=0.004..0.604 rows=2197 loops=1)
              Filter: ((term_id)::text = 'PHK1_2026'::text)
              Buffers: shared hit=188
        ->  Hash  (cost=92.00..92.00 rows=5000 width=17) (actual time=0.834..0.834 rows=5000 loops=1)
              Buckets: 8192  Batches: 1  Memory Usage: 304kB
              Buffers: shared hit=42
              ->  Seq Scan on students s  (cost=0.00..92.00 rows=5000 width=17) (actual time=0.002..0.284 rows=5000 loops=1)
                    Buffers: shared hit=42
  ->  Hash  (cost=3.00..3.00 rows=100 width=9) (actual time=0.023..0.023 rows=100 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 13kB
        Buffers: shared hit=2
        ->  Seq Scan on administrative_classes c  (cost=0.00..3.00 rows=100 width=9) (actual time=0.004..0.008 rows=100 loops=1)
              Buffers: shared hit=2
Planning:
  Buffers: shared hit=18
Planning Time: 0.266 ms
Execution Time: 2.344 ms
```

## Kết luận

- Đánh giá cả học kỳ 5.000 sinh viên mất **16,1 giây** lần đầu, **11,5 giây** khi chạy lại; chạy nền trong worker nên không chặn người dùng.
- **Bộ nhớ heap lên tới 758 MB** (trước Phase 18: 214 MB): dữ liệu lớp học phần của cả học kỳ nạp một lần. Worker nên có ≥ 1 GB RAM; số sinh viên lớn hơn nhiều thì phải chia theo nhóm học phần.
- Mọi màn hình **≤ 103 ms**, dưới ngưỡng 300 ms (`docs/rules/05`), giữ phân trang `skip/take`.
- **Lỗi hiệu năng tìm được nhờ đo:** hồ sơ 1 sinh viên ban đầu mất **2.361 ms** vì đọc dữ liệu mọi lớp học phần của học kỳ. Sửa: chỉ đọc các lớp em đó học → **75 ms**. Cùng lần sửa, đánh giá cả học kỳ giảm từ 25,2 xuống 16,1 giây vì bỏ vòng lọc lặp lại.
- Dữ liệu đo là ngẫu nhiên, chỉ nói về tốc độ; tỷ lệ cảnh báo ở đây không có ý nghĩa nghiệp vụ.
