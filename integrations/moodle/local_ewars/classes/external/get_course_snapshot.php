<?php
// CTUT-EWARS — ảnh chụp 1 khóa học: đúng các phần mà lệnh ghép 4 file đọc từ sao lưu, file điểm danh và
// sổ điểm (docs/rules/12) nên hai đường cho cùng 1 bộ dữ liệu chuẩn. Không trả họ tên.

namespace local_ewars\external;

defined('MOODLE_INTERNAL') || die();

require_once(__DIR__ . '/../../compat.php');

use context_course;
use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_multiple_structure;
use core_external\external_single_structure;
use core_external\external_value;

class get_course_snapshot extends external_api {
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'courseid' => new external_value(PARAM_INT, 'Course id'),
        ]);
    }

    public static function execute(int $courseid): array {
        global $CFG, $DB;
        $params = self::validate_parameters(self::execute_parameters(), ['courseid' => $courseid]);
        $context = context_course::instance($params['courseid']);
        self::validate_context($context);
        require_capability('local/ewars:read', $context);
        $course = $DB->get_record('course', ['id' => $params['courseid']], '*', MUST_EXIST);
        return [
            'course' => [
                'id' => (int) $course->id,
                'shortname' => (string) $course->shortname,
                'fullname' => (string) $course->fullname,
                'idnumber' => (string) $course->idnumber,
                'startdate' => (int) $course->startdate,
                'enddate' => (int) $course->enddate,
                'release' => (string) $CFG->release,
            ],
            'students' => self::students($context, (int) $course->id),
            'groups' => self::groups((int) $course->id),
            'groupings' => self::groupings((int) $course->id),
            'sections' => self::sections((int) $course->id),
            'modules' => self::modules((int) $course->id),
            'gradeitems' => self::grade_items((int) $course->id),
            'grades' => self::grades((int) $course->id),
        ] + self::attendance((int) $course->id) + ['activity' => self::activity((int) $course->id)];
    }

    /** Sinh viên đang ghi danh (vai trò thuộc nguyên mẫu `student`) — chỉ mã số + email để ghép hồ sơ. */
    private static function students(context_course $context, int $courseid): array {
        global $DB;
        $enrolled = get_enrolled_users($context, '', 0, 'u.id, u.idnumber, u.email', 'u.id', 0, 0, true);
        $roles = array_keys(get_archetype_roles('student'));
        if (!$enrolled || !$roles) {
            return [];
        }
        [$insql, $inparams] = $DB->get_in_or_equal($roles, SQL_PARAMS_NAMED);
        $students = $DB->get_records_sql_menu("SELECT DISTINCT userid, 1 AS yes FROM {role_assignments}
            WHERE contextid = :ctx AND roleid $insql", ['ctx' => $context->id] + $inparams);
        $since = $DB->get_records_sql_menu("SELECT ue.userid, MIN(ue.timecreated) AS t
            FROM {user_enrolments} ue JOIN {enrol} e ON e.id = ue.enrolid
            WHERE e.courseid = :courseid GROUP BY ue.userid", ['courseid' => $courseid]);
        $out = [];
        foreach ($enrolled as $u) {
            if (isset($students[$u->id])) {
                $out[] = ['userid' => (int) $u->id, 'idnumber' => (string) $u->idnumber,
                    'email' => (string) $u->email, 'enrolled' => (int) ($since[$u->id] ?? 0)];
            }
        }
        return $out;
    }

    private static function groups(int $courseid): array {
        global $DB;
        $members = [];
        $rs = $DB->get_records_sql("SELECT gm.id, gm.groupid, gm.userid FROM {groups_members} gm
            JOIN {groups} g ON g.id = gm.groupid WHERE g.courseid = ? ORDER BY gm.id", [$courseid]);
        foreach ($rs as $m) {
            $members[$m->groupid][] = (int) $m->userid;
        }
        return array_values(array_map(static fn($g) => ['id' => (int) $g->id, 'name' => (string) $g->name,
            'idnumber' => (string) $g->idnumber, 'members' => $members[$g->id] ?? []],
            $DB->get_records('groups', ['courseid' => $courseid], 'id', 'id, name, idnumber')));
    }

    private static function groupings(int $courseid): array {
        global $DB;
        $out = [];
        foreach ($DB->get_records('groupings', ['courseid' => $courseid], 'id', 'id, name') as $g) {
            $ids = $DB->get_fieldset_select('groupings_groups', 'groupid', 'groupingid = ? ORDER BY groupid', [$g->id]);
            $out[] = ['id' => (int) $g->id, 'name' => (string) $g->name, 'groupids' => array_map('intval', $ids)];
        }
        return $out;
    }

    private static function sections(int $courseid): array {
        global $DB;
        return array_values(array_map(static fn($s) => ['id' => (int) $s->id, 'number' => (int) $s->section,
            'name' => (string) $s->name, 'visible' => (int) $s->visible, 'availability' => (string) $s->availability],
            $DB->get_records('course_sections', ['course' => $courseid], 'section',
                'id, section, name, visible, availability')));
    }

    /** Hoạt động + tài liệu; nộp bài / trắc nghiệm kèm hạn, giờ mở, hạn riêng (nhóm + cá nhân). */
    private static function modules(int $courseid): array {
        global $DB;
        $cms = $DB->get_records_sql("SELECT cm.id, cm.instance, cm.idnumber, cm.added, cm.visible, cm.section,
                cm.availability, m.name AS modname
            FROM {course_modules} cm JOIN {modules} m ON m.id = cm.module
            WHERE cm.course = ? AND cm.deletioninprogress = 0 ORDER BY cm.id", [$courseid]);
        $assigns = $DB->get_records('assign', ['course' => $courseid], '',
            'id, name, duedate, allowsubmissionsfromdate, grade');
        $quizzes = $DB->get_records('quiz', ['course' => $courseid], '', '*');
        $overrides = self::overrides($courseid);
        $out = [];
        foreach ($cms as $cm) {
            $row = ['cmid' => (int) $cm->id, 'type' => (string) $cm->modname, 'instance' => (int) $cm->instance,
                'name' => '', 'idnumber' => (string) $cm->idnumber, 'added' => (int) $cm->added,
                'visible' => (int) $cm->visible, 'section' => (int) $cm->section,
                'availability' => (string) $cm->availability, 'due' => 0, 'opens' => 0, 'maxgrade' => 0.0,
                'overrides' => []];
            if ($cm->modname === 'assign' && isset($assigns[$cm->instance])) {
                $a = $assigns[$cm->instance];
                $row = array_merge($row, ['name' => (string) $a->name, 'due' => (int) $a->duedate,
                    'opens' => (int) $a->allowsubmissionsfromdate, 'maxgrade' => (float) $a->grade]);
            } else if ($cm->modname === 'quiz' && isset($quizzes[$cm->instance])) {
                $q = $quizzes[$cm->instance];
                // Moodle ≥ 5.1 tách "hạn nộp" khỏi "giờ đóng"; bản cũ chỉ có giờ đóng.
                $row = array_merge($row, ['name' => (string) $q->name,
                    'due' => (int) (($q->duedate ?? 0) ?: $q->timeclose),
                    'opens' => (int) $q->timeopen, 'maxgrade' => (float) $q->grade]);
            } else {
                $row['name'] = (string) $DB->get_field($cm->modname, 'name', ['id' => $cm->instance]);
            }
            $row['overrides'] = $overrides["{$cm->modname}{$cm->instance}"] ?? [];
            $out[] = $row;
        }
        return $out;
    }

    /** Hạn riêng: ghi đè theo nhóm / cá nhân + gia hạn cá nhân của bài nộp. */
    private static function overrides(int $courseid): array {
        global $DB;
        $out = [];
        $add = static function (string $key, $groupid, $userid, $due) use (&$out): void {
            if ((int) $due > 0) {
                $out[$key][] = ['groupid' => (int) $groupid, 'userid' => (int) $userid, 'due' => (int) $due];
            }
        };
        foreach ($DB->get_records_sql("SELECT o.id, o.assignid, o.groupid, o.userid, o.duedate
                FROM {assign_overrides} o JOIN {assign} a ON a.id = o.assignid
                WHERE a.course = ? ORDER BY o.id", [$courseid]) as $o) {
            $add("assign{$o->assignid}", $o->groupid, $o->userid, $o->duedate);
        }
        foreach ($DB->get_records_sql("SELECT f.id, f.assignment, f.userid, f.extensionduedate
                FROM {assign_user_flags} f JOIN {assign} a ON a.id = f.assignment
                WHERE a.course = ? AND f.extensionduedate > 0 ORDER BY f.id", [$courseid]) as $f) {
            $add("assign{$f->assignment}", 0, $f->userid, $f->extensionduedate);
        }
        foreach ($DB->get_records_sql("SELECT o.* FROM {quiz_overrides} o JOIN {quiz} q ON q.id = o.quiz
                WHERE q.course = ? ORDER BY o.id", [$courseid]) as $o) {
            $add("quiz{$o->quiz}", $o->groupid, $o->userid, ($o->duedate ?? 0) ?: $o->timeclose);
        }
        return $out;
    }

    private static function grade_items(int $courseid): array {
        global $DB;
        return array_values(array_map(static fn($g) => ['id' => (int) $g->id, 'itemtype' => (string) $g->itemtype,
            'itemmodule' => (string) $g->itemmodule, 'iteminstance' => (int) $g->iteminstance,
            'name' => (string) $g->itemname, 'grademax' => (float) $g->grademax, 'sortorder' => (int) $g->sortorder],
            $DB->get_records('grade_items', ['courseid' => $courseid], 'sortorder',
                'id, itemtype, itemmodule, iteminstance, itemname, grademax, sortorder')));
    }

    /** Điểm đã có của các bài (không gồm tổng khóa). */
    private static function grades(int $courseid): array {
        global $DB;
        return array_values(array_map(static fn($g) => ['itemid' => (int) $g->itemid, 'userid' => (int) $g->userid,
            'grade' => (float) $g->finalgrade],
            $DB->get_records_sql("SELECT gg.id, gg.itemid, gg.userid, gg.finalgrade
                FROM {grade_grades} gg JOIN {grade_items} gi ON gi.id = gg.itemid
                WHERE gi.courseid = ? AND gi.itemtype = 'mod' AND gg.finalgrade IS NOT NULL
                ORDER BY gg.id", [$courseid])));
    }

    /** Buổi, bộ ký hiệu và trạng thái từng sinh viên (plugin Điểm danh; chưa cài → trống). */
    private static function attendance(int $courseid): array {
        global $DB;
        if (!$DB->get_manager()->table_exists('attendance')) {
            return ['sessions' => [], 'statuses' => [], 'marks' => []];
        }
        $sessions = $DB->get_records_sql("SELECT s.id, s.groupid, s.sessdate, s.duration, s.description,
                s.studentsearlyopentime
            FROM {attendance_sessions} s JOIN {attendance} a ON a.id = s.attendanceid
            WHERE a.course = ? ORDER BY s.sessdate, s.id", [$courseid]);
        $statuses = $DB->get_records_sql("SELECT st.id, st.acronym, st.description, st.deleted
            FROM {attendance_statuses} st JOIN {attendance} a ON a.id = st.attendanceid
            WHERE a.course = ? ORDER BY st.id", [$courseid]);
        $marks = $DB->get_records_sql("SELECT l.id, l.sessionid, l.studentid, l.statusid
            FROM {attendance_log} l JOIN {attendance_sessions} s ON s.id = l.sessionid
            JOIN {attendance} a ON a.id = s.attendanceid WHERE a.course = ? ORDER BY l.id", [$courseid]);
        return [
            'sessions' => array_values(array_map(static fn($s) => ['id' => (int) $s->id, 'groupid' => (int) $s->groupid,
                'start' => (int) $s->sessdate, 'duration' => (int) $s->duration,
                'description' => trim(preg_replace('/\s+/u', ' ', strip_tags((string) $s->description))),
                'early' => (int) $s->studentsearlyopentime], $sessions)),
            'statuses' => array_values(array_map(static fn($s) => ['id' => (int) $s->id,
                'acronym' => (string) $s->acronym, 'description' => (string) $s->description,
                'deleted' => (int) $s->deleted], $statuses)),
            'marks' => array_values(array_map(static fn($m) => ['sessionid' => (int) $m->sessionid,
                'userid' => (int) $m->studentid, 'statusid' => (int) $m->statusid], $marks)),
        ];
    }

    /** Đếm bài nộp / lượt làm — chỉ để biết khóa có đổi không (lịch dò), chi tiết đọc từ nhật ký. */
    private static function activity(int $courseid): array {
        global $DB;
        $s = $DB->get_record_sql("SELECT COUNT(*) AS n, MAX(s.timemodified) AS t FROM {assign_submission} s
            JOIN {assign} a ON a.id = s.assignment WHERE a.course = ? AND s.status = 'submitted'", [$courseid]);
        $q = $DB->get_record_sql("SELECT COUNT(*) AS n, MAX(qa.timemodified) AS t FROM {quiz_attempts} qa
            JOIN {quiz} q ON q.id = qa.quiz WHERE q.course = ? AND qa.preview = 0", [$courseid]);
        return ['submissions' => (int) $s->n, 'lastsubmission' => (int) $s->t,
            'attempts' => (int) $q->n, 'lastattempt' => (int) $q->t];
    }

    public static function execute_returns(): external_single_structure {
        $int = static fn(string $d) => new external_value(PARAM_INT, $d);
        $raw = static fn(string $d) => new external_value(PARAM_RAW, $d);
        $float = static fn(string $d) => new external_value(PARAM_FLOAT, $d);
        $list = static fn(array $keys) => new external_multiple_structure(new external_single_structure($keys));
        return new external_single_structure([
            'course' => new external_single_structure(['id' => $int('Course id'), 'shortname' => $raw('Short name'),
                'fullname' => $raw('Full name'), 'idnumber' => $raw('Course ID number'),
                'startdate' => $int('Start date'), 'enddate' => $int('End date'), 'release' => $raw('Moodle release')]),
            'students' => $list(['userid' => $int('User id'), 'idnumber' => $raw('Student ID number'),
                'email' => $raw('Email'), 'enrolled' => $int('First enrolment time')]),
            'groups' => $list(['id' => $int('Group id'), 'name' => $raw('Name'), 'idnumber' => $raw('ID number'),
                'members' => new external_multiple_structure($int('User id'))]),
            'groupings' => $list(['id' => $int('Grouping id'), 'name' => $raw('Name'),
                'groupids' => new external_multiple_structure($int('Group id'))]),
            'sections' => $list(['id' => $int('Section id'), 'number' => $int('Number'), 'name' => $raw('Name'),
                'visible' => $int('Visible'), 'availability' => $raw('Access restriction JSON')]),
            'modules' => $list(['cmid' => $int('Course module id'), 'type' => $raw('Module name'),
                'instance' => $int('Instance id'), 'name' => $raw('Name'), 'idnumber' => $raw('ID number'),
                'added' => $int('Time added'), 'visible' => $int('Visible'), 'section' => $int('Section id'),
                'availability' => $raw('Access restriction JSON'), 'due' => $int('Due date (0 = none)'),
                'opens' => $int('Open date (0 = none)'), 'maxgrade' => $float('Maximum grade'),
                'overrides' => $list(['groupid' => $int('Group id (0 = user override)'),
                    'userid' => $int('User id (0 = group override)'), 'due' => $int('Own due date')])]),
            'gradeitems' => $list(['id' => $int('Grade item id'), 'itemtype' => $raw('Type'),
                'itemmodule' => $raw('Module'), 'iteminstance' => $int('Instance id'), 'name' => $raw('Name'),
                'grademax' => $float('Maximum grade'), 'sortorder' => $int('Sort order')]),
            'grades' => $list(['itemid' => $int('Grade item id'), 'userid' => $int('User id'),
                'grade' => $float('Final grade')]),
            'sessions' => $list(['id' => $int('Session id'), 'groupid' => $int('Group id (0 = all)'),
                'start' => $int('Start time'), 'duration' => $int('Duration (seconds)'),
                'description' => $raw('Description'), 'early' => $int('Self-marking opens early (seconds)')]),
            'statuses' => $list(['id' => $int('Status id'), 'acronym' => $raw('Acronym'),
                'description' => $raw('Description'), 'deleted' => $int('Deleted')]),
            'marks' => $list(['sessionid' => $int('Session id'), 'userid' => $int('User id'),
                'statusid' => $int('Status id')]),
            'activity' => new external_single_structure(['submissions' => $int('Submitted count'),
                'lastsubmission' => $int('Last submission time'), 'attempts' => $int('Quiz attempt count'),
                'lastattempt' => $int('Last attempt time')]),
        ]);
    }
}
