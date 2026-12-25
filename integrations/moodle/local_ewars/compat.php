<?php
// CTUT-EWARS — chạy được từ Moodle 4.1 (bản của trường) tới 5.x. Moodle 4.2 dời các lớp web service vào
// `core_external\`; bản 4.1 còn để ở phạm vi toàn cục → đặt bí danh để 3 hàm đọc dùng chung 1 cách viết.

defined('MOODLE_INTERNAL') || die();

global $CFG;

if (!class_exists('core_external\external_api')) {
    require_once($CFG->libdir . '/externallib.php');
    foreach (['external_api', 'external_function_parameters', 'external_multiple_structure',
            'external_single_structure', 'external_value'] as $ewarsclass) {
        class_alias($ewarsclass, 'core_external\\' . $ewarsclass);
    }
    unset($ewarsclass);
}
