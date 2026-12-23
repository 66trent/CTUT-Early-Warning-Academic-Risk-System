<?php
// Quyền riêng của plugin: chỉ vai trò dịch vụ `ewarssync` được cấp (ewars_setup.php) — nhờ đó tài khoản
// dịch vụ KHÔNG còn cần các quyền ghi như mod/attendance:takeattendances, mod/assign:grade.

defined('MOODLE_INTERNAL') || die();

$capabilities = [
    'local/ewars:read' => [
        'riskbitmask' => RISK_PERSONAL,
        'captype' => 'read',
        'contextlevel' => CONTEXT_COURSE,
        'archetypes' => [],
    ],
];
