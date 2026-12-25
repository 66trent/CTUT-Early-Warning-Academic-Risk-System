<?php
// CTUT-EWARS — plugin nối Moodle với EWARS (docs/tich-hop-moodle.md mục 2b, 4, 4b):
// 1. Báo sự kiện (Phase 10c): chỉ gửi "chuông báo" (tên sự kiện + mã số, ký HMAC) — không gửi điểm, họ
//    tên, nội dung bài. EWARS nhận chuông rồi tự gọi lại web service chỉ đọc để lấy dữ liệu.
// 2. Ba hàm web service CHỈ ĐỌC (Phase 18): danh sách khóa (kèm danh mục + số đếm, Phase 18b), ảnh chụp 1 khóa, nhật ký 1 khóa.

defined('MOODLE_INTERNAL') || die();

$plugin->component = 'local_ewars';
$plugin->version   = 2026122500;
$plugin->requires  = 2022112800; // Moodle 4.1 (bản của trường); bản mới hơn: compat.php.
$plugin->maturity  = MATURITY_BETA;
$plugin->release   = '0.4 (Moodle 4.1)';
