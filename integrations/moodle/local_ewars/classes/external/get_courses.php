<?php
// CTUT-EWARS — danh sách khóa học: Course ID number (= mã lớp học phần), danh mục và số đếm sinh viên /
// buổi điểm danh / bài. EWARS dùng để tự nhận lớp theo danh mục và đối chiếu 2 bên (Phase 18b).
// Số đếm cùng định nghĩa với get_course_snapshot; mỗi loại 1 câu truy vấn gộp cho mọi khóa.

namespace local_ewars\external;

defined('MOODLE_INTERNAL') || die();

require_once(__DIR__ . '/../../compat.php');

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
            'id, shortname, fullname, idnumber, startdate, enddate, visible, category');
        $categories = self::categories();
        $students = self::students();
        $sessions = self::sessions();
        $activities = self::activities();
        return array_values(array_map(static fn($c) => [
            'id' => (int) $c->id,
            'shortname' => (string) $c->shortname,
            'fullname' => (string) $c->fullname,
            'idnumber' => (string) $c->idnumber,
            'startdate' => (int) $c->startdate,
            'enddate' => (int) $c->enddate,
            'visible' => (int) $c->visible,
            'categories' => $categories[$c->category] ?? [],
            'students' => (int) ($students[$c->id] ?? 0),
            'sessions' => (int) ($sessions[$c->id] ?? 0),
            'activities' => (int) ($activities[$c->id] ?? 0),
        ], $rows));
    }

    /** Danh mục → các cấp từ gốc tới chính nó. */
    private static function categories(): array {
        global $DB;
        $all = $DB->get_records('course_categories', null, 'id', 'id, name, path');
        return array_map(static function($category) use ($all) {
            $ids = array_filter(explode('/', $category->path));
            return array_values(array_map(static fn($id) => ['id' => (int) $id,
                'name' => (string) ($all[$id]->name ?? '')], $ids));
        }, $all);
    }

    /** Sinh viên đang ghi danh (ghi danh còn hiệu lực, có vai trò sinh viên trong khóa). */
    private static function students(): array {
        global $DB;
        $roles = array_keys(get_archetype_roles('student'));
        if (!$roles) {
            return [];
        }
        [$insql, $params] = $DB->get_in_or_equal($roles, SQL_PARAMS_NAMED);
        $now = time();
        return $DB->get_records_sql_menu("SELECT e.courseid, COUNT(DISTINCT ue.userid) AS n
            FROM {user_enrolments} ue
            JOIN {enrol} e ON e.id = ue.enrolid AND e.status = 0
            JOIN {user} u ON u.id = ue.userid AND u.deleted = 0
            JOIN {context} ctx ON ctx.contextlevel = :level AND ctx.instanceid = e.courseid
            JOIN {role_assignments} ra ON ra.contextid = ctx.id AND ra.userid = ue.userid AND ra.roleid $insql
            WHERE ue.status = 0 AND ue.timestart <= :now1 AND (ue.timeend = 0 OR ue.timeend > :now2)
            GROUP BY e.courseid",
            ['level' => CONTEXT_COURSE, 'now1' => $now, 'now2' => $now] + $params);
    }

    private static function sessions(): array {
        global $DB;
        return $DB->get_records_sql_menu("SELECT a.course, COUNT(s.id) AS n
            FROM {attendance_sessions} s JOIN {attendance} a ON a.id = s.attendanceid GROUP BY a.course");
    }

    /** Bài trắc nghiệm + bài nộp đang hiện với sinh viên (bài ẩn không tính, như bộ dữ liệu). */
    private static function activities(): array {
        global $DB;
        return $DB->get_records_sql_menu("SELECT cm.course, COUNT(cm.id) AS n
            FROM {course_modules} cm
            JOIN {modules} m ON m.id = cm.module AND (m.name = 'quiz' OR m.name = 'assign')
            JOIN {course_sections} cs ON cs.id = cm.section
            WHERE cm.deletioninprogress = 0 AND cm.visible = 1 AND cs.visible = 1
            GROUP BY cm.course");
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
            'categories' => new external_multiple_structure(new external_single_structure([
                'id' => new external_value(PARAM_INT, 'Category id'),
                'name' => new external_value(PARAM_RAW, 'Category name'),
            ]), 'Category path, root first'),
            'students' => new external_value(PARAM_INT, 'Active student enrolments'),
            'sessions' => new external_value(PARAM_INT, 'Attendance sessions'),
            'activities' => new external_value(PARAM_INT, 'Visible quizzes and assignments'),
        ]));
    }
}
