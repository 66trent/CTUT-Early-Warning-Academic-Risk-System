<?php
// CTUT-EWARS — danh sách khóa học + Course ID number (= mã lớp học phần) để Admin chọn khóa đồng bộ.

namespace local_ewars\external;

defined('MOODLE_INTERNAL') || die();

use context_system;
use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_multiple_structure;
use core_external\external_single_structure;
use core_external\external_value;

class get_courses extends external_api {
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([]);
    }

    public static function execute(): array {
        global $DB;
        $context = context_system::instance();
        self::validate_context($context);
        require_capability('local/ewars:read', $context);
        $rows = $DB->get_records_select('course', 'id <> :site', ['site' => SITEID], 'id',
            'id, shortname, fullname, idnumber, startdate, enddate, visible');
        return array_values(array_map(static fn($c) => [
            'id' => (int) $c->id,
            'shortname' => (string) $c->shortname,
            'fullname' => (string) $c->fullname,
            'idnumber' => (string) $c->idnumber,
            'startdate' => (int) $c->startdate,
            'enddate' => (int) $c->enddate,
            'visible' => (int) $c->visible,
        ], $rows));
    }

    public static function execute_returns(): external_multiple_structure {
        return new external_multiple_structure(new external_single_structure([
            'id' => new external_value(PARAM_INT, 'Course id'),
            'shortname' => new external_value(PARAM_RAW, 'Short name'),
            'fullname' => new external_value(PARAM_RAW, 'Full name'),
            'idnumber' => new external_value(PARAM_RAW, 'Course ID number'),
            'startdate' => new external_value(PARAM_INT, 'Start date'),
            'enddate' => new external_value(PARAM_INT, 'End date'),
            'visible' => new external_value(PARAM_INT, 'Visible'),
        ]));
    }
}
