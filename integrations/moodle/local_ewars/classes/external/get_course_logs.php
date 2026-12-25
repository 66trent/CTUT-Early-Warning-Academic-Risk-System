<?php
// CTUT-EWARS — nhật ký 1 khóa học theo trang (id tăng dần). Không trả địa chỉ IP, không trả họ tên, bỏ sự
// kiện ẩn danh. Cùng nguồn với Báo cáo → Nhật ký mà giảng viên tải (logstore_standard).

namespace local_ewars\external;

defined('MOODLE_INTERNAL') || die();

require_once(__DIR__ . '/../../compat.php');

use context_course;
use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_multiple_structure;
use core_external\external_single_structure;
use core_external\external_value;

class get_course_logs extends external_api {
    private const MAX_LIMIT = 5000;

    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'courseid' => new external_value(PARAM_INT, 'Course id'),
            'afterid' => new external_value(PARAM_INT, 'Return events with a larger id', VALUE_DEFAULT, 0),
            'limit' => new external_value(PARAM_INT, 'Page size (max 5000)', VALUE_DEFAULT, self::MAX_LIMIT),
        ]);
    }

    public static function execute(int $courseid, int $afterid = 0, int $limit = self::MAX_LIMIT): array {
        global $DB;
        $params = self::validate_parameters(self::execute_parameters(),
            ['courseid' => $courseid, 'afterid' => $afterid, 'limit' => $limit]);
        $context = context_course::instance($params['courseid']);
        self::validate_context($context);
        require_capability('local/ewars:read', $context);
        $limit = max(1, min(self::MAX_LIMIT, $params['limit']));
        $rows = $DB->get_records_select('logstore_standard_log',
            'courseid = :courseid AND id > :afterid AND anonymous = 0',
            ['courseid' => $params['courseid'], 'afterid' => $params['afterid']],
            'id ASC',
            'id, timecreated, eventname, userid, relateduserid, objectid, contextlevel, contextinstanceid, other',
            0, $limit + 1);
        $more = count($rows) > $limit;
        $events = [];
        foreach (array_slice($rows, 0, $limit) as $r) {
            $events[] = [
                'id' => (int) $r->id,
                't' => (int) $r->timecreated,
                'name' => ltrim((string) $r->eventname, '\\'),
                'userid' => (int) $r->userid,
                'relateduserid' => (int) $r->relateduserid,
                'objectid' => (int) $r->objectid,
                'cmid' => (int) $r->contextlevel === CONTEXT_MODULE ? (int) $r->contextinstanceid : 0,
                'extra' => self::extra((string) $r->eventname, $r->other),
            ];
        }
        return ['events' => $events, 'more' => $more];
    }

    /** Đúng 1 giá trị EWARS cần trong `other`: cột điểm, cách ghi danh, loại hoạt động, nhóm. */
    private static function extra(string $eventname, ?string $other): string {
        $key = [
            '\core\event\user_graded' => 'itemid',
            '\core\event\user_enrolment_created' => 'enrol',
            '\core\event\user_enrolment_deleted' => 'enrol',
            '\core\event\course_module_created' => 'modulename',
            '\mod_assign\event\group_override_created' => 'groupid',
            '\mod_assign\event\group_override_updated' => 'groupid',
            '\mod_quiz\event\group_override_created' => 'groupid',
            '\mod_quiz\event\group_override_updated' => 'groupid',
        ][$eventname] ?? null;
        if ($key === null) {
            return '';
        }
        // Moodle ghi `other` bằng JSON (mặc định) hoặc PHP serialize (cấu hình cũ).
        $data = json_decode((string) $other, true);
        if (!is_array($data)) {
            $data = @unserialize((string) $other, ['allowed_classes' => false]);
        }
        return is_array($data) ? (string) ($data[$key] ?? '') : '';
    }

    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'events' => new external_multiple_structure(new external_single_structure([
                'id' => new external_value(PARAM_INT, 'Log id'),
                't' => new external_value(PARAM_INT, 'Time (unix)'),
                'name' => new external_value(PARAM_RAW, 'Event class'),
                'userid' => new external_value(PARAM_INT, 'Actor (0 = system)'),
                'relateduserid' => new external_value(PARAM_INT, 'Affected user (0 = none)'),
                'objectid' => new external_value(PARAM_INT, 'Object id (0 = none)'),
                'cmid' => new external_value(PARAM_INT, 'Course module id (0 = none)'),
                'extra' => new external_value(PARAM_RAW, 'Grade item id / enrol method / module name / group id'),
            ])),
            'more' => new external_value(PARAM_BOOL, 'More events after the last id'),
        ]);
    }
}
