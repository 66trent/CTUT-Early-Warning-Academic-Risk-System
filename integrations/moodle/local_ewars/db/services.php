<?php
// CTUT-EWARS — 3 hàm web service CHỈ ĐỌC cho đồng bộ bản 3 (Phase 18, docs/tich-hop-moodle.md mục 2b).
// Lõi Moodle không có hàm đọc nhật ký khóa học, hạn riêng, lúc thêm hoạt động → plugin tự cung cấp.

defined('MOODLE_INTERNAL') || die();

$functions = [
    'local_ewars_get_courses' => [
        'classname' => 'local_ewars\external\get_courses',
        'description' => 'Courses with their ID number (section code) — read only.',
        'type' => 'read',
        'capabilities' => 'local/ewars:read',
    ],
    'local_ewars_get_course_snapshot' => [
        'classname' => 'local_ewars\external\get_course_snapshot',
        'description' => 'Structure, enrolments, attendance and grades of one course — read only.',
        'type' => 'read',
        'capabilities' => 'local/ewars:read',
    ],
    'local_ewars_get_course_logs' => [
        'classname' => 'local_ewars\external\get_course_logs',
        'description' => 'Course log events, paged, without IP address — read only.',
        'type' => 'read',
        'capabilities' => 'local/ewars:read',
    ],
];
